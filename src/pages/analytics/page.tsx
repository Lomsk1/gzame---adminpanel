import { useCallback, useEffect, useMemo, useState } from "react";
import { format, subDays, subMonths, type Locale } from "date-fns";
import { LineChart as LineChartIcon, Loader2, RefreshCw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AdminButton, AdminCard, AdminPageHeader, AdminPageShell } from "../../components/admin";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import type { AdminMessages } from "../../i18n/translations";
import { useAdminDateLocale } from "../../i18n/date-locale";

type Bucket = "day" | "week" | "month";
type Preset = "7d" | "30d" | "90d" | "12m" | "custom";

type RevenueRow = {
  bucket: string;
  subscriptionCents: number;
  invoices: number;
  bookingGmvCents: number;
  bookingTakeCents: number;
  bookings: number;
  courseGmvCents: number;
  courseTakeCents: number;
  courseRefundedCents: number;
  courseOrders: number;
  newSubscriptions: number;
  cancelledSubscriptions: number;
};
type Revenue = {
  range: { bucket: Bucket };
  currency: string;
  currencies: { currency: string; cents: number }[];
  totals: {
    subscriptionCents: number;
    invoices: number;
    bookingGmvCents: number;
    courseGmvCents: number;
    platformTakeCents: number;
    courseRefundedCents: number;
    netRevenueCents: number;
    newSubscriptions: number;
    cancelledSubscriptions: number;
    activeSubscribers: number;
  };
  series: RevenueRow[];
};
type Retention = {
  range: { bucket: Bucket };
  totals: { totalUsers: number; signups: number; dau: number; wau: number; mau: number; stickiness: number };
  series: { bucket: string; signups: number; activeUsers: number; completions: number }[];
  cohorts: { cohort: string; size: number; weeks: (number | null)[] }[];
};

const PRESETS: Preset[] = ["7d", "30d", "90d", "12m", "custom"];
const ISO = "yyyy-MM-dd";

function presetRange(p: Exclude<Preset, "custom">): { from: string; to: string } {
  const now = new Date();
  const from = p === "7d" ? subDays(now, 6) : p === "30d" ? subDays(now, 29) : p === "90d" ? subDays(now, 89) : subMonths(now, 12);
  return { from: format(from, ISO), to: format(now, ISO) };
}

const chartTooltip = {
  contentStyle: {
    backgroundColor: "var(--color-admin-panel)",
    border: "1px solid var(--color-admin-border)",
    borderRadius: "12px",
    color: "var(--color-admin-text)",
    fontSize: "12px",
  },
  labelStyle: { color: "var(--color-admin-text-dim)", fontSize: "11px" },
};
const axisTick = { fill: "var(--color-admin-text-dim)", fontSize: 11 };

function bucketLabel(key: string, bucket: Bucket, locale: Locale): string {
  const d = new Date(`${key}T00:00:00`);
  return bucket === "month" ? format(d, "LLL yyyy", { locale }) : format(d, "dd MMM", { locale });
}

function retentionCell(v: number): string {
  const alpha = Math.min(0.9, 0.08 + v * 1.4);
  return `rgba(16, 185, 129, ${alpha.toFixed(2)})`;
}

export default function AnalyticsPage() {
  const { t } = useAdminT();
  const { dateLocale, intlTag } = useAdminDateLocale();
  const num = useCallback((n: number) => n.toLocaleString(intlTag), [intlTag]);
  const [preset, setPreset] = useState<Preset>("30d");
  const [range, setRange] = useState(() => presetRange("30d"));
  const [bucket, setBucket] = useState<Bucket | "auto">("auto");
  const [revenue, setRevenue] = useState<Revenue | null>(null);
  const [retention, setRetention] = useState<Retention | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = { from: range.from, to: range.to, bucket: bucket === "auto" ? undefined : bucket };
    try {
      const [rev, ret] = await Promise.all([
        axiosAuth.get<{ data: Revenue }>("/api/v1/stats/analytics/revenue", { params }),
        axiosAuth.get<{ data: Retention }>("/api/v1/stats/analytics/retention", { params }),
      ]);
      setRevenue(rev.data.data);
      setRetention(ret.data.data);
    } catch (err) {
      setError(adminErrorMessage(err, t("ops.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [range, bucket, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const money = useMemo(() => {
    const fmt = new Intl.NumberFormat(intlTag, {
      style: "currency",
      currency: (revenue?.currency ?? "eur").toUpperCase(),
      maximumFractionDigits: 0,
    });
    return (cents: number) => fmt.format(cents / 100);
  }, [revenue?.currency, intlTag]);

  const revenueChart = useMemo(
    () =>
      (revenue?.series ?? []).map((r) => ({
        label: bucketLabel(r.bucket, revenue!.range.bucket, dateLocale),
        subscriptions: r.subscriptionCents / 100,
        bookings: r.bookingTakeCents / 100,
        courses: r.courseTakeCents / 100,
        newSubs: r.newSubscriptions,
        cancelled: -r.cancelledSubscriptions,
      })),
    [revenue, dateLocale],
  );
  const usersChart = useMemo(
    () =>
      (retention?.series ?? []).map((r) => ({
        label: bucketLabel(r.bucket, retention!.range.bucket, dateLocale),
        signups: r.signups,
        active: r.activeUsers,
      })),
    [retention, dateLocale],
  );

  const totals = revenue?.totals;
  const rt = retention?.totals;
  const netSubs = (totals?.newSubscriptions ?? 0) - (totals?.cancelledSubscriptions ?? 0);
  const kpis = [
    { label: t("analytics.kpi.netRevenue"), value: money(totals?.netRevenueCents ?? 0), hint: t("analytics.kpi.netRevenueHint") },
    {
      label: t("analytics.kpi.subscriptions"),
      value: money(totals?.subscriptionCents ?? 0),
      hint: t("analytics.kpi.invoices", { count: totals?.invoices ?? 0 }),
    },
    {
      label: t("analytics.kpi.marketplaceGmv"),
      value: money((totals?.bookingGmvCents ?? 0) + (totals?.courseGmvCents ?? 0)),
      hint: t("analytics.kpi.take", { value: money(totals?.platformTakeCents ?? 0) }),
    },
    {
      label: t("analytics.kpi.subscribers"),
      value: num(totals?.activeSubscribers ?? 0),
      hint: t("analytics.kpi.netSubs", { value: `${netSubs >= 0 ? "+" : ""}${netSubs}` }),
    },
    {
      label: t("analytics.kpi.signups"),
      value: num(rt?.signups ?? 0),
      hint: t("analytics.kpi.totalUsers", { count: num(rt?.totalUsers ?? 0) }),
    },
    {
      label: t("analytics.kpi.activeUsers"),
      value: `${num(rt?.dau ?? 0)} / ${num(rt?.wau ?? 0)} / ${num(rt?.mau ?? 0)}`,
      hint: t("analytics.kpi.stickiness", { value: `${Math.round((rt?.stickiness ?? 0) * 100)}%` }),
    },
  ];

  const inputCls = "rounded-lg border border-admin-border bg-admin-bg px-2.5 py-1.5 text-xs text-admin-text";

  return (
    <AdminPageShell maxWidthClass="max-w-7xl" className="space-y-5">
      <AdminPageHeader
        title={t("analytics.title")}
        description={t("analytics.subtitle")}
        icon={<LineChartIcon className="h-5 w-5" />}
        actions={
          <AdminButton size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("audit.refresh")}
          </AdminButton>
        }
      />

      <AdminCard className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border border-admin-border bg-admin-panel p-0.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setPreset(p);
                if (p !== "custom") setRange(presetRange(p));
              }}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                preset === p ? "bg-admin-primary text-white" : "text-admin-text-dim hover:text-admin-text"
              }`}
            >
              {t(`analytics.preset.${p}` as keyof AdminMessages)}
            </button>
          ))}
        </div>
        {preset === "custom" ? (
          <div className="flex items-center gap-2 text-xs text-admin-text-dim">
            <input
              type="date"
              className={inputCls}
              value={range.from}
              max={range.to}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))}
            />
            <span>→</span>
            <input
              type="date"
              className={inputCls}
              value={range.to}
              min={range.from}
              max={format(new Date(), ISO)}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))}
            />
          </div>
        ) : (
          <span className="text-xs text-admin-text-dim">
            {range.from} → {range.to}
          </span>
        )}
        <label className="ml-auto flex items-center gap-2 text-xs text-admin-text-dim">
          {t("analytics.groupBy")}
          <select className={inputCls} value={bucket} onChange={(e) => setBucket(e.target.value as Bucket | "auto")}>
            <option value="auto">{t("analytics.bucket.auto")}</option>
            <option value="day">{t("analytics.bucket.day")}</option>
            <option value="week">{t("analytics.bucket.week")}</option>
            <option value="month">{t("analytics.bucket.month")}</option>
          </select>
        </label>
      </AdminCard>

      {error ? <AdminCard className="border-admin-error/40 text-sm text-admin-error">{error}</AdminCard> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k) => (
          <AdminCard key={k.label} className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-muted">{k.label}</p>
            <p className="truncate text-xl font-black text-admin-text">
              {loading && !revenue ? <Loader2 className="h-5 w-5 animate-spin" /> : k.value}
            </p>
            <p className="text-[11px] text-admin-text-dim">{k.hint}</p>
          </AdminCard>
        ))}
      </div>

      {revenue && revenue.currencies.length > 1 ? (
        <p className="text-[11px] text-admin-warning">
          {t("analytics.mixedCurrencies", { list: revenue.currencies.map((c) => c.currency.toUpperCase()).join(", ") })}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <AdminCard className="space-y-3 xl:col-span-2">
          <h3 className="text-sm font-semibold text-admin-text">{t("analytics.chart.revenue")}</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 800, height: 288 }}>
              <BarChart data={revenueChart} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-admin-border)" strokeOpacity={0.4} vertical={false} />
                <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} minTickGap={16} />
                <YAxis tick={axisTick} axisLine={false} tickLine={false} width={56} tickFormatter={(v: number) => money(v * 100)} />
                <Tooltip {...chartTooltip} formatter={(v) => money(Number(v) * 100)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="subscriptions" name={t("analytics.series.subscriptions")} stackId="r" fill="var(--color-admin-primary)" />
                <Bar dataKey="bookings" name={t("analytics.series.bookingTake")} stackId="r" fill="var(--color-admin-success)" />
                <Bar dataKey="courses" name={t("analytics.series.courseTake")} stackId="r" fill="var(--color-admin-warning)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </AdminCard>

        <AdminCard className="space-y-3">
          <h3 className="text-sm font-semibold text-admin-text">{t("analytics.chart.subscriptions")}</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 400, height: 288 }}>
              <BarChart data={revenueChart} stackOffset="sign" margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-admin-border)" strokeOpacity={0.4} vertical={false} />
                <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} minTickGap={16} />
                <YAxis tick={axisTick} axisLine={false} tickLine={false} width={32} allowDecimals={false} />
                <Tooltip {...chartTooltip} formatter={(v, name) => [Math.abs(Number(v)), name]} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="newSubs" name={t("analytics.series.newSubs")} stackId="s" fill="var(--color-admin-success)" />
                <Bar dataKey="cancelled" name={t("analytics.series.cancelled")} stackId="s" fill="var(--color-admin-error)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </AdminCard>
      </div>

      <AdminCard className="space-y-3">
        <h3 className="text-sm font-semibold text-admin-text">{t("analytics.chart.users")}</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 800, height: 256 }}>
            <ComposedChart data={usersChart} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
              <CartesianGrid stroke="var(--color-admin-border)" strokeOpacity={0.4} vertical={false} />
              <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} minTickGap={16} />
              <YAxis tick={axisTick} axisLine={false} tickLine={false} width={40} allowDecimals={false} />
              <Tooltip {...chartTooltip} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="signups" name={t("analytics.series.signups")} fill="var(--color-admin-primary)" fillOpacity={0.55} radius={[4, 4, 0, 0]} />
              <Line dataKey="active" name={t("analytics.series.active")} stroke="var(--color-admin-success)" strokeWidth={2} dot={false} type="monotone" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </AdminCard>

      <AdminCard padding="none" className="overflow-hidden">
        <div className="border-b border-admin-border/60 px-4 py-3">
          <h3 className="text-sm font-semibold text-admin-text">{t("analytics.cohorts.title")}</h3>
          <p className="text-[11px] text-admin-text-dim">{t("analytics.cohorts.desc")}</p>
        </div>
        {!retention?.cohorts.length ? (
          <p className="p-8 text-center text-sm text-admin-text-dim">{t("analytics.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-center text-[11px]">
              <thead className="bg-admin-bg/40 text-[10px] uppercase tracking-wide text-admin-text-muted">
                <tr>
                  <th className="px-3 py-2 text-left">{t("analytics.cohorts.cohort")}</th>
                  <th className="px-3 py-2 text-right">{t("analytics.cohorts.users")}</th>
                  {retention.cohorts[0]!.weeks.map((_, k) => (
                    <th key={k} className="px-2 py-2">
                      {t("analytics.cohorts.week", { n: k })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {retention.cohorts.map((c) => (
                  <tr key={c.cohort} className="border-t border-admin-border/40">
                    <td className="whitespace-nowrap px-3 py-1.5 text-left font-mono text-admin-text-dim">
                      {format(new Date(`${c.cohort}T00:00:00`), "dd MMM yy", { locale: dateLocale })}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono text-admin-text">{num(c.size)}</td>
                    {c.weeks.map((v, k) => (
                      <td key={k} className="px-1 py-1">
                        {v == null ? (
                          <span className="text-admin-text-muted">·</span>
                        ) : (
                          <span
                            className="block rounded px-1 py-1 font-mono font-semibold text-admin-text"
                            style={{ backgroundColor: c.size ? retentionCell(v) : "transparent" }}
                          >
                            {c.size ? `${Math.round(v * 100)}%` : "—"}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      <p className="text-[11px] text-admin-text-muted">{t("analytics.disclaimer")}</p>
    </AdminPageShell>
  );
}
