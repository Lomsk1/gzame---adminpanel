import { Await, Link, useLoaderData, useNavigate, useRevalidator } from "react-router";
import { Suspense, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  LayoutDashboard,
  LineChart,
  RefreshCw,
  Users,
} from "lucide-react";
import { PsychotypeRadar } from "../../components/cahrts/psychotype-radar";
import { StatusFunnel } from "../../components/cahrts/status-funnel";
import { CalibrationTable } from "../../components/table/calibration";
import type { dashboardLoader } from "../../features/stats/dashboard.loaders";
import type { DashboardStats } from "../../types/stats/dashboard";
import { DashboardSkeleton } from "../../components/skeletons/dashboard";
import {
  AdminCard,
  AdminPageHeader,
  AdminPageShell,
} from "../../components/admin";
import { MetricGlossary } from "../../components/admin/metric-glossary";
import { useAdminT } from "../../store/locale/locale";
import { KpiSparkStrip } from "../../components/charts/kpi-spark-strip";
import { SignupSeriesChart } from "../../components/charts/signup-series-chart";
import { MixBarChart } from "../../components/charts/mix-bar-chart";
import { SignupsByCountryCard } from "../../components/geo/SignupsByCountryCard";
import { OverviewOpsStrip } from "../../components/home/overview-ops-strip";
import { OverviewPulseCard } from "../../components/home/overview-pulse-card";
import { usersGeoFilterHref } from "../../features/stats/geo-filter";
import { formatDeltaPct, seriesDeltaPct } from "../../lib/kpi-delta";

const headerLinkClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-admin-border bg-admin-card px-3 py-1.5 text-xs font-semibold text-admin-text-dim transition-colors hover:border-admin-primary/40 hover:text-admin-text";

export default function HomePage() {
  const { dashboardData } = useLoaderData<typeof dashboardLoader>();
  const { t } = useAdminT();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const [reloadKey, setReloadKey] = useState(0);

  const refresh = () => {
    setReloadKey((k) => k + 1);
    revalidator.revalidate();
  };

  return (
    <AdminPageShell>
      <AdminPageHeader
        title={t("nav.dashboard")}
        icon={<LayoutDashboard className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MetricGlossary />
            <button
              type="button"
              onClick={refresh}
              disabled={revalidator.state === "loading"}
              className={headerLinkClass}
              title={t("common.refresh")}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${revalidator.state === "loading" ? "animate-spin" : ""}`}
              />
              {t("common.refresh")}
            </button>
            <Link to="/analytics" className={headerLinkClass}>
              <LineChart className="h-3.5 w-3.5" />
              {t("home.links.analytics")}
            </Link>
            <Link to="/users" className={headerLinkClass}>
              <Users className="h-3.5 w-3.5" />
              {t("home.links.users")}
            </Link>
            <Link to="/ai/overview" className={headerLinkClass}>
              <Activity className="h-3.5 w-3.5" />
              {t("home.links.ai")}
            </Link>
          </div>
        }
      />
      <Suspense fallback={<DashboardSkeleton />} key={reloadKey}>
        <Await
          resolve={dashboardData}
          errorElement={
            <AdminCard className="space-y-3 border-admin-error/40">
              <p className="text-sm text-admin-error">{t("home.loadFailed")}</p>
              <button
                type="button"
                onClick={refresh}
                className={headerLinkClass}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t("common.retry")}
              </button>
            </AdminCard>
          }
        >
          {(data: DashboardStats) => {
            const vitals = data?.vitalSigns ?? {
              totalAwakened: 0,
              globalEnergy: 0,
              avgStreak: 0,
              questSuccess: 0,
            };
            const snap = data?.snapshot;
            const series = data?.growthSeries ?? [];
            const spark = series.map((s) => s.signups);
            const signupDelta = formatDeltaPct(seriesDeltaPct(spark, 7));

            const kpis = [
              {
                key: "users",
                label: t("home.kpi.totalUsers"),
                value: (snap?.totalUsers ?? 0).toLocaleString(),
                hint: t("home.kpi.activeHint", { n: snap?.activeUsers ?? 0 }),
                delta: signupDelta,
                spark,
                accent: "#1E6B59",
              },
              {
                key: "subs",
                label: t("home.kpi.subscribers"),
                value: (snap?.subscribers ?? 0).toLocaleString(),
                hint: t("home.kpi.blockedHint", {
                  n: snap?.blockedUsers ?? 0,
                }),
                accent: "#2B6CB0",
              },
              {
                key: "trial",
                label: t("home.kpi.trial"),
                value: (snap?.trialUsers ?? 0).toLocaleString(),
                hint: t("home.kpi.trialHint", { n: snap?.trialExpiredUnpaid ?? 0 }),
                accent: "#1E6B59",
              },
              {
                key: "dau",
                label: t("home.kpi.dau"),
                value: (snap?.dau ?? 0).toLocaleString(),
                hint: t("home.kpi.wauHint", { n: snap?.wau ?? 0 }),
                accent: "#37A169",
              },
              {
                key: "mau",
                label: t("home.kpi.mau"),
                value: (snap?.mau ?? 0).toLocaleString(),
                hint: t("home.kpi.stickiness", {
                  n: ((snap?.stickiness ?? 0) * 100).toFixed(0),
                }),
                accent: "#D69E2E",
              },
              {
                key: "streak",
                label: t("pages.home.stats.avgStreak"),
                value: (vitals.avgStreak ?? 0).toLocaleString(),
                hint: t("pages.home.stats.energyBurn") + `: ${(vitals.globalEnergy ?? 0).toLocaleString()}`,
                accent: "#DC6E1E",
              },
              {
                key: "quest",
                label: t("pages.home.stats.questSuccess"),
                value: `${vitals.questSuccess ?? 0}%`,
                hint: t("home.kpi.specialists", { n: snap?.specialists ?? 0 }),
                accent: "#805AD5",
              },
            ];

            return (
              <div className="space-y-6">
                <OverviewOpsStrip />

                <div className="space-y-1">
                  <KpiSparkStrip items={kpis} />
                  <p className="text-[10px] text-admin-text-muted">
                    {t("home.kpi.engagementNote")}
                  </p>
                </div>

                <SignupsByCountryCard
                  declared={data?.geo?.declared ?? []}
                  ip={data?.geo?.ip ?? []}
                  totalUsers={snap?.totalUsers ?? 0}
                  onSelectCountry={(code, mode) => {
                    navigate(usersGeoFilterHref(mode, code));
                  }}
                />

                <div className="grid grid-cols-12 gap-5">
                  <div className="col-span-12 lg:col-span-7">
                    <SignupSeriesChart
                      title={t("home.charts.signups30d")}
                      series={series}
                      height={240}
                    />
                  </div>
                  <div className="col-span-12 lg:col-span-5">
                    <MixBarChart
                      title={t("home.charts.subscriptionMix")}
                      rows={data?.subscriptionMix ?? []}
                      height={240}
                      labelMap={{
                        free: t("pages.users.filter.free"),
                        stripe: t("users.sub.provider.stripe"),
                        apple: t("users.sub.provider.apple"),
                        google: t("users.sub.provider.google"),
                        revenuecat: t("users.sub.provider.revenuecat"),
                        admin: t("users.sub.provider.admin"),
                        trial: t("users.sub.provider.trial"),
                        unknown: t("common.unknown"),
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-5">
                  <div className="col-span-12 min-h-80 lg:col-span-7">
                    <PsychotypeRadar data={data?.psychotypeBalance ?? []} />
                  </div>
                  <div className="col-span-12 min-h-80 lg:col-span-5">
                    <StatusFunnel data={data?.funnelData ?? []} />
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-5">
                  <div className="col-span-12 lg:col-span-8">
                    <AdminCard>
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-admin-text">
                          {t("home.ops.recentCalibrations")}
                        </h3>
                        <Link
                          to="/users"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-admin-primary hover:underline"
                        >
                          {t("home.links.openDirectory")}
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>
                      <CalibrationTable items={data?.recentAnswers ?? []} />
                    </AdminCard>
                  </div>
                  <div className="col-span-12 lg:col-span-4">
                    <OverviewPulseCard />
                  </div>
                </div>
              </div>
            );
          }}
        </Await>
      </Suspense>
    </AdminPageShell>
  );
}
