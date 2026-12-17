import { Link } from "react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GlassCard } from "../cards/card-glass";
import { KpiSparkStrip, type KpiItem } from "../charts/kpi-spark-strip";
import { AdminCard, AdminSection, AdminTable, AdminTableBody, AdminTableHead, AdminTh } from "../admin";
import { formatPrice } from "./constants";
import { useAdminT } from "../../store/locale/locale";
import type { AdminMessages } from "../../i18n/translations";
import type {
  MarketplaceAnalyticsData,
  MarketplaceSuggestion,
} from "../../types/specialist/marketplace-analytics";
import { useProductFlags } from "../../store/product/productFlags";

function eur(cents: number) {
  return formatPrice(cents, "EUR");
}

const SUGGESTION_HINT_KEYS = {
  no_stripe: "specialists.overview.suggestion.no_stripe",
  no_open_slots: "specialists.overview.suggestion.no_open_slots",
  no_priced_service: "specialists.overview.suggestion.no_priced_service",
  no_timed_service: "specialists.overview.suggestion.no_timed_service",
  bad_timezone: "specialists.overview.suggestion.bad_timezone",
  inactive_with_recent_demand: "specialists.overview.suggestion.inactive_with_recent_demand",
  high_dispute_rate: "specialists.overview.suggestion.high_dispute_rate",
  missing_profile: "specialists.overview.suggestion.missing_profile",
  must_change_password: "specialists.overview.suggestion.must_change_password",
  trial_expired: "specialists.overview.suggestion.trial_expired",
  subscription_inactive: "specialists.overview.suggestion.subscription_inactive",
} as const satisfies Record<string, keyof AdminMessages>;

function suggestionHint(
  code: MarketplaceSuggestion["code"],
  t: (key: keyof AdminMessages, params?: Record<string, string | number>) => string,
) {
  const key = SUGGESTION_HINT_KEYS[code as keyof typeof SUGGESTION_HINT_KEYS];
  return key ? t(key) : code;
}

const STATUS_COLORS = ["#1E6B59", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#64748B", "#14B8A6"];

type Props = {
  analytics: MarketplaceAnalyticsData | null;
  onOpenSpecialist: (id: string) => void;
  onGoDirectory: (opts?: { suggestion?: MarketplaceSuggestion }) => void;
};

export function SpecialistsOverviewPanel({ analytics, onOpenSpecialist, onGoDirectory }: Props) {
  const { t } = useAdminT();
  const marketplaceOn = useProductFlags((s) => s.marketplacePaymentsEnabled);

  if (!analytics) {
    return (
      <GlassCard className="border-admin-border/40">
        <p className="text-sm text-admin-text-dim">{t("specialists.overview.loadFailed")}</p>
      </GlassCard>
    );
  }

  const { summary, series, leaderboard, suggestions } = analytics;
  const gmvSpark = series.map((s) => s.gmvCents / 100);
  const bookingSpark = series.map((s) => s.bookings);

  const kpiItems: KpiItem[] = marketplaceOn
    ? [
        {
          key: "gmv",
          label: t("specialists.overview.kpi.gmv"),
          value: eur(summary.gmvCents),
          hint: t("specialists.overview.kpi.inRange"),
          spark: gmvSpark,
          accent: "#1E6B59",
        },
        {
          key: "bookings",
          label: t("specialists.overview.kpi.bookings"),
          value: summary.bookingsTotal,
          hint: t("specialists.overview.kpi.allStatuses"),
          spark: bookingSpark,
          accent: "#3B82F6",
        },
        {
          key: "fees",
          label: t("specialists.overview.kpi.platformFee"),
          value: eur(summary.platformFeeCents),
          spark: gmvSpark,
          accent: "#F59E0B",
        },
        {
          key: "rating",
          label: t("specialists.overview.kpi.avgRating"),
          value: summary.avgRating != null ? summary.avgRating.toFixed(1) : "—",
          accent: "#8B5CF6",
        },
        {
          key: "unhealthy",
          label: t("specialists.overview.kpi.unhealthy"),
          value: summary.readiness.unhealthy,
          hint: t("specialists.overview.kpi.ofPortal", { n: summary.readiness.portal }),
          accent: "#EF4444",
        },
        {
          key: "noStripe",
          label: t("specialists.overview.kpi.noStripe"),
          value: summary.readiness.noStripe,
          hint: t("specialists.overview.kpi.portalMissingConnect"),
          accent: "#F97316",
        },
      ]
    : [
        {
          key: "bookings",
          label: t("specialists.overview.kpi.bookings"),
          value: summary.bookingsTotal,
          hint: t("specialists.overview.kpi.allStatuses"),
          spark: bookingSpark,
          accent: "#3B82F6",
        },
        {
          key: "trial",
          label: t("specialists.overview.kpi.trialActive"),
          value: summary.readiness.trialActive ?? 0,
          accent: "#1E6B59",
        },
        {
          key: "saas",
          label: t("specialists.overview.kpi.saasActive"),
          value: summary.readiness.saasActive ?? 0,
          accent: "#2B6CB0",
        },
        {
          key: "expiring",
          label: t("specialists.overview.kpi.trialExpiring"),
          value: summary.readiness.trialExpiring7d ?? 0,
          accent: "#D69E2E",
        },
        {
          key: "password",
          label: t("specialists.overview.kpi.passwordGate"),
          value: summary.readiness.passwordGate ?? 0,
          accent: "#F97316",
        },
        {
          key: "slots",
          label: t("specialists.overview.kpi.noSlots"),
          value: summary.readiness.noSlots,
          accent: "#EF4444",
        },
      ];

  const statusData = Object.entries(summary.bookingsByStatus).map(([status, count]) => ({
    status,
    count,
  }));

  const severityClass = (s: MarketplaceSuggestion["severity"]) =>
    s === "critical"
      ? "border-admin-error/40 bg-admin-error/10 text-admin-error"
      : s === "warning"
        ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
        : "border-admin-border/50 bg-admin-panel/40 text-admin-text-dim";

  const handleSuggestion = (s: MarketplaceSuggestion) => {
    if (s.hrefHint === "booking_health") return;
    if (s.hrefHint === "payouts") return;
    if (s.hrefHint === "detail" && s.specialistId) {
      onOpenSpecialist(s.specialistId);
      return;
    }
    onGoDirectory({ suggestion: s });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Link
          to="/specialists/booking"
          className="inline-flex items-center rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:border-amber-500/50"
        >
          {t("nav.bookingHealth")}
        </Link>
        {marketplaceOn ? (
          <Link
            to="/payments?tab=payouts"
            className="inline-flex items-center rounded-xl border border-admin-border/60 bg-admin-panel/40 px-3.5 py-2 text-xs font-semibold text-admin-text-dim hover:border-admin-primary/40 hover:text-admin-text"
          >
            {t("specialists.overview.linkPayouts")}
          </Link>
        ) : (
          <Link
            to="/payments?tab=subscriptions"
            className="inline-flex items-center rounded-xl border border-admin-border/60 bg-admin-panel/40 px-3.5 py-2 text-xs font-semibold text-admin-text-dim hover:border-admin-primary/40 hover:text-admin-text"
          >
            {t("payments.tab.subscriptions")}
          </Link>
        )}
      </div>

      <KpiSparkStrip items={kpiItems} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <AdminCard className="!p-4">
          <h3 className="mb-3 text-sm font-semibold text-admin-text">
            {t("specialists.overview.gmvTrend")}
          </h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="bucket" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} width={48} />
                <Tooltip
                  contentStyle={{
                    background: "#0f172a",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  formatter={(value) => [
                    typeof value === "number" ? eur(value) : String(value ?? ""),
                    t("specialists.overview.kpi.gmv"),
                  ]}
                />
                <Bar dataKey="gmvCents" fill="#1E6B59" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </AdminCard>

        <AdminCard className="!p-4">
          <h3 className="mb-3 text-sm font-semibold text-admin-text">
            {t("specialists.overview.bookingMix")}
          </h3>
          {statusData.length === 0 ? (
            <p className="py-12 text-center text-sm text-admin-text-muted">
              {t("specialists.overview.noBookings")}
            </p>
          ) : (
            <div className="flex h-48 items-center gap-4">
              <div className="h-full min-w-0 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="count"
                      nameKey="status"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {statusData.map((_, i) => (
                        <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: "#0f172a",
                        border: "1px solid rgba(255,255,255,0.1)",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="w-36 shrink-0 space-y-1.5 text-[11px]">
                {statusData.map((row, i) => (
                  <li key={row.status} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 truncate text-admin-text-dim">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: STATUS_COLORS[i % STATUS_COLORS.length] }}
                      />
                      {row.status}
                    </span>
                    <span className="font-mono text-admin-text">{row.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </AdminCard>
      </div>

      <AdminSection title={t("specialists.overview.suggestionsTitle")} description={t("specialists.overview.suggestionsDesc")}>
        {suggestions.length === 0 ? (
          <p className="rounded-xl border border-admin-success/30 bg-admin-success/10 px-4 py-3 text-sm text-admin-success">
            {t("specialists.overview.suggestionsEmpty")}
          </p>
        ) : (
          <ul className="space-y-2">
            {suggestions.map((s, idx) => {
              const isLink =
                s.hrefHint === "booking_health" || s.hrefHint === "payouts";
              const to =
                s.hrefHint === "booking_health"
                  ? "/specialists/booking"
                  : s.hrefHint === "payouts"
                    ? "/payments?tab=payouts"
                    : undefined;
              const content = (
                <span className="flex flex-1 items-start justify-between gap-3 text-left">
                  <span>
                    <span className="block text-sm font-semibold">{s.title}</span>
                    <span className="mt-0.5 block text-[11px] opacity-80">
                      {suggestionHint(s.code, t)}
                    </span>
                  </span>
                  {s.count != null ? (
                    <span className="shrink-0 font-mono text-xs opacity-90">{s.count}</span>
                  ) : null}
                </span>
              );
              return (
                <li key={`${s.code}-${s.specialistId ?? idx}`}>
                  {isLink && to ? (
                    <Link
                      to={to}
                      className={`flex w-full items-center rounded-xl border px-4 py-3 transition-colors hover:brightness-110 ${severityClass(s.severity)}`}
                    >
                      {content}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSuggestion(s)}
                      className={`flex w-full items-center rounded-xl border px-4 py-3 transition-colors hover:brightness-110 ${severityClass(s.severity)}`}
                    >
                      {content}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </AdminSection>

      <AdminSection title={t("specialists.overview.leaderboardTitle")} description={t("specialists.overview.leaderboardDesc")}>
        {leaderboard.length === 0 ? (
          <p className="text-sm text-admin-text-muted">{t("specialists.overview.noBookings")}</p>
        ) : (
          <AdminTable>
            <AdminTableHead>
              <tr>
                <AdminTh>{t("specialists.table.specialist")}</AdminTh>
                <AdminTh className="hidden sm:table-cell">{t("specialists.overview.col.bookings")}</AdminTh>
                <AdminTh>{t("specialists.overview.kpi.gmv")}</AdminTh>
                <AdminTh className="hidden md:table-cell">{t("specialists.overview.col.slots")}</AdminTh>
                <AdminTh className="hidden lg:table-cell">{t("specialists.overview.col.rating")}</AdminTh>
              </tr>
            </AdminTableHead>
            <AdminTableBody>
              {leaderboard.map((row) => (
                <tr
                  key={row.specialistId}
                  className="cursor-pointer border-t border-admin-border/40 hover:bg-admin-primary/5"
                  onClick={() => onOpenSpecialist(row.specialistId)}
                >
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-admin-text">{row.name}</p>
                    <p className="text-[11px] text-admin-text-muted">
                      {row.portal_enabled ? t("specialists.metric.portal") : "—"}
                      {!row.stripe_connected && row.portal_enabled
                        ? ` · ${t("specialists.overview.kpi.noStripe")}`
                        : ""}
                    </p>
                  </td>
                  <td className="hidden py-2.5 pr-3 font-mono text-sm sm:table-cell">{row.bookings}</td>
                  <td className="py-2.5 pr-3 font-mono text-sm">{eur(row.gmvCents)}</td>
                  <td className="hidden py-2.5 pr-3 font-mono text-sm md:table-cell">
                    {row.open_slots_next_14}
                  </td>
                  <td className="hidden py-2.5 font-mono text-sm lg:table-cell">
                    {row.avgRating != null ? row.avgRating.toFixed(1) : "—"}
                  </td>
                </tr>
              ))}
            </AdminTableBody>
          </AdminTable>
        )}
      </AdminSection>
    </div>
  );
}
