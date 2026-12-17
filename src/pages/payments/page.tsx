import { useLoaderData, useRevalidator, useSearchParams, useNavigation, Link, useNavigate } from "react-router";
import { useState, useEffect, useMemo } from "react";
import axiosAuth from "../../helper/axios";
import { GlassCard } from "../../components/cards/card-glass";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DisputeResolvePanel } from "../../components/payments/dispute-resolve-panel";
import { BookingLedgerPanel } from "../../components/payments/booking-ledger-panel";
import { AmbassadorNetworkPanel } from "../../components/payments/ambassador-network-panel";
import { SpecialistPayoutsPanel } from "../../components/payments/specialist-payouts-panel";
import { BookingActionsPanel } from "../../components/payments/booking-actions-panel";
import { CourseOrdersPanel } from "../../components/payments/course-orders-panel";
import type { paymentsPageLoader, PaymentsOverview } from "../../features/payments/payments.loaders";
import { formatPrice } from "../../components/specialists/constants";
import { format, subDays, type Locale } from "date-fns";
import { AdminCard, AdminPageHeader, AdminPageShell, AdminInput, AdminCheckbox, MarketplacePauseBanner } from "../../components/admin";
import { KpiSparkStrip, type KpiItem } from "../../components/charts/kpi-spark-strip";
import { ADMIN_CHART_COLORS, adminAxisTick, adminChartTooltip } from "../../components/charts/chart-theme";
import { useAdminT } from "../../store/locale/locale";
import { useAdminDateLocale } from "../../i18n/date-locale";
import { useProductFlags } from "../../store/product/productFlags";

type RevenueSparkRow = {
  bucket: string;
  bookingGmvCents: number;
  bookingTakeCents: number;
  subscriptionCents?: number;
  specialistSubscriptionCents?: number;
};
type RevenueSpark = {
  range: { bucket: "day" | "week" | "month" };
  series: RevenueSparkRow[];
};

const PAYMENT_TABS = ["overview", "bookings", "subscriptions", "ambassadors"] as const;
const PARKED_TABS = ["courses", "payouts", "accruals", "compliance"] as const;

function eur(cents: number) {
  return formatPrice(cents, "EUR");
}

function bucketShort(key: string, bucket: RevenueSpark["range"]["bucket"], locale: Locale) {
  const d = new Date(`${key}T00:00:00`);
  return bucket === "month" ? format(d, "LLL yy", { locale }) : format(d, "dd MMM", { locale });
}

function paymentsKpiItems(
  overview: PaymentsOverview,
  t: (k: keyof import("../../i18n/translations").AdminMessages) => string,
  vol: PaymentsOverview["bookingVolume"] | undefined,
  marketplaceOn: boolean,
): KpiItem[] {
  const scheduled = overview.bookingsByStatus?.scheduled ?? 0;
  const saasActive = overview.specialistSaasByStatus?.active ?? 0;
  if (!marketplaceOn) {
    return [
      { key: "subscribed", label: t("payments.stats.subscribedUsers"), value: String(overview.subscribedUsers) },
      { key: "trial", label: t("payments.stats.trialUsers"), value: String(overview.trialUsers ?? 0) },
      { key: "grace", label: t("payments.stats.graceUsers"), value: String(overview.graceUsers ?? 0) },
      { key: "saas", label: t("payments.stats.specialistSaas"), value: String(saasActive) },
      { key: "scheduled", label: t("payments.status.scheduled"), value: String(scheduled) },
    ];
  }
  return [
    { key: "subscribed", label: t("payments.stats.subscribedUsers"), value: String(overview.subscribedUsers) },
    { key: "gross", label: t("payments.stats.grossVolume"), value: eur(vol?.totalChargeCents ?? 0) },
    {
      key: "fees",
      label: t("payments.stats.platformFees"),
      value: eur((vol?.platformFeeCents ?? 0) + (vol?.serviceFeeCents ?? 0)),
    },
    {
      key: "payoutDue",
      label: t("payments.stats.payoutDue"),
      value: eur(overview.payoutOps?.clearedDueCents ?? 0),
      hint: (overview.payoutOps?.dueCount ?? 0) > 0 ? String(overview.payoutOps?.dueCount) : undefined,
    },
  ];
}

function PaymentsOverviewPanel({
  overview,
  onOpenPayouts,
}: {
  overview: PaymentsOverview;
  onOpenPayouts: () => void;
}) {
  const { t } = useAdminT();
  const marketplaceOn = useProductFlags((s) => s.marketplacePaymentsEnabled);
  const { dateLocale } = useAdminDateLocale();
  const [revenue, setRevenue] = useState<RevenueSpark | null>(null);

  useEffect(() => {
    const to = format(new Date(), "yyyy-MM-dd");
    const from = format(subDays(new Date(), 29), "yyyy-MM-dd");
    let cancelled = false;
    void axiosAuth
      .get<{ data: RevenueSpark }>("/api/v1/stats/analytics/revenue", { params: { from, to } })
      .then((res) => {
        if (!cancelled) setRevenue(res.data.data);
      })
      .catch(() => {
        if (!cancelled) setRevenue(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const statusLabel = (status: string) => {
    if (!status) return t("payments.unknown");
    const key = `payments.status.${status}` as "payments.status.paid";
    const translated = t(key);
    return translated === key ? status : translated;
  };

  const bookingChartRows = useMemo(
    () =>
      Object.entries(overview.bookingsByStatus ?? {})
        .map(([name, value]) => ({ name: statusLabel(name), value, key: name }))
        .sort((a, b) => b.value - a.value),
    [overview.bookingsByStatus, t],
  );

  const subsChartRows = useMemo(
    () =>
      Object.entries(overview.subscriptionsByStatus ?? {}).map(([status, count]) => ({
        key: status || "unknown",
        label: statusLabel(status),
        count,
      })),
    [overview.subscriptionsByStatus, t],
  );

  const gmvSeries = useMemo(() => {
    const bucket = revenue?.range.bucket ?? "day";
    return (revenue?.series ?? []).map((r) => ({
      key: r.bucket,
      label: bucketShort(r.bucket, bucket, dateLocale),
      gmv: marketplaceOn ? r.bookingGmvCents / 100 : ((r.subscriptionCents ?? 0) + (r.specialistSubscriptionCents ?? 0)) / 100,
      take: marketplaceOn ? r.bookingTakeCents / 100 : (r.specialistSubscriptionCents ?? 0) / 100,
    }));
  }, [revenue, dateLocale, marketplaceOn]);

  const accrualTotalCents = useMemo(
    () =>
      Object.values(overview.ambassadorAccruals ?? {}).reduce((sum, row) => sum + (row.totalCents ?? 0), 0),
    [overview.ambassadorAccruals],
  );

  const accrualCount = useMemo(
    () => Object.values(overview.ambassadorAccruals ?? {}).reduce((sum, row) => sum + row.count, 0),
    [overview.ambassadorAccruals],
  );

  const ops = overview.payoutOps;

  return (
    <div className="space-y-5 admin-fade-up">
      {marketplaceOn && ((ops?.dueCount ?? 0) > 0 || (ops?.missingPayoutDetails ?? 0) > 0) ? (
        <AdminCard className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-admin-text">{t("payments.stats.payoutOpsTitle")}</h2>
            <p className="text-xs text-admin-text-dim mt-1">{t("payments.stats.payoutOpsHint")}</p>
          </div>
          <button
            type="button"
            onClick={onOpenPayouts}
            className="rounded-xl px-4 py-2 text-sm font-semibold border border-admin-primary bg-admin-primary/15 text-admin-primary"
          >
            {t("payments.stats.openPayoutQueue")}
          </button>
        </AdminCard>
      ) : null}

      <AdminCard padding="sm">
        <h2 className="text-sm font-semibold text-admin-text mb-4">{t("payments.overview.charts")}</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-admin-text-dim mb-2">
              {t("payments.overview.bookingsMix")}
            </h3>
            <div className="relative w-full overflow-hidden" style={{ height: Math.max(160, bookingChartRows.length * 36) }}>
              {bookingChartRows.length === 0 ? (
                <p className="text-sm text-admin-text-dim py-6 text-center">{t("common.noResults")}</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={bookingChartRows} layout="vertical" margin={{ left: 4, right: 16, top: 4, bottom: 4 }}>
                    <XAxis type="number" hide />
                    <YAxis
                      dataKey="name"
                      type="category"
                      width={96}
                      tick={{ fill: "var(--color-admin-text-dim)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip {...adminChartTooltip} />
                    <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={22}>
                      {bookingChartRows.map((row, i) => (
                        <Cell key={row.key} fill={ADMIN_CHART_COLORS[i % ADMIN_CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-admin-text-dim mb-2">
              {t("payments.overview.subsMix")}
            </h3>
            <div className="relative w-full overflow-hidden h-[220px]">
              {subsChartRows.length === 0 ? (
                <p className="text-sm text-admin-text-dim py-6 text-center">{t("common.noResults")}</p>
              ) : (
                <ResponsiveContainer width="100%" height={220} minWidth={0}>
                  <BarChart data={subsChartRows} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                    <CartesianGrid stroke="var(--color-admin-border)" strokeDasharray="3 3" opacity={0.5} />
                    <XAxis dataKey="label" tick={adminAxisTick} interval={0} tickMargin={6} height={36} />
                    <YAxis tick={adminAxisTick} width={28} allowDecimals={false} />
                    <Tooltip {...adminChartTooltip} />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                      {subsChartRows.map((row, i) => (
                        <Cell key={row.key} fill={ADMIN_CHART_COLORS[i % ADMIN_CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-admin-text-dim mb-2">
              {marketplaceOn ? t("payments.overview.gmvTrend") : t("analytics.kpi.clientSubscriptions")}
            </h3>
            <div className="relative w-full overflow-hidden h-[200px]">
              {gmvSeries.length === 0 ? (
                <p className="text-sm text-admin-text-dim py-6 text-center">{t("common.noResults")}</p>
              ) : (
                <ResponsiveContainer width="100%" height={200} minWidth={0}>
                  <ComposedChart data={gmvSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="var(--color-admin-border)" strokeDasharray="3 3" opacity={0.5} />
                    <XAxis dataKey="label" tick={adminAxisTick} interval="preserveStartEnd" minTickGap={24} />
                    <YAxis tick={adminAxisTick} width={40} tickFormatter={(v) => String(v)} />
                    <Tooltip {...adminChartTooltip} />
                    <Legend wrapperStyle={{ fontSize: 11, color: "var(--color-admin-text-dim)" }} />
                    <Line
                      type="monotone"
                      dataKey="gmv"
                      name="GMV"
                      stroke="#2B6CB0"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="take"
                      name="Take"
                      stroke="#1E6B59"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      </AdminCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <AdminCard className="lg:col-span-2 overflow-x-auto">
          <h2 className="text-sm font-semibold text-admin-text mb-3">{t("payments.overview.recent")}</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-admin-text-dim border-b border-admin-border">
                <th className="py-2 pr-3">{t("payments.table.date")}</th>
                <th className="py-2 pr-3">{t("payments.table.service")}</th>
                <th className="py-2 pr-3">{t("payments.table.specialist")}</th>
                <th className="py-2 pr-3">{t("payments.table.client")}</th>
                <th className="py-2">{t("payments.table.status")}</th>
              </tr>
            </thead>
            <tbody>
              {(overview.recentBookings ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-admin-text-dim">
                    {t("common.noResults")}
                  </td>
                </tr>
              ) : (
                overview.recentBookings.map((raw) => {
                  const b = raw as {
                    _id?: string;
                    status?: string;
                    scheduled_at?: string;
                    created_at?: string;
                    service_snapshot?: { title?: string };
                    specialist_id?: { name?: string };
                    user_id?: { nickname?: string; email?: string };
                  };
                  const when = b.scheduled_at ?? b.created_at;
                  return (
                    <tr key={String(b._id)} className="border-b border-admin-border/40">
                      <td className="py-2 pr-3 whitespace-nowrap text-xs">
                        {when ? format(new Date(when), "yyyy-MM-dd HH:mm") : "—"}
                      </td>
                      <td className="py-2 pr-3">{b.service_snapshot?.title ?? "—"}</td>
                      <td className="py-2 pr-3">{b.specialist_id?.name ?? "—"}</td>
                      <td className="py-2 pr-3">{b.user_id?.nickname ?? b.user_id?.email ?? "—"}</td>
                      <td className="py-2 font-mono text-xs">{b.status ?? "—"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </AdminCard>

        <div className="flex flex-col gap-4">
          <AdminCard>
            <h2 className="text-sm font-semibold text-admin-text mb-3">{t("payments.overview.walletHint")}</h2>
            <ul className="space-y-2 text-sm">
              <li className="flex justify-between gap-2 py-0.5">
                <span className="text-admin-text-dim">{t("payments.wallet.wallet")}</span>
                <span className="font-mono text-admin-text">{eur(ops?.walletAvailableCents ?? 0)}</span>
              </li>
              <li className="flex justify-between gap-2 py-0.5">
                <span className="text-admin-text-dim">{t("payments.wallet.connect")}</span>
                <span className="font-mono text-admin-text">{ops?.connectRail ?? 0}</span>
              </li>
              <li className="flex justify-between gap-2 py-0.5">
                <span className="text-admin-text-dim">{t("payments.wallet.portal")}</span>
                <span className="font-mono text-admin-text">{ops?.portalSpecialists ?? 0}</span>
              </li>
              <li className="flex justify-between gap-2">
                <span className="text-admin-text-dim">{t("payments.stats.platformRail")}</span>
                <span className="font-mono text-admin-text">{ops?.platformRail ?? 0}</span>
              </li>
              <li className="flex justify-between gap-2">
                <span className="text-admin-text-dim">{t("payments.stats.missingPayoutDetails")}</span>
                <span className="font-mono text-admin-text">{ops?.missingPayoutDetails ?? 0}</span>
              </li>
            </ul>
          </AdminCard>

          <AdminCard>
            <h2 className="text-sm font-semibold text-admin-text mb-3">{t("payments.stats.ambassadorAccruals")}</h2>
            <p className="text-2xl font-bold tabular-nums text-admin-text">{eur(accrualTotalCents)}</p>
            <p className="text-xs text-admin-text-dim mt-1">
              {t("payments.tab.accruals")}: <span className="tabular-nums font-mono">{accrualCount}</span>
            </p>
          </AdminCard>
        </div>
      </div>
    </div>
  );
}

function PaymentsLoadingSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="h-24 rounded-2xl border border-admin-border/40 bg-admin-panel/30"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="h-48 rounded-2xl border border-admin-border/40 bg-admin-panel/20" />
        <div className="h-48 rounded-2xl border border-admin-border/40 bg-admin-panel/20" />
      </div>
    </div>
  );
}

export default function PaymentsPage() {
  const { t } = useAdminT();
  const { tab, overview, bookings, subscriptions, specialistSubscriptions, ambassadors, accruals, referrals, referralAccruals } =
    useLoaderData() as Awaited<ReturnType<typeof paymentsPageLoader>>;
  const [searchParams, setSearchParams] = useSearchParams();
  const revalidator = useRevalidator();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const marketplaceOn = useProductFlags((s) => s.marketplacePaymentsEnabled);
  const activeTab = searchParams.get("tab") || tab || "overview";
  const parkedTab = (PARKED_TABS as readonly string[]).includes(activeTab);
  const isLoading =
    navigation.state === "loading" &&
    (navigation.location?.pathname?.includes("/payments") ?? true);

  const setTab = (next: string) => {
    const p = new URLSearchParams(searchParams);
    p.set("tab", next);
    p.delete("page");
    setSearchParams(p);
  };

  const setPage = (next: number) => {
    const p = new URLSearchParams(searchParams);
    p.set("page", String(next));
    setSearchParams(p);
  };

  const vol = overview?.bookingVolume;

  return (
    <AdminPageShell className="space-y-6">
      <AdminPageHeader title={t("pages.payments.title")} />

      <div className="flex flex-wrap gap-2 admin-fade-up" style={{ animationDelay: "80ms" }}>
        {PAYMENT_TABS.map((tabKey) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setTab(tabKey)}
            disabled={isLoading}
            className={`rounded-xl px-4 py-2 text-sm font-semibold border transition-colors disabled:opacity-60 ${
              activeTab === tabKey
                ? "border-admin-primary bg-admin-primary/15 text-admin-primary"
                : "border-admin-border text-admin-text-dim hover:text-admin-text"
            }`}
          >
            {t(`payments.tab.${tabKey}`)}
          </button>
        ))}
        {PARKED_TABS.map((tabKey) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setTab(tabKey)}
            disabled={isLoading}
            className={`rounded-xl px-4 py-2 text-sm font-semibold border transition-colors disabled:opacity-60 ${
              activeTab === tabKey
                ? "border-amber-500/50 bg-amber-500/10 text-amber-200"
                : "border-admin-border/60 text-admin-text-muted hover:text-admin-text-dim"
            }`}
          >
            {t(`payments.tab.${tabKey}`)}
          </button>
        ))}
      </div>
      {parkedTab ? <MarketplacePauseBanner parked /> : null}

      {!isLoading && overview ? (
        <KpiSparkStrip items={paymentsKpiItems(overview, t, vol, marketplaceOn)} />
      ) : null}

      {isLoading ? <PaymentsLoadingSkeleton /> : null}

      {!isLoading && activeTab === "overview" && overview ? (
        <PaymentsOverviewPanel overview={overview} onOpenPayouts={() => setTab("payouts")} />
      ) : null}

      {!isLoading && activeTab === "bookings" ? (
        <GlassCard className="p-4 overflow-x-auto">
          <div className="flex flex-wrap gap-2 mb-4">
            {["", "scheduled", "pending_payment", "paid", "completed", "disputed", "released", "refunded", "cancelled"].map((s) => (
              <button
                key={s || "all"}
                type="button"
                onClick={() => {
                  const p = new URLSearchParams(searchParams);
                  if (s) p.set("status", s);
                  else p.delete("status");
                  p.delete("page");
                  setSearchParams(p);
                }}
                className={`rounded-lg px-3 py-1 text-xs font-semibold border ${
                  (searchParams.get("status") || "") === s
                    ? "border-admin-primary text-admin-primary"
                    : "border-admin-border text-admin-text-dim"
                }`}
              >
                {s
                  ? t(`payments.status.${s}` as "payments.status.paid")
                  : t("payments.filter.all")}
              </button>
            ))}
          </div>
          {searchParams.get("specialistId") ? (
            <p className="mb-3 text-xs text-admin-text-dim">
              {t("payments.table.specialist")}: {searchParams.get("specialistId")}
            </p>
          ) : null}
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-admin-text-dim border-b border-admin-border">
                <th className="py-2 pr-3">{t("payments.table.date")}</th>
                <th className="py-2 pr-3">{t("payments.table.service")}</th>
                <th className="py-2 pr-3">{t("payments.table.specialist")}</th>
                <th className="py-2 pr-3">{t("payments.table.client")}</th>
                <th className="py-2 pr-3">{t("payments.table.status")}</th>
                <th className="py-2 pr-3">{t("payments.table.total")}</th>
                <th className="py-2">{t("payments.table.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {(bookings?.data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-admin-text-dim">
                    {t("common.noResults")}
                  </td>
                </tr>
              ) : (bookings?.data ?? []).map((b) => (
                <tr key={b._id} className="border-b border-admin-border/40 align-top">
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {b.scheduled_at ? format(new Date(b.scheduled_at), "yyyy-MM-dd HH:mm") : "—"}
                  </td>
                  <td className="py-2 pr-3">{b.service_snapshot?.title}</td>
                  <td className="py-2 pr-3">
                    {b.specialist_id?._id ? (
                      <Link
                        to={`/payments?tab=bookings&specialistId=${b.specialist_id._id}`}
                        className="text-admin-primary hover:underline"
                        onClick={(e) => {
                          e.preventDefault();
                          const p = new URLSearchParams(searchParams);
                          p.set("tab", "bookings");
                          p.set("specialistId", String(b.specialist_id?._id));
                          p.delete("page");
                          setSearchParams(p);
                        }}
                      >
                        {b.specialist_id?.name ?? "—"}
                      </Link>
                    ) : (
                      b.specialist_id?.name ?? "—"
                    )}
                    {marketplaceOn ? (
                      <div className="text-xs text-admin-text-dim">{b.specialist_id?.kyc_status}</div>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">
                    {b.user_id?._id ? (
                      <button
                        type="button"
                        className="text-left text-admin-primary hover:underline"
                        onClick={() => navigate("/users", { state: { openUserId: b.user_id?._id } })}
                      >
                        {b.user_id?.nickname ?? b.user_id?.email}
                      </button>
                    ) : (
                      b.user_id?.nickname ?? b.user_id?.email
                    )}
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs">
                    {t(`payments.status.${b.status}` as "payments.status.paid") === `payments.status.${b.status}`
                      ? b.status
                      : t(`payments.status.${b.status}` as "payments.status.paid")}
                    {b.status === "disputed" ? (
                      <span className="ml-1 text-amber-400" title={t("payments.disputedReview")}>
                        ⚠
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">{eur(b.total_charge_cents ?? b.service_snapshot?.price_cents ?? 0)}</td>
                  <td className="py-2 min-w-[200px]">
                    <BookingLedgerPanel bookingId={b._id} />
                    <BookingActionsPanel
                      bookingId={b._id}
                      status={b.status}
                      totalCents={b.total_charge_cents ?? b.service_snapshot?.price_cents ?? 0}
                      orderCents={b.service_snapshot?.price_cents ?? 0}
                      refundedCents={b.dispute_refund_cents}
                      currency={b.service_snapshot?.currency}
                      frozen={b.dispute_frozen}
                      payoutStatus={b.payout_status}
                      payoutFailureReason={b.payout_failure_reason}
                      onChanged={() => revalidator.revalidate()}
                    />
                    {b.status === "disputed" ? (
                      <DisputeResolvePanel
                        bookingId={b._id}
                        disputeReason={b.dispute_reason}
                        evidenceUrls={b.dispute_evidence_urls}
                        totalCents={b.total_charge_cents ?? b.service_snapshot?.price_cents}
                        status={b.status}
                        disputeResolved={Boolean(b.dispute_resolved_at || b.dispute_resolution)}
                        onResolved={() => revalidator.revalidate()}
                      />
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(bookings?.total ?? 0) > (bookings?.limit ?? 50) ? (
            <div className="mt-4 flex items-center justify-between text-xs text-admin-text-dim">
              <button
                type="button"
                disabled={(bookings?.page ?? 1) <= 1}
                onClick={() => setPage((bookings?.page ?? 1) - 1)}
                className="rounded-lg border border-admin-border px-3 py-1.5 hover:text-admin-text disabled:opacity-40"
              >
                {t("common.previous")}
              </button>
              <span>
                {t("common.page", {
                  current: bookings?.page ?? 1,
                  total: Math.max(1, Math.ceil((bookings?.total ?? 0) / (bookings?.limit ?? 50))),
                })}
              </span>
              <button
                type="button"
                disabled={(bookings?.page ?? 1) >= Math.ceil((bookings?.total ?? 0) / (bookings?.limit ?? 50))}
                onClick={() => setPage((bookings?.page ?? 1) + 1)}
                className="rounded-lg border border-admin-border px-3 py-1.5 hover:text-admin-text disabled:opacity-40"
              >
                {t("common.next")}
              </button>
            </div>
          ) : null}
        </GlassCard>
      ) : null}

      {!isLoading && activeTab === "courses" ? <CourseOrdersPanel /> : null}

      {!isLoading && activeTab === "payouts" ? (
        <SpecialistPayoutsPanel onChanged={() => revalidator.revalidate()} />
      ) : null}

      {!isLoading && activeTab === "subscriptions" ? (
        <div className="space-y-4">
          <AdminCard className="overflow-x-auto">
            <h2 className="mb-3 text-sm font-semibold text-admin-text">{t("payments.subscriptions.clients")}</h2>
            <div className="mb-3 flex flex-wrap gap-2">
              {["", "trial", "active", "grace_period", "billing_retry", "cancelled", "expired"].map((s) => (
                <button
                  key={s || "all"}
                  type="button"
                  onClick={() => {
                    const p = new URLSearchParams(searchParams);
                    if (s) p.set("status", s);
                    else p.delete("status");
                    p.delete("page");
                    setSearchParams(p);
                  }}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold border ${
                    (searchParams.get("status") || "") === s
                      ? "border-admin-primary text-admin-primary"
                      : "border-admin-border text-admin-text-dim"
                  }`}
                >
                  {s || t("payments.filter.all")}
                </button>
              ))}
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-admin-text-dim border-b border-admin-border">
                  <th className="py-2 pr-3">{t("payments.table.user")}</th>
                  <th className="py-2 pr-3">{t("payments.table.status")}</th>
                  <th className="py-2 pr-3">{t("payments.table.provider")}</th>
                  <th className="py-2">{t("payments.table.expires")}</th>
                </tr>
              </thead>
              <tbody>
                {((subscriptions?.data ?? []) as Array<Record<string, string>>).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-sm text-admin-text-dim">
                      {t("common.noResults")}
                    </td>
                  </tr>
                ) : ((subscriptions?.data ?? []) as Array<Record<string, string>>).map((u) => (
                  <tr
                    key={String(u._id)}
                    className="cursor-pointer border-b border-admin-border/40 hover:bg-admin-primary/5"
                    onClick={() => navigate("/users", { state: { openUserId: String(u._id) } })}
                  >
                    <td className="py-2 pr-3">{u.nickname ?? u.email}</td>
                    <td className="py-2 pr-3 font-mono text-xs">
                      {u.isSubscribed ? u.subscriptionStatus : u.app_trial_ends_at ? "trial" : u.subscriptionStatus}
                    </td>
                    <td className="py-2 pr-3">{u.subscriptionProvider || "—"}</td>
                    <td className="py-2">
                      {u.subscriptionExpiresAt
                        ? format(new Date(u.subscriptionExpiresAt), "yyyy-MM-dd")
                        : u.app_trial_ends_at
                          ? format(new Date(u.app_trial_ends_at), "yyyy-MM-dd")
                          : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(subscriptions?.total ?? 0) > (subscriptions?.limit ?? 50) ? (
              <div className="mt-4 flex items-center justify-between text-xs text-admin-text-dim">
                <button
                  type="button"
                  disabled={(subscriptions?.page ?? 1) <= 1}
                  onClick={() => setPage((subscriptions?.page ?? 1) - 1)}
                  className="rounded-lg border border-admin-border px-3 py-1.5 hover:text-admin-text disabled:opacity-40"
                >
                  {t("common.previous")}
                </button>
                <span>
                  {t("common.page", {
                    current: subscriptions?.page ?? 1,
                    total: Math.max(1, Math.ceil((subscriptions?.total ?? 0) / (subscriptions?.limit ?? 50))),
                  })}
                </span>
                <button
                  type="button"
                  disabled={(subscriptions?.page ?? 1) >= Math.ceil((subscriptions?.total ?? 0) / (subscriptions?.limit ?? 50))}
                  onClick={() => setPage((subscriptions?.page ?? 1) + 1)}
                  className="rounded-lg border border-admin-border px-3 py-1.5 hover:text-admin-text disabled:opacity-40"
                >
                  {t("common.next")}
                </button>
              </div>
            ) : null}
          </AdminCard>

          <AdminCard className="overflow-x-auto">
            <h2 className="mb-3 text-sm font-semibold text-admin-text">{t("payments.subscriptions.specialists")}</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-admin-text-dim border-b border-admin-border">
                  <th className="py-2 pr-3">{t("payments.table.specialist")}</th>
                  <th className="py-2 pr-3">{t("payments.table.status")}</th>
                  <th className="py-2 pr-3">{t("payments.table.provider")}</th>
                  <th className="py-2">{t("payments.table.expires")}</th>
                </tr>
              </thead>
              <tbody>
                {((specialistSubscriptions?.data ?? []) as Array<Record<string, string>>).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-sm text-admin-text-dim">
                      {t("common.noResults")}
                    </td>
                  </tr>
                ) : ((specialistSubscriptions?.data ?? []) as Array<Record<string, string>>).map((s) => (
                  <tr key={String(s._id)} className="border-b border-admin-border/40">
                    <td className="py-2 pr-3">{s.name ?? s.email}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{s.specialistSubscriptionStatus ?? "none"}</td>
                    <td className="py-2 pr-3">{s.specialistSubscriptionProvider ?? "none"}</td>
                    <td className="py-2">
                      {s.specialistSubscriptionExpiresAt
                        ? format(new Date(s.specialistSubscriptionExpiresAt), "yyyy-MM-dd")
                        : s.trialEndsAt
                          ? format(new Date(s.trialEndsAt), "yyyy-MM-dd")
                          : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminCard>
        </div>
      ) : null}

      {!isLoading && activeTab === "ambassadors" ? (
        <div className="space-y-4">
          <AmbassadorNetworkPanel ambassadors={ambassadors} t={t} eur={eur} onChanged={() => revalidator.revalidate()} />
          <AdminCard className="overflow-x-auto">
            <h2 className="mb-3 text-sm font-semibold text-admin-text">{t("payments.referrals.title")}</h2>
            <p className="mb-3 text-xs text-admin-text-dim">
              {t("payments.referrals.recruits")}: {String((referrals as { recruitCount?: number } | null)?.recruitCount ?? 0)}
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-admin-text-dim border-b border-admin-border">
                  <th className="py-2 pr-3">{t("payments.table.specialist")}</th>
                  <th className="py-2 pr-3">{t("specialists.roster.invite")}</th>
                  <th className="py-2">{t("payments.referrals.recruits")}</th>
                </tr>
              </thead>
              <tbody>
                {(((referrals as { referrers?: Array<Record<string, unknown>> } | null)?.referrers ?? [])).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-sm text-admin-text-dim">{t("common.noResults")}</td>
                  </tr>
                ) : ((referrals as { referrers?: Array<Record<string, unknown>> } | null)?.referrers ?? []).map((row) => (
                  <tr key={String(row._id)} className="border-b border-admin-border/40">
                    <td className="py-2 pr-3">{String(row.name ?? "—")}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{String(row.referral_code ?? "—")}</td>
                    <td className="py-2">{String(row.recruit_count ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminCard>
          <ReferralAccrualsTable rows={(referralAccruals?.data ?? []) as Array<Record<string, unknown>>} t={t} eur={eur} />
        </div>
      ) : null}

      {!isLoading && activeTab === "accruals" ? (
        <div className="space-y-4">
          <ReferralAccrualsTable rows={(referralAccruals?.data ?? []) as Array<Record<string, unknown>>} t={t} eur={eur} />
          {!marketplaceOn ? <MarketplacePauseBanner parked /> : null}
        <AdminCard className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-admin-text-dim border-b border-admin-border">
                <th className="py-2 pr-3">{t("payments.accruals.ambassador")}</th>
                <th className="py-2 pr-3">{t("payments.accruals.kind")}</th>
                <th className="py-2 pr-3">{t("payments.accruals.order")}</th>
                <th className="py-2 pr-3">{t("payments.accruals.state")}</th>
                <th className="py-2 pr-3">{t("payments.accruals.amount")}</th>
                <th className="py-2">{t("payments.accruals.transferableAfter")}</th>
              </tr>
            </thead>
            <tbody>
              {((accruals?.data ?? []) as Array<Record<string, unknown>>).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-admin-text-dim">
                    {t("common.noResults")}
                  </td>
                </tr>
              ) : ((accruals?.data ?? []) as Array<Record<string, unknown>>).map((row) => {
                const ambassador = row.ambassador_id as { name?: string } | undefined;
                const order = row.order_id as { service_snapshot?: { title?: string } } | undefined;
                const kind = String(row.kind ?? "marketplace");
                const title =
                  kind === "subscriber_acquisition"
                    ? t("payments.accruals.subscriberAcquisition")
                    : order?.service_snapshot?.title ?? "—";
                return (
                  <tr key={String(row._id)} className="border-b border-admin-border/40">
                    <td className="py-2 pr-3">{ambassador?.name ?? "—"}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{kind}</td>
                    <td className="py-2 pr-3">{title}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{String(row.state)}</td>
                    <td className="py-2 pr-3">{eur(Number(row.amount_cents ?? 0))}</td>
                    <td className="py-2">
                      {row.transferable_after
                        ? format(new Date(String(row.transferable_after)), "yyyy-MM-dd")
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </AdminCard>
        </div>
      ) : null}

      {!isLoading && activeTab === "compliance" ? (
        <ComplianceTab />
      ) : null}
    </AdminPageShell>
  );
}

function ReferralAccrualsTable({
  rows,
  t,
  eur,
}: {
  rows: Array<Record<string, unknown>>;
  t: (key: keyof import("../../i18n/translations").AdminMessages) => string;
  eur: (cents: number) => string;
}) {
  return (
    <AdminCard className="overflow-x-auto">
      <h2 className="mb-3 text-sm font-semibold text-admin-text">{t("payments.referrals.title")}</h2>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-admin-text-dim border-b border-admin-border">
            <th className="py-2 pr-3">{t("payments.table.specialist")}</th>
            <th className="py-2 pr-3">{t("payments.accruals.kind")}</th>
            <th className="py-2 pr-3">{t("payments.accruals.state")}</th>
            <th className="py-2">{t("payments.accruals.amount")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={4} className="py-8 text-center text-sm text-admin-text-dim">{t("common.noResults")}</td>
            </tr>
          ) : (
            rows.map((row) => {
              const referrer = row.referrer_specialist_id as { name?: string } | undefined;
              const recruit = row.recruit_specialist_id as { name?: string } | undefined;
              return (
                <tr key={String(row._id)} className="border-b border-admin-border/40">
                  <td className="py-2 pr-3">{referrer?.name ?? "—"} → {recruit?.name ?? "—"}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{String(row.kind ?? "subscription")}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{String(row.state ?? "—")}</td>
                  <td className="py-2">{eur(Number(row.amount_cents ?? 0))}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </AdminCard>
  );
}

function ComplianceTab() {
  const { t } = useAdminT();
  const year = new Date().getFullYear();
  const [downloading, setDownloading] = useState(false);
  const [morStatus, setMorStatus] = useState<Record<string, unknown> | null>(null);
  const [signedOffBy, setSignedOffBy] = useState("");
  const [lawyerRef, setLawyerRef] = useState("");
  const [savingMor, setSavingMor] = useState(false);
  const [stripeTax, setStripeTax] = useState(false);
  const [sepaEnabled, setSepaEnabled] = useState(true);
  const [subAcqEnabled, setSubAcqEnabled] = useState(false);
  const [subAcqCents, setSubAcqCents] = useState(0);

  const loadMor = async () => {
    const res = await axiosAuth.get<{ data: Record<string, unknown> }>(
      "/api/v1/stats/payments/compliance/mor",
    );
    setMorStatus(res.data.data);
    setStripeTax(Boolean(res.data.data.stripeTaxEnabled));
    setSepaEnabled(res.data.data.sepaEnabled !== false);
    setSubAcqEnabled(Boolean(res.data.data.subscriberAcquisitionRewardEnabled));
    setSubAcqCents(Number(res.data.data.subscriberAcquisitionRewardCents ?? 0));
  };

  useEffect(() => {
    void loadMor();
  }, []);

  const saveMorSignOff = async () => {
    if (!signedOffBy.trim()) return;
    setSavingMor(true);
    try {
      await axiosAuth.post("/api/v1/stats/payments/compliance/mor/sign-off", {
        signedOffBy,
        lawyerReference: lawyerRef || undefined,
      });
      setSignedOffBy("");
      setLawyerRef("");
      await loadMor();
    } finally {
      setSavingMor(false);
    }
  };

  const savePlatformConfig = async () => {
    setSavingMor(true);
    try {
      await axiosAuth.patch("/api/v1/stats/payments/compliance/config", {
        stripeTaxEnabled: stripeTax,
        sepaEnabled: sepaEnabled,
        subscriberAcquisitionRewardEnabled: subAcqEnabled,
        subscriberAcquisitionRewardCents: subAcqCents,
      });
      await loadMor();
    } finally {
      setSavingMor(false);
    }
  };

  const downloadDac7 = async () => {
    setDownloading(true);
    try {
      const res = await axiosAuth.get(`/api/v1/stats/payments/dac7-export?year=${year}`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dac7-specialists-${year}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-5">
      <GlassCard className="p-5 sm:p-6 flex flex-col gap-5">
        <div className="space-y-2">
          <h2 className="text-base font-bold text-admin-text">
            {t("payments.compliance.pageTitle")}
          </h2>
          <p className="text-sm text-admin-text-dim leading-relaxed max-w-4xl">
            {t("payments.compliance.pageIntro")}
          </p>
        </div>
        <div className="rounded-xl border border-admin-border/60 bg-admin-panel/40 p-4 sm:p-5 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-admin-text-muted">
            {t("payments.compliance.pageWhat")}
          </p>
          <ul className="space-y-2.5 text-sm text-admin-text-dim leading-relaxed list-disc pl-5">
            <li>{t("payments.compliance.pageBulletMor")}</li>
            <li>{t("payments.compliance.pageBulletRouting")}</li>
            <li>{t("payments.compliance.pageBulletDac7")}</li>
            <li>{t("payments.compliance.pageBulletReconcile")}</li>
            <li>{t("payments.compliance.pageBulletCollusion")}</li>
          </ul>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      <GlassCard className="p-5 sm:p-6 flex flex-col gap-5">
        <div className="space-y-2">
          <h2 className="font-bold text-admin-text">{t("payments.compliance.morTitle")}</h2>
          <p className="text-sm text-admin-text-dim leading-relaxed">
            {t("payments.compliance.morDesc")}
          </p>
        </div>
        {morStatus ? (
          <p className="rounded-lg border border-admin-border/50 bg-admin-bg/30 px-3.5 py-2.5 text-xs font-mono text-admin-text">
            {t("payments.compliance.statusLabel")} {String(morStatus.morLegalStatus)} · {t("payments.compliance.terms")} {String(morStatus.morTermsVersion)}
            {morStatus.morSignedOffAt
              ? ` · ${t("payments.compliance.signed")} ${format(new Date(String(morStatus.morSignedOffAt)), "PP")}`
              : ""}
          </p>
        ) : null}
        {morStatus?.morLegalStatus !== "signed_off" ? (
          <div className="flex flex-col gap-4">
            <AdminInput
              label={t("payments.compliance.signedOffBy")}
              placeholder={t("payments.compliance.signedOffBy")}
              value={signedOffBy}
              onChange={(e) => setSignedOffBy(e.target.value)}
            />
            <AdminInput
              label={t("payments.compliance.lawyerRef")}
              placeholder={t("payments.compliance.lawyerRef")}
              value={lawyerRef}
              onChange={(e) => setLawyerRef(e.target.value)}
            />
            <button
              type="button"
              onClick={saveMorSignOff}
              disabled={savingMor || !signedOffBy.trim()}
              className="self-start rounded-xl px-4 py-2.5 text-sm font-semibold bg-admin-primary text-admin-bg disabled:opacity-50"
            >
              {savingMor ? t("payments.compliance.saving") : t("payments.compliance.recordSignOff")}
            </button>
          </div>
        ) : (
          <p className="text-sm text-admin-success">{t("payments.compliance.signOffRecorded")}</p>
        )}
      </GlassCard>

      <GlassCard className="p-5 sm:p-6 flex flex-col gap-5">
        <div className="space-y-2">
          <h2 className="font-bold text-admin-text">{t("payments.compliance.routingTitle")}</h2>
          <p className="text-sm text-admin-text-dim leading-relaxed">
            {t("payments.compliance.routingDesc")}
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <AdminCheckbox
            checked={stripeTax}
            onChange={setStripeTax}
            label={t("payments.compliance.stripeTax")}
          />
          <AdminCheckbox
            checked={sepaEnabled}
            onChange={setSepaEnabled}
            label={t("payments.compliance.sepa")}
          />
        </div>
        <div className="border-t border-admin-border/50 pt-5 flex flex-col gap-4">
          <div className="space-y-2">
            <h3 className="font-semibold text-admin-text text-sm">
              {t("payments.compliance.subAcqTitle")}
            </h3>
            <p className="text-xs text-admin-text-dim leading-relaxed">
              {t("payments.compliance.subAcqDesc")}
            </p>
          </div>
          <AdminCheckbox
            checked={subAcqEnabled}
            onChange={setSubAcqEnabled}
            label={t("payments.compliance.subAcqEnabled")}
          />
          <AdminInput
            type="number"
            min={0}
            step={1}
            label={t("payments.compliance.subAcqCents")}
            value={subAcqCents}
            onChange={(e) => setSubAcqCents(Number(e.target.value) || 0)}
            wrapClassName="max-w-xs"
            className="no-spinner"
          />
        </div>
        <button
          type="button"
          onClick={savePlatformConfig}
          disabled={savingMor}
          className="self-start rounded-xl px-4 py-2.5 text-sm font-semibold border border-admin-border text-admin-text hover:bg-admin-bg/50 disabled:opacity-50"
        >
          {t("payments.compliance.saveRouting")}
        </button>
      </GlassCard>

      <GlassCard className="p-5 sm:p-6 flex flex-col gap-5">
        <div className="space-y-2">
          <h2 className="font-bold text-admin-text">{t("payments.compliance.dac7Title")}</h2>
          <p className="text-sm text-admin-text-dim leading-relaxed">
            {t("payments.compliance.dac7Desc")}
          </p>
        </div>
        <button
          type="button"
          onClick={downloadDac7}
          disabled={downloading}
          className="self-start inline-flex rounded-xl px-4 py-2.5 text-sm font-semibold border border-admin-primary text-admin-primary hover:bg-admin-primary/10 disabled:opacity-50"
        >
          {downloading ? t("common.preparing") : t("payments.compliance.downloadCsv", { year })}
        </button>
      </GlassCard>
      <ReconcileCard />
      <CollusionGraphCard />
      </div>
    </div>
  );
}

function CollusionGraphCard() {
  const { t } = useAdminT();
  const [userId, setUserId] = useState("");
  const [graph, setGraph] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!userId.trim()) return;
    setLoading(true);
    try {
      const res = await axiosAuth.get<{ data: Record<string, unknown> }>(
        `/api/v1/stats/payments/users/${userId.trim()}/collusion-graph`,
      );
      setGraph(res.data.data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <GlassCard className="p-5 sm:p-6 flex flex-col gap-5 lg:col-span-2">
      <div className="space-y-2">
        <h2 className="font-bold text-admin-text">{t("payments.compliance.collusionTitle")}</h2>
        <p className="text-sm text-admin-text-dim leading-relaxed">
          {t("payments.compliance.collusionDesc")}
        </p>
      </div>
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <AdminInput
          label={t("payments.compliance.userIdPlaceholder")}
          placeholder={t("payments.compliance.userIdPlaceholder")}
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          wrapClassName="flex-1 sm:max-w-md"
          className="font-mono"
        />
        <button
          type="button"
          onClick={load}
          disabled={loading || !userId.trim()}
          className="shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold border border-admin-border text-admin-text hover:bg-admin-bg/50 disabled:opacity-50"
        >
          {loading ? t("common.loading") : t("payments.compliance.loadGraph")}
        </button>
      </div>
      {graph ? (
        <pre className="text-[10px] max-h-48 overflow-auto bg-black/30 p-3 rounded-xl text-admin-text-dim">
          {JSON.stringify(graph, null, 2)}
        </pre>
      ) : null}
    </GlassCard>
  );
}

function ReconcileCard() {
  const { t } = useAdminT();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await axiosAuth.get<{ data: Array<Record<string, unknown>> }>(
        "/api/v1/stats/payments/reconcile",
      );
      setRows(res.data.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  return (
    <GlassCard className="p-5 sm:p-6 flex flex-col gap-5">
      <div className="space-y-2">
        <h2 className="font-bold text-admin-text">{t("payments.compliance.reconcileTitle")}</h2>
        <p className="text-sm text-admin-text-dim leading-relaxed">
          {t("payments.compliance.reconcileDesc")}
        </p>
      </div>
      <button
        type="button"
        onClick={load}
        disabled={loading}
        className="self-start rounded-xl px-4 py-2.5 text-sm font-semibold border border-admin-border text-admin-text hover:bg-admin-bg/50 disabled:opacity-50"
      >
        {loading ? t("payments.compliance.checking") : t("payments.compliance.runCheck")}
      </button>
      {rows.length === 0 && !loading ? (
        <p className="rounded-lg border border-admin-border/40 bg-admin-bg/25 px-3.5 py-2.5 text-xs text-admin-text-dim">
          {t("payments.compliance.noMismatches")}
        </p>
      ) : null}
      {rows.length > 0 ? (
        <ul className="text-xs space-y-2 font-mono text-amber-300">
          {rows.map((r) => (
            <li key={String(r.bookingId)}>
              {t("payments.compliance.mismatchLine", {
                bookingId: String(r.bookingId),
                kind: String(r.kind),
                expected: String(r.expectedCents),
                actual: String(r.actualCents),
              })}
            </li>
          ))}
        </ul>
      ) : null}
    </GlassCard>
  );
}
