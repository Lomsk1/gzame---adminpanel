import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { format, subDays, subMonths } from "date-fns";
import { ArrowUpRight, Loader2, RefreshCw, Search, Sprout } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AdminButton, AdminCard, AdminPageHeader, AdminPageShell } from "../../components/admin";
import { StatusFunnel } from "../../components/cahrts/status-funnel";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import type { AdminMessages } from "../../i18n/translations";
import { useAdminDateLocale } from "../../i18n/date-locale";
import type { DashboardAPIResponse } from "../../types/stats/dashboard";
import type { StatsUserTypes } from "../../types/stats/user";
import { usersGeoFilterHref } from "../../features/stats/geo-filter";
import { countryToFlag, getCountryName } from "../../lib/countries";
import { adminAxisTick, adminChartTooltip } from "../../components/charts/chart-theme";

type Bucket = "day" | "week" | "month";
type Preset = "7d" | "30d" | "90d" | "12m" | "custom";

type Retention = {
  range: { bucket: Bucket };
  totals: { totalUsers: number; signups: number; dau: number; wau: number; mau: number; stickiness: number };
  series: { bucket: string; signups: number; activeUsers: number; completions: number }[];
};

const PRESETS: Preset[] = ["7d", "30d", "90d", "12m", "custom"];
const ISO = "yyyy-MM-dd";

function presetRange(p: Exclude<Preset, "custom">): { from: string; to: string } {
  const now = new Date();
  const from =
    p === "7d"
      ? subDays(now, 6)
      : p === "30d"
        ? subDays(now, 29)
        : p === "90d"
          ? subDays(now, 89)
          : subMonths(now, 12);
  return { from: format(from, ISO), to: format(now, ISO) };
}

function readInitial(sp: URLSearchParams): { preset: Preset; range: { from: string; to: string } } {
  const preset = (PRESETS.includes(sp.get("preset") as Preset) ? sp.get("preset") : "30d") as Preset;
  if (preset === "custom" && sp.get("from") && sp.get("to")) {
    return { preset, range: { from: sp.get("from")!, to: sp.get("to")! } };
  }
  if (preset !== "custom") return { preset, range: presetRange(preset) };
  return { preset: "30d", range: presetRange("30d") };
}

const FUNNEL_LINKS: Record<string, string> = {
  Registered: "/users?role=user",
  "Email Verified": "/users?verified=1&role=user",
  Calibrated: "/users?role=user",
  "In Trial": "/users?subscription=trial&role=user",
  Subscribed: "/users?subscription=subscribed&role=user",
};

const chipClass =
  "inline-flex items-center gap-1 rounded-lg border border-admin-border bg-admin-elevated/60 px-2.5 py-1.5 text-[11px] font-semibold text-admin-text transition hover:border-admin-primary/40";

export default function GrowthPage() {
  const { t } = useAdminT();
  const { dateLocale, intlTag } = useAdminDateLocale();
  const num = useCallback((n: number) => n.toLocaleString(intlTag), [intlTag]);
  const [searchParams, setSearchParams] = useSearchParams();
  const initial = useMemo(() => readInitial(searchParams), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [preset, setPreset] = useState<Preset>(initial.preset);
  const [range, setRange] = useState(initial.range);
  const [retention, setRetention] = useState<Retention | null>(null);
  const [funnel, setFunnel] = useState<DashboardAPIResponse["data"]["funnelData"]>([]);
  const [onboardingRate, setOnboardingRate] = useState<string | null>(null);
  const [psychotypes, setPsychotypes] = useState<Array<{ _id: string; count: number }>>([]);
  const [countries, setCountries] = useState<Array<{ _id: string; count: number }>>([]);
  const [countryQuery, setCountryQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const next = new URLSearchParams();
    next.set("preset", preset);
    next.set("from", range.from);
    next.set("to", range.to);
    setSearchParams(next, { replace: true });
  }, [preset, range, setSearchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = { from: range.from, to: range.to };
    try {
      const [dash, ret, users] = await Promise.all([
        axiosAuth.get<DashboardAPIResponse>("/api/v1/stats/dashboard"),
        axiosAuth.get<{ data: Retention }>("/api/v1/stats/analytics/retention", { params }),
        axiosAuth.get<StatsUserTypes>("/api/v1/stats/users"),
      ]);
      setFunnel(dash.data.data.funnelData ?? []);
      setRetention(ret.data.data);
      setOnboardingRate(users.data.data.stats.onboardingCompletionRate);
      setPsychotypes(users.data.data.stats.psychotypeDistribution ?? []);
      setCountries(users.data.data.stats.countryDistribution ?? []);
    } catch (err) {
      setError(adminErrorMessage(err, t("ops.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [range, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const rt = retention?.totals;
  const usersChart = useMemo(
    () =>
      (retention?.series ?? []).map((r) => ({
        label: format(new Date(`${r.bucket}T00:00:00`), "dd MMM", { locale: dateLocale }),
        signups: r.signups,
        active: r.activeUsers,
      })),
    [retention, dateLocale],
  );

  const funnelLabel = (name: string) => {
    if (name === "Email Verified") return t("funnel.emailVerified");
    if (name === "Calibrated") return t("funnel.calibrated");
    if (name === "Registered") return t("funnel.registered");
    if (name === "In Trial") return t("funnel.inTrial");
    if (name === "Subscribed") return t("funnel.subscribed");
    return name;
  };

  const funnelSteps = useMemo(() => {
    const base = funnel[0]?.value ?? 0;
    return funnel.map((step, i) => {
      const prev = i > 0 ? (funnel[i - 1]?.value ?? 0) : base;
      const conv = prev > 0 ? Math.round((step.value / prev) * 1000) / 10 : 0;
      const href = FUNNEL_LINKS[step.name] ?? "/users";
      return { ...step, label: funnelLabel(step.name), conv: i === 0 ? 100 : conv, href };
    });
  }, [funnel, t]);

  const filteredCountries = useMemo(() => {
    const q = countryQuery.trim().toLowerCase();
    const known = countries.filter((c) => c._id && c._id !== "UNKNOWN");
    const matched = q
      ? known.filter((c) => {
          const name = getCountryName(c._id).toLowerCase();
          return c._id.toLowerCase().includes(q) || name.includes(q);
        })
      : known;
    return matched.slice(0, q ? 40 : 16);
  }, [countries, countryQuery]);

  const inputCls = "rounded-lg border border-admin-border bg-admin-bg px-2.5 py-1.5 text-xs text-admin-text";

  return (
    <AdminPageShell maxWidthClass="max-w-7xl" className="space-y-5">
      <AdminPageHeader
        title={t("pages.growth.title")}
        description={t("pages.growth.subtitle")}
        icon={<Sprout className="h-5 w-5" />}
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
        <Link to="/analytics" className="ml-auto text-xs font-semibold text-admin-primary hover:underline">
          {t("nav.analytics")}
        </Link>
      </AdminCard>

      {error ? (
        <AdminCard className="border-admin-error/40 text-sm text-admin-error">{error}</AdminCard>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          {
            label: t("analytics.kpi.signups"),
            value: num(rt?.signups ?? 0),
            hint: t("analytics.kpi.totalUsers", { count: num(rt?.totalUsers ?? 0) }),
          },
          {
            label: t("growth.stickiness"),
            value: `${Math.round((rt?.stickiness ?? 0) * 100)}%`,
            hint: `${num(rt?.dau ?? 0)} DAU · ${num(rt?.mau ?? 0)} MAU`,
          },
          {
            label: t("growth.onboardingRate"),
            value: onboardingRate ? `${onboardingRate}%` : "—",
            hint: t("home.chart.funnelTitle"),
          },
          {
            label: t("analytics.kpi.activeUsers"),
            value: `${num(rt?.dau ?? 0)} / ${num(rt?.wau ?? 0)} / ${num(rt?.mau ?? 0)}`,
            hint: t("analytics.kpi.stickiness", {
              value: `${Math.round((rt?.stickiness ?? 0) * 100)}%`,
            }),
          },
        ].map((k) => (
          <AdminCard key={k.label} className="space-y-1.5 !p-3.5 min-h-[5.5rem]">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-muted leading-snug">
              {k.label}
            </p>
            <p className="text-xl font-black text-admin-text">
              {loading && !retention ? <Loader2 className="h-5 w-5 animate-spin" /> : k.value}
            </p>
            <p className="text-[11px] leading-snug text-admin-text-dim">{k.hint}</p>
          </AdminCard>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <AdminCard className="space-y-4 !p-4">
          <StatusFunnel data={funnel} className="border-0 bg-transparent p-0 shadow-none" />
          <div className="border-t border-admin-border/60 pt-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-admin-text-muted">
              {t("growth.funnelSteps")}
            </p>
            <div className="flex flex-wrap gap-2">
              {funnelSteps.map((step) => (
                <Link key={step.name} to={step.href} className={chipClass}>
                  {step.label}
                  <span className="font-mono text-admin-text-muted">
                    {num(step.value)}
                    {step.conv < 100 ? ` · ${step.conv}%` : ""}
                  </span>
                  <ArrowUpRight className="h-3 w-3 shrink-0 text-admin-primary" />
                </Link>
              ))}
            </div>
          </div>
        </AdminCard>

        <AdminCard className="!p-4">
          <h3 className="mb-3 text-sm font-semibold text-admin-text">{t("analytics.kpi.signups")}</h3>
          <div className="h-[280px] w-full">
            {loading && !retention ? (
              <div className="flex h-full items-center justify-center text-admin-text-dim">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={usersChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--color-admin-border)" strokeDasharray="3 3" opacity={0.5} />
                  <XAxis dataKey="label" tick={adminAxisTick} interval="preserveStartEnd" minTickGap={20} />
                  <YAxis tick={adminAxisTick} width={36} allowDecimals={false} />
                  <Tooltip {...adminChartTooltip} />
                  <Line type="monotone" dataKey="signups" stroke="var(--color-admin-primary)" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="active" stroke="var(--color-admin-success)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </AdminCard>
      </div>

      <AdminCard className="relative z-0 space-y-5 !p-4">
        <h3 className="text-sm font-semibold text-admin-text">{t("growth.segments")}</h3>

        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-admin-text-muted">
            {t("pages.users.filter.psychotype")}
          </p>
          <div className="flex flex-wrap gap-2">
            {psychotypes
              .filter((p) => p._id !== "PENDING")
              .slice(0, 12)
              .map((p) => (
                <Link
                  key={p._id}
                  to={`/users?psychotype=${encodeURIComponent(p._id)}&role=user`}
                  className={chipClass}
                >
                  {p._id}
                  <span className="font-mono text-admin-text-muted">{num(p.count)}</span>
                </Link>
              ))}
            <Link to="/users?psychotype=PENDING&role=user" className={chipClass}>
              PENDING
              <ArrowUpRight className="h-3 w-3 shrink-0" />
            </Link>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-admin-border/60 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-admin-text-muted">
              {t("geo.mode.declared")}
            </p>
            <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-admin-text-muted" />
              <input
                value={countryQuery}
                onChange={(e) => setCountryQuery(e.target.value)}
                placeholder={t("growth.countrySearch")}
                className="w-full rounded-lg border border-admin-border bg-admin-bg/80 py-1.5 pl-8 pr-3 text-[11px] text-admin-text placeholder:text-admin-text-muted focus:outline-none focus:ring-2 focus:ring-admin-primary/25"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {filteredCountries.map((c) => (
              <Link key={c._id} to={usersGeoFilterHref("declared", c._id)} className={chipClass}>
                {countryToFlag(c._id)} {getCountryName(c._id)}
                <span className="font-mono text-admin-text-muted">{num(c.count)}</span>
              </Link>
            ))}
            {!filteredCountries.length ? (
              <p className="text-[11px] text-admin-text-dim">{t("growth.countryNoMatches")}</p>
            ) : null}
            <Link to="/users" className={chipClass}>
              {t("growth.openUsers")}
              <ArrowUpRight className="h-3 w-3 shrink-0" />
            </Link>
          </div>
        </div>
      </AdminCard>
    </AdminPageShell>
  );
}
