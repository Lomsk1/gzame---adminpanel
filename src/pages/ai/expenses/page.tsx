import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Loader2,
  RefreshCw,
  ScrollText,
  Users,
  XCircle,
} from "lucide-react";
import {
  AdminBadge,
  AdminButton,
  AdminCard,
  AdminPageHeader,
  AdminPageShell,
} from "../../../components/admin";
import { AdminInput } from "../../../components/ui/input-form";
import axiosAuth from "../../../helper/axios";
import { adminErrorMessage } from "../../../helper/admin-error";
import type {
  AiOpsSignal,
  AiSimulateResult,
  AiUserDetail,
  AiUsageUsersPage,
  aiExpensesLoader,
} from "../../../features/ai-expenses/ai-expenses.loaders";
import { useAdminT } from "../../../store/locale/locale";
import type { AdminMessages } from "../../../i18n/translations";

function featureLabel(t: (k: keyof AdminMessages, p?: Record<string, string | number>) => string, f: string): string {
  const key = `aiUsage.feature.${f}` as keyof AdminMessages;
  const labeled = t(key);
  return labeled === key ? f : labeled;
}
const RANGES = [1, 7, 30, 90] as const;

function usd(v: number): string {
  if (v === 0) return "$0";
  if (v < 0.01) return `$${v.toFixed(4)}`;
  if (v < 100) return `$${v.toFixed(2)}`;
  return `$${Math.round(v).toLocaleString()}`;
}

/** Keep raw text while typing so clearing / decimals / no leading-zero glitch. */
function parseSimDraft(v: string, fallback: number): number {
  const n = Number(v);
  return v.trim() === "" || !Number.isFinite(n) ? fallback : n;
}

function onSimDraftChange(set: (v: string) => void) {
  return (val?: number | string) => {
    const s = val === undefined || val === null ? "" : String(val);
    if (s === "" || /^\d*\.?\d*$/.test(s)) set(s);
  };
}

function StatusChip({ status }: { status: AiOpsSignal["status"] }) {
  if (status === "pass") return <CheckCircle2 className="h-3.5 w-3.5 text-admin-success" />;
  if (status === "warn") return <AlertTriangle className="h-3.5 w-3.5 text-admin-warning" />;
  return <XCircle className="h-3.5 w-3.5 text-admin-error" />;
}

export default function AiExpensesPage() {
  const { t } = useAdminT();
  const { summary: bootSummary, pricing, error } = useLoaderData<typeof aiExpensesLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusUser = searchParams.get("userId") ?? "";

  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const [summary, setSummary] = useState(bootSummary);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [ops, setOps] = useState<AiOpsSignal[]>([]);
  const [users, setUsers] = useState<AiUsageUsersPage | null>(null);
  const [usersLoading, setUsersLoading] = useState(true);
  const [userQ, setUserQ] = useState("");
  const [userOffset, setUserOffset] = useState(0);
  const [selectedUserId, setSelectedUserId] = useState(focusUser);
  const [userDetail, setUserDetail] = useState<AiUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [simUsers, setSimUsers] = useState("1000");
  const [simMsg, setSimMsg] = useState("5");
  const [simDays, setSimDays] = useState("30");
  const [simHard, setSimHard] = useState("0.15");
  const [simResult, setSimResult] = useState<AiSimulateResult | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  const projectedMonthly =
    summary ? (summary.totals.costUsd / Math.max(summary.days, 1)) * 30 : 0;

  const loadSummary = useCallback(async (range: number) => {
    setSummaryLoading(true);
    try {
      const res = await axiosAuth.get<{ status: string; data: typeof bootSummary }>(
        `/api/v1/stats/ai-usage?days=${range}`,
      );
      setSummary(res.data.data);
    } catch {
      /* keep previous */
    } finally {
      setSummaryLoading(false);
    }
  }, [bootSummary]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const params = new URLSearchParams({
        days: String(days),
        limit: "40",
        offset: String(userOffset),
      });
      if (userQ.trim()) params.set("q", userQ.trim());
      const res = await axiosAuth.get<{ status: string; data: AiUsageUsersPage }>(
        `/api/v1/stats/ai-usage/users?${params}`,
      );
      setUsers(res.data.data);
    } catch {
      setUsers(null);
    } finally {
      setUsersLoading(false);
    }
  }, [days, userOffset, userQ]);

  const loadOps = useCallback(async () => {
    try {
      const res = await axiosAuth.get<{
        status: string;
        data: { checks: (AiOpsSignal & { group?: string })[] };
      }>("/api/v1/stats/system-checks");
      setOps((res.data.data.checks ?? []).filter((c) => c.group === "ops"));
    } catch {
      setOps([]);
    }
  }, []);

  const loadUserDetail = useCallback(async (userId: string) => {
    if (!userId) {
      setUserDetail(null);
      return;
    }
    setDetailLoading(true);
    try {
      const res = await axiosAuth.get<{ status: string; data: AiUserDetail }>(
        `/api/v1/stats/ai-usage/users/${userId}?days=${days}`,
      );
      setUserDetail(res.data.data);
    } catch {
      setUserDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void loadOps();
  }, [loadOps]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (days !== (bootSummary?.days ?? 7)) void loadSummary(days);
  }, [days, bootSummary?.days, loadSummary]);

  useEffect(() => {
    if (focusUser) {
      setSelectedUserId(focusUser);
      void loadUserDetail(focusUser);
    }
  }, [focusUser, loadUserDetail]);

  useEffect(() => {
    if (selectedUserId) void loadUserDetail(selectedUserId);
  }, [selectedUserId, loadUserDetail]);

  const runSimulate = async () => {
    setSimLoading(true);
    setSimError(null);
    try {
      const res = await axiosAuth.post<{ status: string; data: AiSimulateResult }>(
        "/api/v1/stats/ai-usage/simulate",
        {
          activeUsers: parseSimDraft(simUsers, 0),
          deviMessagesPerUserPerDay: parseSimDraft(simMsg, 0),
          days: parseSimDraft(simDays, 30),
          hardShare: parseSimDraft(simHard, 0.15),
        },
      );
      setSimResult(res.data.data);
    } catch (e) {
      setSimError(adminErrorMessage(e, t("aiExpenses.simError")));
      setSimResult(null);
    } finally {
      setSimLoading(false);
    }
  };

  const unpricedLive = useMemo(
    () => (pricing?.liveModels ?? []).filter((m) => m.unpriced),
    [pricing],
  );

  return (
    <AdminPageShell maxWidthClass="max-w-7xl" className="space-y-6">
      <AdminPageHeader
        title={t("pages.aiExpenses.title")}
        description={t("aiExpenses.subtitle")}
        icon={<Coins className="h-5 w-5 text-admin-warning" />}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/ai/logs">
              <AdminButton size="sm" variant="secondary">
                <ScrollText className="mr-1.5 h-3.5 w-3.5" />
                {t("aiExpenses.viewLogs")}
              </AdminButton>
            </Link>
            <AdminButton
              size="sm"
              variant="secondary"
              onClick={() => {
                void loadSummary(days);
                void loadUsers();
                void loadOps();
              }}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              {t("common.refresh")}
            </AdminButton>
          </div>
        }
      />

      {error ? (
        <AdminCard className="border-admin-error/30 bg-admin-error/10 text-sm text-admin-error">
          {error}
        </AdminCard>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {RANGES.map((r) => (
          <AdminButton
            key={r}
            size="sm"
            variant={days === r ? "primary" : "secondary"}
            onClick={() => {
              setDays(r);
              setUserOffset(0);
            }}
          >
            {r === 1 ? t("aiUsage.range.day") : t("aiUsage.range.days", { days: r })}
          </AdminButton>
        ))}
        {summaryLoading ? <Loader2 className="h-4 w-4 animate-spin text-admin-text-dim" /> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminCard>
          <p className="text-[10px] uppercase tracking-wide text-admin-text-muted">{t("aiUsage.kpi.cost")}</p>
          <p className="mt-1 text-2xl font-bold font-mono text-admin-text">{usd(summary?.totals.costUsd ?? 0)}</p>
          <p className="mt-1 text-xs text-admin-text-dim">
            {t("aiUsage.kpi.projected", { value: usd(projectedMonthly) })}
          </p>
        </AdminCard>
        <AdminCard>
          <p className="text-[10px] uppercase tracking-wide text-admin-text-muted">{t("aiUsage.kpi.calls")}</p>
          <p className="mt-1 text-2xl font-bold font-mono text-admin-text">
            {(summary?.totals.calls ?? 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-admin-text-dim">
            {t("aiUsage.kpi.users", { count: summary?.totals.users ?? 0 })}
          </p>
        </AdminCard>
        <AdminCard>
          <p className="text-[10px] uppercase tracking-wide text-admin-text-muted">{t("aiUsage.kpi.failures")}</p>
          <p className="mt-1 text-2xl font-bold font-mono text-admin-text">
            {(summary?.totals.failures ?? 0).toLocaleString()}
          </p>
        </AdminCard>
        <AdminCard>
          <p className="text-[10px] uppercase tracking-wide text-admin-text-muted">{t("aiExpenses.platformUsers")}</p>
          <p className="mt-1 text-2xl font-bold font-mono text-admin-text">
            {(users?.platform.users ?? summary?.totals.users ?? 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-admin-text-dim">{t("aiExpenses.withAttributedCost")}</p>
        </AdminCard>
      </div>

      {ops.length > 0 ? (
        <AdminCard padding="none" className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-admin-border/60 px-4 py-3">
            <h3 className="text-sm font-semibold text-admin-text">{t("aiExpenses.opsFlags")}</h3>
            <Link to="/system-checks" className="text-xs text-admin-primary hover:underline">
              {t("aiExpenses.openSystemChecks")}
            </Link>
          </div>
          <ul className="divide-y divide-admin-border/50">
            {ops.map((s) => (
              <li key={s.id} className="flex items-start gap-3 px-4 py-2.5 text-xs">
                <StatusChip status={s.status} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-admin-text">{s.label}</p>
                  <p className="text-admin-text-dim">{s.detail}</p>
                </div>
                <AdminBadge
                  tone={s.status === "pass" ? "success" : s.status === "warn" ? "warning" : "error"}
                >
                  {s.status}
                </AdminBadge>
              </li>
            ))}
          </ul>
        </AdminCard>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <AdminCard padding="none" className="overflow-hidden">
          <h3 className="border-b border-admin-border/60 px-4 py-3 text-sm font-semibold text-admin-text">
            {t("aiExpenses.rateCard")}
          </h3>
          <p className="px-4 pt-3 text-[11px] text-admin-text-muted">{pricing?.note ?? t("aiExpenses.rateCardNote")}</p>
          {unpricedLive.length > 0 ? (
            <p className="px-4 pt-2 text-xs text-admin-warning">
              {t("aiExpenses.unpricedWarn", { models: unpricedLive.map((m) => m.model).join(", ") })}
            </p>
          ) : null}
          <ul className="mt-2 divide-y divide-admin-border/50">
            {(pricing?.liveModels ?? []).map((m) => (
              <li key={`${m.role}-${m.model}`} className="flex items-center justify-between gap-3 px-4 py-2 text-xs">
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-admin-text truncate">{m.model}</p>
                  <p className="text-[10px] text-admin-text-muted">
                    {m.role}
                    {m.unpriced ? ` · ${t("aiExpenses.defaultPrice")}` : m.pricingPrefix ? ` · ${m.pricingPrefix}` : ""}
                  </p>
                </div>
                <p className="shrink-0 font-mono text-admin-text-dim">
                  {t("aiUsage.pricePer1M", { input: `$${m.price.input}`, output: `$${m.price.output}` })}
                </p>
              </li>
            ))}
          </ul>
        </AdminCard>

        <AdminCard padding="none" className="overflow-hidden">
          <h3 className="border-b border-admin-border/60 px-4 py-3 text-sm font-semibold text-admin-text">
            {t("aiExpenses.simulator.title")}
          </h3>
          <div className="space-y-3 p-4 text-xs">
            <p className="text-admin-text-dim">{t("aiExpenses.simulator.hint")}</p>
            <AdminInput
              type="text"
              label={t("aiExpenses.simulator.activeUsers")}
              value={simUsers}
              onChange={onSimDraftChange(setSimUsers)}
            />
            <AdminInput
              type="text"
              label={t("aiExpenses.simulator.msgPerDay")}
              value={simMsg}
              onChange={onSimDraftChange(setSimMsg)}
            />
            <AdminInput
              type="text"
              label={t("aiExpenses.simulator.days")}
              value={simDays}
              onChange={onSimDraftChange(setSimDays)}
            />
            <AdminInput
              type="text"
              label={t("aiExpenses.simulator.hardShare")}
              value={simHard}
              onChange={onSimDraftChange(setSimHard)}
            />
            <AdminButton size="sm" onClick={() => void runSimulate()} disabled={simLoading}>
              {simLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              {t("aiExpenses.simulator.run")}
            </AdminButton>
            {simError ? <p className="text-admin-error">{simError}</p> : null}
            {simResult ? (
              <div className="rounded-lg border border-admin-border/60 bg-admin-bg/40 p-3 space-y-2">
                <p className="text-[10px] text-admin-text-muted">{simResult.disclaimer}</p>
                <p className="text-lg font-mono font-bold text-admin-text">{usd(simResult.totalUsd)}</p>
                <p className="text-admin-text-dim">
                  {t("aiExpenses.simulator.perUser", { value: usd(simResult.perUserUsd) })} ·{" "}
                  {t("aiExpenses.simulator.perDay", { value: usd(simResult.perDayUsd) })}
                </p>
                <ul className="space-y-1">
                  {simResult.breakdown.map((b) => (
                    <li key={b.role} className="flex justify-between gap-2 font-mono">
                      <span className="text-admin-text-dim truncate">
                        {b.role} · {b.model}
                      </span>
                      <span className="text-admin-text">{usd(b.costUsd)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </AdminCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <AdminCard padding="none" className="overflow-hidden lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-admin-border/60 px-4 py-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-admin-text">
              <Users className="h-4 w-4 text-admin-text-dim" />
              {t("aiExpenses.usersTitle")}
            </h3>
            <input
              value={userQ}
              onChange={(e) => {
                setUserQ(e.target.value);
                setUserOffset(0);
              }}
              placeholder={t("aiExpenses.userSearch")}
              className="rounded-lg border border-admin-border bg-admin-bg px-2.5 py-1.5 text-xs text-admin-text"
            />
          </div>
          {usersLoading && !users ? (
            <div className="flex justify-center p-10 text-admin-text-dim">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : !users?.items.length ? (
            <p className="p-8 text-center text-sm text-admin-text-dim">{t("aiUsage.empty")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-admin-bg/40 text-[10px] uppercase tracking-wide text-admin-text-muted">
                  <tr>
                    <th className="px-4 py-2.5">{t("aiUsage.col.user")}</th>
                    <th className="px-4 py-2.5 text-right">{t("aiUsage.kpi.calls")}</th>
                    <th className="px-4 py-2.5 text-right">{t("aiUsage.kpi.tokens")}</th>
                    <th className="px-4 py-2.5 text-right">{t("aiUsage.kpi.cost")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-admin-border/50">
                  {users.items.map((u) => (
                    <tr
                      key={u._id}
                      className={`cursor-pointer hover:bg-admin-elevated/40 ${selectedUserId === u._id ? "bg-admin-primary/5" : ""}`}
                      onClick={() => {
                        setSelectedUserId(u._id);
                        setSearchParams((prev) => {
                          const next = new URLSearchParams(prev);
                          next.set("userId", u._id);
                          return next;
                        });
                      }}
                    >
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-admin-text">{u.nickname ?? "—"}</p>
                        <p className="text-[10px] text-admin-text-muted truncate max-w-[220px]">{u.email ?? u._id}</p>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-admin-text-dim">{u.calls.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-admin-text-dim">{u.totalTokens.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-admin-text">{usd(u.costUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {users && users.total > users.limit ? (
            <div className="flex items-center justify-between border-t border-admin-border/60 px-4 py-2.5 text-xs text-admin-text-dim">
              <span>
                {userOffset + 1}–{Math.min(userOffset + users.limit, users.total)} / {users.total}
              </span>
              <div className="flex gap-2">
                <AdminButton
                  size="sm"
                  variant="secondary"
                  disabled={userOffset <= 0}
                  onClick={() => setUserOffset((o) => Math.max(0, o - users.limit))}
                >
                  {t("common.previous")}
                </AdminButton>
                <AdminButton
                  size="sm"
                  variant="secondary"
                  disabled={userOffset + users.limit >= users.total}
                  onClick={() => setUserOffset((o) => o + users.limit)}
                >
                  {t("common.next")}
                </AdminButton>
              </div>
            </div>
          ) : null}
          <p className="border-t border-admin-border/40 px-4 py-2 text-[10px] text-admin-text-muted">
            {t("aiExpenses.embedNote")}
          </p>
        </AdminCard>

        <AdminCard padding="none" className="overflow-hidden lg:col-span-2">
          <h3 className="border-b border-admin-border/60 px-4 py-3 text-sm font-semibold text-admin-text">
            {t("aiExpenses.userDetail")}
          </h3>
          {!selectedUserId ? (
            <p className="p-6 text-sm text-admin-text-dim">{t("aiExpenses.pickUser")}</p>
          ) : detailLoading && !userDetail ? (
            <div className="flex justify-center p-10 text-admin-text-dim">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : !userDetail ? (
            <p className="p-6 text-sm text-admin-text-dim">{t("aiUsage.empty")}</p>
          ) : (
            <div className="space-y-3 p-4 text-xs">
              <div>
                <p className="font-semibold text-admin-text">{userDetail.user.nickname ?? "—"}</p>
                <p className="text-admin-text-muted">{userDetail.user.email ?? userDetail.user._id}</p>
              </div>
              <p className="text-2xl font-mono font-bold text-admin-text">{usd(userDetail.totals.costUsd)}</p>
              <p className="text-admin-text-dim">
                {userDetail.totals.calls.toLocaleString()} {t("aiUsage.callsShort")} ·{" "}
                {userDetail.totals.totalTokens.toLocaleString()} tokens
              </p>
              <div>
                <p className="mb-1 text-[10px] uppercase text-admin-text-muted">{t("aiUsage.byFeature")}</p>
                <ul className="space-y-1">
                  {userDetail.byFeature.slice(0, 8).map((f) => (
                    <li key={f._id} className="flex justify-between gap-2">
                      <span className="truncate text-admin-text">{featureLabel(t, f._id)}</span>
                      <span className="font-mono text-admin-text-dim">{usd(f.costUsd)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                to={`/ai/logs`}
                className="inline-block text-admin-primary hover:underline"
                onClick={() => {
                  /* logs page filters via query in a follow-up; link is enough for now */
                }}
              >
                {t("aiExpenses.viewLogs")}
              </Link>
            </div>
          )}
        </AdminCard>
      </div>
    </AdminPageShell>
  );
}
