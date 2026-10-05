import { useCallback, useEffect, useMemo, useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { GlassCard } from "../../components/cards/card-glass";
import { AdminPageHeader, AdminPageShell } from "../../components/admin";
import axiosAuth from "../../helper/axios";
import { useAdminT } from "../../store/locale/locale";

type AuditEntry = {
  _id: string;
  actor_id?: { _id: string; nickname?: string; email?: string } | string | null;
  action: string;
  method: string;
  path: string;
  status_code: number;
  target_type?: string;
  target_id?: string;
  reason?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  payload?: Record<string, unknown>;
  ip?: string;
  created_at: string;
};

type AuditResponse = {
  total: number;
  page: number;
  limit: number;
  actions: string[];
  data: AuditEntry[];
};

const LIMIT = 25;
const METHODS = ["POST", "PATCH", "PUT", "DELETE"] as const;

const METHOD_TONE: Record<string, string> = {
  POST: "border-admin-primary/40 bg-admin-primary/10 text-admin-primary",
  PATCH: "border-admin-accent/40 bg-admin-accent/10 text-admin-accent",
  PUT: "border-admin-accent/40 bg-admin-accent/10 text-admin-accent",
  DELETE: "border-admin-error/40 bg-admin-error/10 text-admin-error",
};

function actionTone(action: string): string {
  if (/BAN|DELETE|REVOKE/.test(action) && !/UNBAN/.test(action)) return "text-admin-error";
  if (/WARN/.test(action)) return "text-admin-warning";
  if (/UNBAN|GRANT|RESET/.test(action)) return "text-admin-success";
  return "text-admin-text";
}

function actorName(actor: AuditEntry["actor_id"]): string {
  if (!actor) return "—";
  if (typeof actor === "string") return actor.slice(-6);
  return actor.nickname || actor.email || actor._id.slice(-6);
}

function changedKeys(before?: Record<string, unknown>, after?: Record<string, unknown>): string[] {
  if (!before || !after) return [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
}

export default function AuditLogPage() {
  const { t } = useAdminT();
  const [data, setData] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("");
  const [method, setMethod] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
      if (query) params.set("q", query);
      if (action) params.set("action", action);
      if (method) params.set("method", method);
      const res = await axiosAuth.get<AuditResponse>(`/api/v1/stats/audit-log?${params.toString()}`);
      setData(res.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("audit.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [page, query, action, method, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setPage(1);
      setQuery(q.trim());
    }, 350);
    return () => window.clearTimeout(id);
  }, [q]);

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / LIMIT));
  const rows = useMemo(() => data?.data ?? [], [data]);

  return (
    <AdminPageShell className="space-y-6">
      <AdminPageHeader
        title={t("audit.title")}
        description={t("audit.subtitle")}
        icon={<ShieldCheck className="h-5 w-5" />}
        actions={
          <button
            type="button"
            onClick={() => void load()}
            className="flex items-center gap-2 rounded-xl border border-admin-border bg-admin-card px-3 py-2 text-xs font-semibold text-admin-text-dim transition-colors hover:text-admin-text cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("audit.refresh")}
          </button>
        }
      />

      <GlassCard className="space-y-4">
        <div className="grid gap-3 md:grid-cols-[1fr_220px_160px]">
          <label className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-admin-text-dim" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("audit.searchPlaceholder")}
              className="w-full rounded-xl border border-admin-border bg-admin-bg/60 py-2.5 pl-9 pr-3 text-sm text-admin-text outline-none transition focus:border-admin-primary/60"
            />
          </label>
          <select
            value={action}
            onChange={(e) => {
              setPage(1);
              setAction(e.target.value);
            }}
            className="rounded-xl border border-admin-border bg-admin-bg/60 px-3 py-2.5 text-sm text-admin-text outline-none focus:border-admin-primary/60"
          >
            <option value="">{t("audit.allActions")}</option>
            {(data?.actions ?? []).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select
            value={method}
            onChange={(e) => {
              setPage(1);
              setMethod(e.target.value);
            }}
            className="rounded-xl border border-admin-border bg-admin-bg/60 px-3 py-2.5 text-sm text-admin-text outline-none focus:border-admin-primary/60"
          >
            <option value="">{t("audit.allMethods")}</option>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-admin-text-dim">
          <span>{t("audit.total", { count: data?.total ?? 0 })}</span>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        </div>

        {error ? (
          <div className="rounded-xl border border-admin-error/40 bg-admin-error/10 px-4 py-3 text-sm text-admin-error">{error}</div>
        ) : null}

        {!loading && rows.length === 0 && !error ? (
          <div className="rounded-xl border border-dashed border-admin-border px-4 py-12 text-center text-sm text-admin-text-dim">
            {t("audit.empty")}
          </div>
        ) : null}

        <ul className="divide-y divide-admin-border/40 overflow-hidden rounded-xl border border-admin-border/60">
          {rows.map((row) => {
            const open = expanded === row._id;
            const diff = changedKeys(row.before, row.after);
            return (
              <li key={row._id} className="bg-admin-bg/20">
                <button
                  type="button"
                  onClick={() => setExpanded(open ? null : row._id)}
                  className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-admin-card/60 cursor-pointer md:grid-cols-[150px_140px_1fr_auto]"
                >
                  <span className="hidden md:block">
                    <span className="block font-mono text-[11px] text-admin-text">
                      {format(new Date(row.created_at), "dd MMM · HH:mm:ss")}
                    </span>
                    <span className="block text-[10px] text-admin-text-dim">
                      {formatDistanceToNow(new Date(row.created_at), { addSuffix: true })}
                    </span>
                  </span>
                  <span className="truncate text-xs font-semibold text-admin-text">{actorName(row.actor_id)}</span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${METHOD_TONE[row.method] ?? ""}`}>
                        {row.method}
                      </span>
                      <span className={`truncate text-xs font-bold ${actionTone(row.action)}`}>{row.action}</span>
                    </span>
                    {row.reason ? (
                      <span className="mt-0.5 block truncate text-[11px] text-admin-text-dim">“{row.reason}”</span>
                    ) : diff.length ? (
                      <span className="mt-0.5 block truncate text-[11px] text-admin-text-dim">{diff.join(", ")}</span>
                    ) : null}
                  </span>
                  <ChevronDown className={`h-4 w-4 text-admin-text-dim transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
                </button>

                {open ? (
                  <div className="space-y-3 border-t border-admin-border/40 bg-admin-bg/40 px-4 py-4 admin-fade-up">
                    <dl className="grid gap-x-6 gap-y-1.5 text-[11px] sm:grid-cols-2">
                      <Meta label={t("audit.when")} value={format(new Date(row.created_at), "dd MMM yyyy · HH:mm:ss")} />
                      <Meta label={t("audit.path")} value={row.path} mono />
                      <Meta label={t("audit.target")} value={row.target_id ? `${row.target_type ?? ""} ${row.target_id}`.trim() : "—"} mono />
                      <Meta label={t("audit.ip")} value={row.ip ?? "—"} mono />
                    </dl>
                    {row.before || row.after ? (
                      <div className="grid gap-3 md:grid-cols-2">
                        <JsonBlock label={t("audit.before")} value={row.before} highlight={diff} />
                        <JsonBlock label={t("audit.after")} value={row.after} highlight={diff} />
                      </div>
                    ) : null}
                    {row.payload ? <JsonBlock label={t("audit.payload")} value={row.payload} /> : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {totalPages > 1 ? (
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="flex items-center gap-1 rounded-lg border border-admin-border px-3 py-1.5 text-xs text-admin-text-dim transition-colors hover:text-admin-text disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {t("common.previous")}
            </button>
            <span className="text-xs text-admin-text-dim">{t("common.page", { current: page, total: totalPages })}</span>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="flex items-center gap-1 rounded-lg border border-admin-border px-3 py-1.5 text-xs text-admin-text-dim transition-colors hover:text-admin-text disabled:opacity-40 cursor-pointer"
            >
              {t("common.next")}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}
      </GlassCard>
    </AdminPageShell>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 gap-2">
      <dt className="shrink-0 text-admin-text-dim">{label}</dt>
      <dd className={`truncate text-admin-text ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}

function JsonBlock({
  label,
  value,
  highlight = [],
}: {
  label: string;
  value?: Record<string, unknown>;
  highlight?: string[];
}) {
  const entries = Object.entries(value ?? {});
  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">{label}</p>
      <div className="max-h-64 overflow-auto rounded-lg border border-admin-border/50 bg-black/30 p-3 font-mono text-[11px] custom-scrollbar">
        {entries.length === 0 ? (
          <span className="text-admin-text-dim">—</span>
        ) : (
          entries.map(([k, v]) => (
            <div key={k} className={`flex gap-2 rounded px-1 ${highlight.includes(k) ? "bg-admin-warning/10" : ""}`}>
              <span className="shrink-0 text-admin-primary">{k}:</span>
              <span className="break-all text-admin-text">{typeof v === "string" ? v : JSON.stringify(v)}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
