import { useCallback, useEffect, useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { Clock, Loader2, Lock, Play, RefreshCw, Timer } from "lucide-react";
import { toast } from "sonner";
import { AdminBadge, AdminButton, AdminCard, AdminPageHeader, AdminPageShell } from "../../components/admin";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import { useAdminDateLocale } from "../../i18n/date-locale";

type Job = {
  key: string;
  group: string;
  expression: string;
  status: string;
  nextRun: string | null;
  manualRun: boolean;
  overlaps: number;
  missed: number;
  last24h: { runs: number; failures: number; avgDurationMs: number; maxDurationMs: number };
  lastRun: { status: "success" | "failed"; started_at: string; duration_ms: number; error?: string; trigger: string } | null;
  lastFailureAt: string | null;
};

type Run = {
  _id: string;
  job: string;
  trigger: "scheduled" | "invoked";
  status: "success" | "failed";
  started_at: string;
  duration_ms: number;
  error?: string;
  host: string;
  triggered_by?: { nickname?: string } | null;
};
type RunPage = { items: Run[]; total: number; page: number; pages: number };

function duration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}

function jobHealth(j: Job): "error" | "warning" | "success" | "default" {
  if (j.lastRun?.status === "failed") return "error";
  if (j.last24h.failures > 0 || j.overlaps > 0) return "warning";
  if (j.lastRun) return "success";
  return "default";
}

export default function JobsPage() {
  const { t } = useAdminT();
  const { dateLocale, intlTag } = useAdminDateLocale();
  const fullDate = (iso: string) => format(new Date(iso), "dd MMM yyyy HH:mm:ss", { locale: dateLocale });
  const relative = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true, locale: dateLocale });
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [runs, setRuns] = useState<RunPage | null>(null);
  const [runsLoading, setRunsLoading] = useState(true);
  const [selected, setSelected] = useState("");
  const [failedOnly, setFailedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [confirmJob, setConfirmJob] = useState<Job | null>(null);
  const [starting, setStarting] = useState(false);

  const loadJobs = useCallback(async (silent = false) => {
    setLoading(true);
    try {
      const res = await axiosAuth.get<{ data: Job[] }>("/api/v1/stats/jobs", { silent });
      setJobs(res.data.data);
    } catch (err) {
      toast.error(adminErrorMessage(err, t("ops.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  const loadRuns = useCallback(async (silent = false) => {
    setRunsLoading(true);
    try {
      const res = await axiosAuth.get<{ data: RunPage }>("/api/v1/stats/jobs/runs", {
        params: { job: selected || undefined, failed: failedOnly ? "1" : undefined, page, limit: 30 },
        silent,
      });
      setRuns(res.data.data);
    } catch {
      setRuns(null);
    } finally {
      setRunsLoading(false);
    }
  }, [selected, failedOnly, page]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const anyRunning = jobs?.some((j) => j.status === "running") ?? false;
  useEffect(() => {
    if (!anyRunning) return;
    const id = window.setInterval(() => {
      void loadJobs(true);
      void loadRuns(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [anyRunning, loadJobs, loadRuns]);

  const runNow = async () => {
    if (!confirmJob) return;
    setStarting(true);
    try {
      await axiosAuth.post(`/api/v1/stats/jobs/${encodeURIComponent(confirmJob.key)}/run`);
      toast.success(t("jobs.toast.started", { job: confirmJob.key }));
      setConfirmJob(null);
      window.setTimeout(() => {
        void loadJobs();
        void loadRuns();
      }, 1200);
    } catch (err) {
      toast.error(adminErrorMessage(err, t("ops.toast.failed")));
    } finally {
      setStarting(false);
    }
  };

  const failing = jobs?.filter((j) => j.lastRun?.status === "failed").length ?? 0;
  const totalRuns = jobs?.reduce((a, j) => a + j.last24h.runs, 0) ?? 0;
  const totalFailures = jobs?.reduce((a, j) => a + j.last24h.failures, 0) ?? 0;

  return (
    <AdminPageShell maxWidthClass="max-w-7xl" className="space-y-5">
      <AdminPageHeader
        title={t("jobs.title")}
        description={t("jobs.subtitle")}
        icon={<Timer className="h-5 w-5" />}
        actions={
          <AdminButton
            size="sm"
            variant="secondary"
            onClick={() => {
              void loadJobs();
              void loadRuns();
            }}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("audit.refresh")}
          </AdminButton>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: t("jobs.kpi.registered"), value: jobs?.length ?? 0, tone: "text-admin-text" },
          { label: t("jobs.kpi.runs24h"), value: totalRuns, tone: "text-admin-text" },
          { label: t("jobs.kpi.failures24h"), value: totalFailures, tone: totalFailures ? "text-admin-error" : "text-admin-success" },
          { label: t("jobs.kpi.failingNow"), value: failing, tone: failing ? "text-admin-error" : "text-admin-success" },
        ].map((k) => (
          <AdminCard key={k.label} className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-muted">{k.label}</p>
            <p className={`text-2xl font-black ${k.tone}`}>{loading && !jobs ? "…" : k.value.toLocaleString(intlTag)}</p>
          </AdminCard>
        ))}
      </div>

      <AdminCard padding="none" className="overflow-hidden">
        {loading && !jobs ? (
          <div className="flex justify-center p-10 text-admin-text-dim">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : !jobs?.length ? (
          <p className="p-10 text-center text-sm text-admin-text-dim">{t("jobs.none")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-admin-bg/40 text-[10px] uppercase tracking-wide text-admin-text-muted">
                <tr>
                  <th className="px-4 py-2.5">{t("jobs.col.job")}</th>
                  <th className="px-4 py-2.5">{t("jobs.col.lastRun")}</th>
                  <th className="px-4 py-2.5">{t("jobs.col.nextRun")}</th>
                  <th className="px-4 py-2.5 text-right">{t("jobs.col.runs24h")}</th>
                  <th className="px-4 py-2.5 text-right">{t("jobs.col.duration")}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-border/50">
                {jobs.map((j) => {
                  const health = jobHealth(j);
                  return (
                    <tr
                      key={j.key}
                      className={`cursor-pointer align-top hover:bg-admin-elevated/40 ${selected === j.key ? "bg-admin-primary/5" : ""}`}
                      onClick={() => {
                        setSelected((s) => (s === j.key ? "" : j.key));
                        setPage(1);
                      }}
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              j.status === "running"
                                ? "animate-pulse bg-admin-primary"
                                : health === "error"
                                  ? "bg-admin-error"
                                  : health === "warning"
                                    ? "bg-admin-warning"
                                    : health === "success"
                                      ? "bg-admin-success"
                                      : "bg-admin-text-muted"
                            }`}
                          />
                          <span className="font-semibold text-admin-text">{j.key}</span>
                          {j.status === "running" ? <AdminBadge tone="primary">{t("jobs.running")}</AdminBadge> : null}
                          {j.status === "stopped" ? <AdminBadge tone="warning">{t("jobs.stopped")}</AdminBadge> : null}
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-admin-text-muted">{j.expression}</p>
                        {j.overlaps || j.missed ? (
                          <p className="mt-0.5 text-[10px] text-admin-warning">
                            {t("jobs.overlapMissed", { overlaps: j.overlaps, missed: j.missed })}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5">
                        {j.lastRun ? (
                          <>
                            <div className="flex items-center gap-1.5">
                              <AdminBadge tone={j.lastRun.status === "failed" ? "error" : "success"}>
                                {j.lastRun.status === "failed" ? t("jobs.failed") : t("jobs.ok")}
                              </AdminBadge>
                              <span className="text-admin-text-dim" title={fullDate(j.lastRun.started_at)}>
                                {relative(j.lastRun.started_at)}
                              </span>
                            </div>
                            {j.lastRun.error ? (
                              <p className="mt-1 line-clamp-2 max-w-[320px] text-[10px] text-admin-error">{j.lastRun.error}</p>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-admin-text-muted">{t("jobs.neverRan")}</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-admin-text-dim">
                        {j.nextRun ? (
                          <span className="flex items-center gap-1" title={fullDate(j.nextRun)}>
                            <Clock className="h-3 w-3" />
                            {relative(j.nextRun)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-admin-text">
                        {j.last24h.runs}
                        {j.last24h.failures ? <span className="ml-1 text-admin-error">({j.last24h.failures})</span> : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-admin-text-dim">
                        {j.last24h.runs ? (
                          <>
                            {duration(j.last24h.avgDurationMs)}
                            <span className="text-admin-text-muted"> / {duration(j.last24h.maxDurationMs)}</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                        {j.manualRun ? (
                          <AdminButton
                            size="sm"
                            variant="secondary"
                            disabled={j.status === "running"}
                            onClick={() => setConfirmJob(j)}
                          >
                            <Play className="h-3.5 w-3.5" />
                            {t("jobs.runNow")}
                          </AdminButton>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-admin-text-muted" title={t("jobs.scheduleOnlyHint")}>
                            <Lock className="h-3 w-3" />
                            {t("jobs.scheduleOnly")}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      <AdminCard padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-admin-border/60 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-admin-text">{t("jobs.history")}</h3>
            <p className="text-[11px] text-admin-text-dim">{selected ? selected : t("jobs.allJobs")}</p>
          </div>
          <div className="flex items-center gap-3">
            {selected ? (
              <AdminButton size="sm" variant="ghost" onClick={() => setSelected("")}>
                {t("jobs.clearFilter")}
              </AdminButton>
            ) : null}
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-admin-text-dim">
              <input
                type="checkbox"
                checked={failedOnly}
                onChange={(e) => {
                  setFailedOnly(e.target.checked);
                  setPage(1);
                }}
              />
              {t("jobs.failedOnly")}
            </label>
          </div>
        </div>
        {runsLoading && !runs ? (
          <div className="flex justify-center p-10 text-admin-text-dim">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : !runs?.items.length ? (
          <p className="p-10 text-center text-sm text-admin-text-dim">{t("jobs.noRuns")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-admin-bg/40 text-[10px] uppercase tracking-wide text-admin-text-muted">
                <tr>
                  <th className="px-4 py-2.5">{t("jobs.col.started")}</th>
                  <th className="px-4 py-2.5">{t("jobs.col.job")}</th>
                  <th className="px-4 py-2.5">{t("jobs.col.status")}</th>
                  <th className="px-4 py-2.5 text-right">{t("jobs.col.duration")}</th>
                  <th className="px-4 py-2.5">{t("jobs.col.trigger")}</th>
                  <th className="px-4 py-2.5">{t("jobs.col.host")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-border/50">
                {runs.items.map((r) => (
                  <tr key={r._id} className="align-top hover:bg-admin-elevated/40">
                    <td className="whitespace-nowrap px-4 py-2.5 text-admin-text-dim">{format(new Date(r.started_at), "dd MMM HH:mm:ss", { locale: dateLocale })}</td>
                    <td className="px-4 py-2.5 font-semibold text-admin-text">{r.job}</td>
                    <td className="px-4 py-2.5">
                      <AdminBadge tone={r.status === "failed" ? "error" : "success"}>
                        {r.status === "failed" ? t("jobs.failed") : t("jobs.ok")}
                      </AdminBadge>
                      {r.error ? <p className="mt-1 max-w-[420px] text-[10px] text-admin-error">{r.error}</p> : null}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-admin-text-dim">{duration(r.duration_ms)}</td>
                    <td className="px-4 py-2.5 text-admin-text-dim">
                      {r.trigger === "invoked" ? t("jobs.manualBy", { name: r.triggered_by?.nickname ?? "—" }) : t("jobs.scheduled")}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-admin-text-muted">{r.host}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {runs && runs.pages > 1 ? (
          <div className="flex items-center justify-between border-t border-admin-border/60 px-4 py-2.5 text-xs text-admin-text-dim">
            <span>{t("common.page", { current: runs.page, total: runs.pages })}</span>
            <div className="flex gap-2">
              <AdminButton size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t("common.previous")}
              </AdminButton>
              <AdminButton size="sm" variant="secondary" disabled={page >= runs.pages} onClick={() => setPage((p) => p + 1)}>
                {t("common.next")}
              </AdminButton>
            </div>
          </div>
        ) : null}
      </AdminCard>

      <p className="text-[11px] text-admin-text-muted">{t("jobs.disclaimer")}</p>

      <ConfirmDialog
        open={Boolean(confirmJob)}
        title={t("jobs.confirmTitle", { job: confirmJob?.key ?? "" })}
        message={t("jobs.confirmDesc")}
        confirmLabel={t("jobs.runNow")}
        variant="primary"
        loading={starting}
        onCancel={() => setConfirmJob(null)}
        onConfirm={() => void runNow()}
      />
    </AdminPageShell>
  );
}
