import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { format, formatDistanceToNow } from "date-fns";
import { Activity, AlertTriangle, Coins, Cpu, Gauge, Loader2, RefreshCw, ScrollText, Users } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AdminBadge, AdminButton, AdminCard, AdminPageHeader, AdminPageShell } from "../../../components/admin";
import axiosAuth from "../../../helper/axios";
import { adminErrorMessage } from "../../../helper/admin-error";
import { useAdminT } from "../../../store/locale/locale";
import type { AdminMessages } from "../../../i18n/translations";

const tk = (k: string) => k as keyof AdminMessages;

const RANGES = [1, 7, 30, 90] as const;
const KNOWN_FEATURES = [
  "devi_chat",
  "planner_chat",
  "devi_mode_router",
  "devi_insight_memory",
  "planner_ai_plan",
  "planner_reminder_copy",
  "life_map_action_parser",
  "quest_translation",
  "daily_quest_pick",
  "agent_observation",
  "conversation_summarizer",
  "memory_compaction",
  "embedding",
  "wiki_rag_test",
] as const;

type Totals = {
  calls: number;
  failures: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
  avgLatencyMs: number;
  users: number;
};
type FeatureRow = { _id: string; calls: number; failures: number; totalTokens: number; costUsd: number; avgLatencyMs: number };
type ModelRow = { _id: string; calls: number; failures: number; totalTokens: number; costUsd: number; price: { input: number; output: number } };
type DayRow = { date: string; calls: number; failures: number; totalTokens: number; costUsd: number };
type TopUser = { _id: string; calls: number; totalTokens: number; costUsd: number; nickname?: string; email?: string };
type Summary = { days: number; totals: Totals; byFeature: FeatureRow[]; byModel: ModelRow[]; daily: DayRow[]; topUsers: TopUser[] };

type LogRow = {
  _id: string;
  feature: string;
  ai_model: string;
  kind: "generate" | "embed";
  calls: number;
  user_id?: { _id: string; nickname?: string; email?: string } | null;
  promptTokens: number;
  outputTokens: number;
  thoughtsTokens: number;
  totalTokens: number;
  estimated: boolean;
  costUsd: number;
  latencyMs: number;
  success: boolean;
  error?: string;
  created_at: string;
};
type LogPage = { items: LogRow[]; total: number; page: number; pages: number };

function usd(v: number): string {
  if (v === 0) return "$0";
  if (v < 0.01) return `$${v.toFixed(4)}`;
  if (v < 100) return `$${v.toFixed(2)}`;
  return `$${Math.round(v).toLocaleString()}`;
}

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  return n.toLocaleString();
}

const tooltipStyle = {
  contentStyle: {
    backgroundColor: "var(--color-admin-panel)",
    border: "1px solid var(--color-admin-border)",
    borderRadius: "12px",
    color: "var(--color-admin-text)",
    fontSize: "12px",
  },
  labelStyle: { color: "var(--color-admin-text-dim)", fontSize: "11px" },
};

export default function AIGeminiLogsPage() {
  const { t } = useAdminT();
  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [logs, setLogs] = useState<LogPage | null>(null);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [logPage, setLogPage] = useState(1);
  const [feature, setFeature] = useState("");
  const [failedOnly, setFailedOnly] = useState(false);

  const featureLabel = useCallback(
    (f: string) => ((KNOWN_FEATURES as readonly string[]).includes(f) ? t(tk(`aiUsage.feature.${f}`)) : f),
    [t],
  );

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const res = await axiosAuth.get<{ data: Summary }>("/api/v1/stats/ai-usage", { params: { days } });
      setSummary(res.data.data);
    } catch (err) {
      setSummaryError(adminErrorMessage(err, t("ops.loadFailed")));
    } finally {
      setSummaryLoading(false);
    }
  }, [days, t]);

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError(null);
    try {
      const res = await axiosAuth.get<{ data: LogPage }>("/api/v1/stats/ai-usage/logs", {
        params: { page: logPage, limit: 25, feature: feature || undefined, failed: failedOnly ? "1" : undefined },
      });
      setLogs(res.data.data);
    } catch (err) {
      setLogs(null);
      setLogsError(adminErrorMessage(err, t("ops.loadFailed")));
    } finally {
      setLogsLoading(false);
    }
  }, [logPage, feature, failedOnly, t]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const totals = summary?.totals;
  const failureRate = totals?.calls ? (totals.failures / totals.calls) * 100 : 0;
  const maxFeatureCost = useMemo(
    () => Math.max(0.000001, ...(summary?.byFeature ?? []).map((f) => f.costUsd)),
    [summary],
  );
  const projectedMonthly = totals && summary ? (totals.costUsd / summary.days) * 30 : 0;
  const chartData = useMemo(
    () => (summary?.daily ?? []).map((d) => ({ ...d, label: format(new Date(`${d.date}T00:00:00`), "dd MMM") })),
    [summary],
  );

  const kpis = [
    {
      icon: Coins,
      label: t("aiUsage.kpi.cost"),
      value: usd(totals?.costUsd ?? 0),
      hint: t("aiUsage.kpi.projected", { value: usd(projectedMonthly) }),
      tone: "text-admin-primary",
    },
    {
      icon: Activity,
      label: t("aiUsage.kpi.calls"),
      value: compact(totals?.calls ?? 0),
      hint: t("aiUsage.kpi.users", { count: totals?.users ?? 0 }),
      tone: "text-admin-text",
    },
    {
      icon: Cpu,
      label: t("aiUsage.kpi.tokens"),
      value: compact(totals?.totalTokens ?? 0),
      hint: t("aiUsage.kpi.inOut", { input: compact(totals?.promptTokens ?? 0), output: compact(totals?.outputTokens ?? 0) }),
      tone: "text-admin-text",
    },
    {
      icon: AlertTriangle,
      label: t("aiUsage.kpi.failures"),
      value: `${failureRate.toFixed(1)}%`,
      hint: t("aiUsage.kpi.failedCalls", { count: totals?.failures ?? 0 }),
      tone: failureRate > 5 ? "text-admin-error" : failureRate > 1 ? "text-admin-warning" : "text-admin-success",
    },
    {
      icon: Gauge,
      label: t("aiUsage.kpi.latency"),
      value: `${((totals?.avgLatencyMs ?? 0) / 1000).toFixed(2)}s`,
      hint: t("aiUsage.kpi.latencyHint"),
      tone: "text-admin-text",
    },
  ];

  return (
    <AdminPageShell maxWidthClass="max-w-7xl" className="space-y-5">
      <AdminPageHeader
        title={t("pages.aiLogs.title")}
        description={t("aiUsage.subtitle")}
        icon={<ScrollText className="h-5 w-5" />}
        actions={
          <div className="flex items-center gap-2">
            <Link to="/ai/expenses">
              <AdminButton size="sm" variant="secondary">
                <Coins className="mr-1.5 h-3.5 w-3.5" />
                {t("aiUsage.viewExpenses")}
              </AdminButton>
            </Link>
            <div className="flex rounded-lg border border-admin-border bg-admin-panel p-0.5">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setDays(r)}
                  className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    days === r ? "bg-admin-primary text-white" : "text-admin-text-dim hover:text-admin-text"
                  }`}
                >
                  {r === 1 ? t("aiUsage.range.day") : t("aiUsage.range.days", { days: r })}
                </button>
              ))}
            </div>
            <AdminButton
              size="sm"
              variant="secondary"
              onClick={() => {
                void loadSummary();
                void loadLogs();
              }}
              disabled={summaryLoading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${summaryLoading ? "animate-spin" : ""}`} />
              {t("audit.refresh")}
            </AdminButton>
          </div>
        }
      />

      {summaryError ? (
        <AdminCard className="border-admin-error/40 text-sm text-admin-error">{summaryError}</AdminCard>
      ) : null}
      {logsError ? (
        <AdminCard className="border-admin-error/40 text-sm text-admin-error">{logsError}</AdminCard>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {kpis.map((k) => (
          <AdminCard key={k.label} className="space-y-1">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-admin-text-muted">
              <k.icon className="h-3.5 w-3.5" />
              {k.label}
            </div>
            <p className={`text-2xl font-black ${k.tone}`}>
              {summaryLoading && !summary ? <Loader2 className="h-5 w-5 animate-spin" /> : k.value}
            </p>
            <p className="text-[11px] text-admin-text-dim">{k.hint}</p>
          </AdminCard>
        ))}
      </div>

      <AdminCard className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-admin-text">{t("aiUsage.chart.title")}</h3>
          <div className="flex items-center gap-3 text-[11px] text-admin-text-dim">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-admin-primary/60" />
              {t("aiUsage.kpi.calls")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-admin-warning" />
              {t("aiUsage.kpi.cost")}
            </span>
          </div>
        </div>
        <div className="h-64 w-full">
          {chartData.length ? (
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 800, height: 256 }}>
              <ComposedChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-admin-border)" strokeOpacity={0.4} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--color-admin-text-dim)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
                <YAxis yAxisId="calls" tick={{ fill: "var(--color-admin-text-dim)", fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
                <YAxis
                  yAxisId="cost"
                  orientation="right"
                  tick={{ fill: "var(--color-admin-text-dim)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tickFormatter={(v: number) => usd(v)}
                />
                <Tooltip
                  {...tooltipStyle}
                  formatter={(value, name) =>
                    name === "costUsd" ? [usd(Number(value)), t("aiUsage.kpi.cost")] : [Number(value).toLocaleString(), t("aiUsage.kpi.calls")]
                  }
                />
                <Bar yAxisId="calls" dataKey="calls" fill="var(--color-admin-primary)" fillOpacity={0.55} radius={[4, 4, 0, 0]} />
                <Line yAxisId="cost" dataKey="costUsd" stroke="var(--color-admin-warning)" strokeWidth={2} dot={false} type="monotone" />
              </ComposedChart>
            </ResponsiveContainer>
          ) : null}
        </div>
      </AdminCard>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <AdminCard padding="none" className="overflow-hidden xl:col-span-7">
          <h3 className="border-b border-admin-border/60 px-4 py-3 text-sm font-semibold text-admin-text">{t("aiUsage.byFeature")}</h3>
          {!summary?.byFeature.length ? (
            <p className="p-8 text-center text-sm text-admin-text-dim">{t("aiUsage.empty")}</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-admin-bg/40 text-[10px] uppercase tracking-wide text-admin-text-muted">
                <tr>
                  <th className="px-4 py-2.5">{t("aiUsage.col.feature")}</th>
                  <th className="px-4 py-2.5 text-right">{t("aiUsage.kpi.calls")}</th>
                  <th className="px-4 py-2.5 text-right">{t("aiUsage.kpi.tokens")}</th>
                  <th className="px-4 py-2.5 text-right">{t("aiUsage.col.latency")}</th>
                  <th className="px-4 py-2.5 text-right">{t("aiUsage.kpi.cost")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-border/50">
                {summary.byFeature.map((f) => (
                  <tr
                    key={f._id}
                    className="cursor-pointer hover:bg-admin-elevated/40"
                    onClick={() => {
                      setFeature(f._id);
                      setLogPage(1);
                    }}
                  >
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-admin-text">{featureLabel(f._id)}</p>
                      <div className="mt-1 h-1 w-full max-w-[220px] overflow-hidden rounded-full bg-admin-border/40">
                        <div className="h-full rounded-full bg-admin-primary" style={{ width: `${(f.costUsd / maxFeatureCost) * 100}%` }} />
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-admin-text">
                      {f.calls.toLocaleString()}
                      {f.failures ? <span className="ml-1 text-admin-error">({f.failures})</span> : null}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-admin-text-dim">{compact(f.totalTokens)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-admin-text-dim">{(f.avgLatencyMs / 1000).toFixed(1)}s</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-admin-text">{usd(f.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </AdminCard>

        <div className="space-y-5 xl:col-span-5">
          <AdminCard padding="none" className="overflow-hidden">
            <h3 className="border-b border-admin-border/60 px-4 py-3 text-sm font-semibold text-admin-text">{t("aiUsage.byModel")}</h3>
            {!summary?.byModel.length ? (
              <p className="p-6 text-center text-sm text-admin-text-dim">{t("aiUsage.empty")}</p>
            ) : (
              <ul className="divide-y divide-admin-border/50">
                {summary.byModel.map((m) => (
                  <li key={m._id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-mono font-semibold text-admin-text">{m._id}</p>
                      <p className="text-[10px] text-admin-text-muted">
                        {t("aiUsage.pricePer1M", { input: `$${m.price.input}`, output: `$${m.price.output}` })}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono font-semibold text-admin-text">{usd(m.costUsd)}</p>
                      <p className="text-[10px] text-admin-text-dim">
                        {m.calls.toLocaleString()} {t("aiUsage.callsShort")}
                        {m.failures ? <span className="text-admin-error"> · {m.failures} ✕</span> : null}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </AdminCard>

          <AdminCard padding="none" className="overflow-hidden">
            <h3 className="flex items-center gap-2 border-b border-admin-border/60 px-4 py-3 text-sm font-semibold text-admin-text">
              <Users className="h-4 w-4 text-admin-text-dim" />
              {t("aiUsage.topUsers")}
            </h3>
            {!summary?.topUsers.length ? (
              <p className="p-6 text-center text-sm text-admin-text-dim">{t("aiUsage.empty")}</p>
            ) : (
              <ul className="divide-y divide-admin-border/50">
                {summary.topUsers.map((u, i) => (
                  <li key={u._id} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                    <span className="w-4 text-right font-mono text-admin-text-muted">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-admin-text">{u.nickname ?? "—"}</p>
                      <p className="truncate text-[10px] text-admin-text-muted">{u.email ?? u._id}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-semibold text-admin-text">{usd(u.costUsd)}</p>
                      <p className="text-[10px] text-admin-text-dim">
                        {u.calls.toLocaleString()} {t("aiUsage.callsShort")}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </AdminCard>
        </div>
      </div>

      <AdminCard padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-admin-border/60 px-4 py-3">
          <h3 className="text-sm font-semibold text-admin-text">{t("aiUsage.recent")}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={feature}
              onChange={(e) => {
                setFeature(e.target.value);
                setLogPage(1);
              }}
              className="rounded-lg border border-admin-border bg-admin-bg px-2.5 py-1.5 text-xs text-admin-text"
            >
              <option value="">{t("aiUsage.allFeatures")}</option>
              {KNOWN_FEATURES.map((f) => (
                <option key={f} value={f}>
                  {featureLabel(f)}
                </option>
              ))}
            </select>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-admin-text-dim">
              <input
                type="checkbox"
                checked={failedOnly}
                onChange={(e) => {
                  setFailedOnly(e.target.checked);
                  setLogPage(1);
                }}
              />
              {t("aiUsage.failedOnly")}
            </label>
          </div>
        </div>
        {logsLoading && !logs ? (
          <div className="flex justify-center p-10 text-admin-text-dim">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : !logs?.items.length ? (
          <p className="p-10 text-center text-sm text-admin-text-dim">{t("aiUsage.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-admin-bg/40 text-[10px] uppercase tracking-wide text-admin-text-muted">
                <tr>
                  <th className="px-4 py-2.5">{t("aiUsage.col.time")}</th>
                  <th className="px-4 py-2.5">{t("aiUsage.col.feature")}</th>
                  <th className="px-4 py-2.5">{t("aiUsage.col.model")}</th>
                  <th className="px-4 py-2.5">{t("aiUsage.col.user")}</th>
                  <th className="px-4 py-2.5 text-right">{t("aiUsage.col.inOut")}</th>
                  <th className="px-4 py-2.5 text-right">{t("aiUsage.col.latency")}</th>
                  <th className="px-4 py-2.5 text-right">{t("aiUsage.kpi.cost")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-border/50">
                {logs.items.map((l) => (
                  <tr key={l._id} className="align-top hover:bg-admin-elevated/40">
                    <td className="whitespace-nowrap px-4 py-2.5 text-admin-text-dim" title={format(new Date(l.created_at), "dd MMM yyyy HH:mm:ss")}>
                      {formatDistanceToNow(new Date(l.created_at), { addSuffix: true })}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        {!l.success ? <AdminBadge tone="error">{t("aiUsage.failed")}</AdminBadge> : null}
                        <span className="font-semibold text-admin-text">{featureLabel(l.feature)}</span>
                        {l.calls > 1 ? <span className="text-admin-text-muted">×{l.calls}</span> : null}
                      </div>
                      {l.error ? <p className="mt-1 line-clamp-2 max-w-[360px] text-[10px] text-admin-error">{l.error}</p> : null}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-admin-text-dim">{l.ai_model}</td>
                    <td className="px-4 py-2.5 text-admin-text-dim">{l.user_id?.nickname ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-admin-text-dim">
                      {l.estimated ? "~" : ""}
                      {l.promptTokens.toLocaleString()} / {(l.outputTokens + l.thoughtsTokens).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-admin-text-dim">{(l.latencyMs / 1000).toFixed(2)}s</td>
                    <td className="px-4 py-2.5 text-right font-mono text-admin-text">{usd(l.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {logs && logs.pages > 1 ? (
          <div className="flex items-center justify-between border-t border-admin-border/60 px-4 py-2.5 text-xs text-admin-text-dim">
            <span>{t("common.page", { current: logs.page, total: logs.pages })}</span>
            <div className="flex gap-2">
              <AdminButton size="sm" variant="secondary" disabled={logPage <= 1} onClick={() => setLogPage((p) => p - 1)}>
                {t("common.previous")}
              </AdminButton>
              <AdminButton size="sm" variant="secondary" disabled={logPage >= logs.pages} onClick={() => setLogPage((p) => p + 1)}>
                {t("common.next")}
              </AdminButton>
            </div>
          </div>
        ) : null}
      </AdminCard>

      <p className="text-[11px] text-admin-text-muted">{t("aiUsage.disclaimer")}</p>
    </AdminPageShell>
  );
}
