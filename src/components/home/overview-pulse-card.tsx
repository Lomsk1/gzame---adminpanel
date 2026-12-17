import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowUpRight, Cpu, LineChart, Wallet } from "lucide-react";
import { format, subDays } from "date-fns";
import { AdminCard } from "../admin";
import axiosAuth from "../../helper/axios";
import { useAdminT } from "../../store/locale/locale";

type RevenuePulse = {
  netCents: number;
  currency: string;
  activeSubscribers: number;
  clientCents: number;
  specialistCents: number;
};

/** Replaces the dead Oracle widget with actionable money + AI pulse. */
export function OverviewPulseCard() {
  const { t } = useAdminT();
  const [rev, setRev] = useState<RevenuePulse | null>(null);

  useEffect(() => {
    let cancelled = false;
    const to = format(new Date(), "yyyy-MM-dd");
    const from = format(subDays(new Date(), 29), "yyyy-MM-dd");
    axiosAuth
      .get<{
        data: {
          currency: string;
          totals: {
            netRevenueCents: number;
            activeSubscribers: number;
            clientSubscriptionCents?: number;
            specialistSubscriptionCents?: number;
          };
        };
      }>("/api/v1/stats/analytics/revenue", { params: { from, to } })
      .then((res) => {
        if (cancelled) return;
        setRev({
          netCents: res.data.data.totals.netRevenueCents ?? 0,
          currency: (res.data.data.currency ?? "eur").toUpperCase(),
          activeSubscribers: res.data.data.totals.activeSubscribers ?? 0,
          clientCents: res.data.data.totals.clientSubscriptionCents ?? 0,
          specialistCents: res.data.data.totals.specialistSubscriptionCents ?? 0,
        });
      })
      .catch(() => {
        if (!cancelled) setRev(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const moneyFrom = (cents: number, currency?: string) => {
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: currency ?? "EUR",
        maximumFractionDigits: 0,
      }).format(cents / 100);
    } catch {
      return `€${(cents / 100).toFixed(0)}`;
    }
  };
  const money = moneyFrom(rev?.netCents ?? 0, rev?.currency);

  return (
    <AdminCard className="flex h-full flex-col gap-3.5 !p-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-admin-text">
          {t("home.pulse.title")}
        </h3>
        <p className="text-[11px] leading-snug text-admin-text-dim">{t("home.pulse.subtitle")}</p>
      </div>

      <div className="rounded-lg border border-admin-border/60 bg-admin-elevated/40 p-3.5">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-admin-text-muted">
          <Wallet className="h-3.5 w-3.5 shrink-0" />
          {t("home.pulse.revenue30d")}
        </div>
        <p className="mt-1.5 text-2xl font-bold tabular-nums text-admin-text">
          {rev ? money : "—"}
        </p>
        <p className="mt-0.5 text-[11px] text-admin-text-dim">
          {t("home.pulse.subscribers", {
            n: (rev?.activeSubscribers ?? 0).toLocaleString(),
          })}
        </p>
        {rev ? (
          <p className="mt-1 text-[11px] text-admin-text-dim">
            {t("analytics.kpi.clientSubscriptions")}: {moneyFrom(rev.clientCents, rev.currency)}
            {" · "}
            {t("analytics.kpi.specialistSubscriptions")}: {moneyFrom(rev.specialistCents, rev.currency)}
          </p>
        ) : null}
      </div>

      <div className="mt-auto space-y-2">
        <Link
          to="/analytics"
          className="flex items-center justify-between gap-2 rounded-lg border border-admin-border/50 px-3 py-2.5 text-[11px] font-semibold text-admin-text transition hover:border-admin-primary/40"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <LineChart className="h-3.5 w-3.5 shrink-0 text-admin-primary" />
            <span className="truncate">{t("home.links.analytics")}</span>
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-admin-text-muted" />
        </Link>
        <Link
          to="/ai/overview"
          className="flex items-center justify-between gap-2 rounded-lg border border-admin-border/50 px-3 py-2.5 text-[11px] font-semibold text-admin-text transition hover:border-admin-primary/40"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Cpu className="h-3.5 w-3.5 shrink-0 text-admin-primary" />
            <span className="truncate">{t("home.links.ai")}</span>
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-admin-text-muted" />
        </Link>
      </div>
    </AdminCard>
  );
}
