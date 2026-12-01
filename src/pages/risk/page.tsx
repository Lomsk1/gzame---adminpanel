import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  AlertTriangle,
  Flag,
  LifeBuoy,
  Loader2,
  MessageSquareWarning,
  Network,
  RefreshCw,
  Shield,
  ShieldAlert,
} from "lucide-react";
import { AdminButton, AdminCard, AdminPageHeader, AdminPageShell } from "../../components/admin";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import { moderationOpenTotal } from "../../features/risk/moderation-open";
import type { ReportsOverview } from "../../features/reports/reports.loaders";

type AttentionSeverity = "high" | "medium" | "low";

type AttentionItem = {
  id: string;
  type: string;
  severity: AttentionSeverity;
  count: number;
  href: string;
};

type IpSummary = {
  sharedIpGroups: number;
  highVolumeGroups: number;
};

const severityTone: Record<AttentionSeverity, string> = {
  high: "text-admin-error bg-admin-error/10 border-admin-error/30",
  medium: "text-admin-warning bg-admin-warning/10 border-admin-warning/30",
  low: "text-admin-primary bg-admin-primary/10 border-admin-primary/30",
};

export default function RiskPage() {
  const { t } = useAdminT();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [moderationOpen, setModerationOpen] = useState<number | null>(null);
  const [disputesOpen, setDisputesOpen] = useState<number | null>(null);
  const [supportOpen, setSupportOpen] = useState<number | null>(null);
  const [ipSummary, setIpSummary] = useState<IpSummary | null>(null);
  const [countryChangesOpen, setCountryChangesOpen] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mod, reports, ip, support, countryChanges] = await Promise.allSettled([
        axiosAuth.get<{
          data?: {
            open?: number | Record<string, number>;
            status?: { open?: number };
            openCount?: number;
            pending?: number;
          };
        }>("/api/v1/moderation/admin/reports/overview"),
        axiosAuth.get<{ data: ReportsOverview }>("/api/v1/stats/reports/overview"),
        axiosAuth.get<{
          summary?: { sharedIpGroups: number; highVolumeGroups: number };
          total?: number;
        }>("/api/v1/auth/users/signup-ip-clusters", { params: { minCount: 2, limit: 1 } }),
        axiosAuth.get<{ data?: { open?: number; totalOpen?: number }; total?: number }>(
          "/api/v1/support/admin/tickets",
          { params: { status: "open", limit: 1 } },
        ),
        axiosAuth.get<{ total?: number }>("/api/v1/auth/country-change-requests", {
          params: { status: "pending", limit: 1 },
        }),
      ]);

      if (mod.status === "fulfilled") {
        setModerationOpen(moderationOpenTotal(mod.value.data?.data));
      } else {
        setModerationOpen(null);
      }

      if (reports.status === "fulfilled") {
        setDisputesOpen(reports.value.data.data?.open ?? null);
      } else {
        setDisputesOpen(null);
      }

      if (ip.status === "fulfilled") {
        const s = ip.value.data?.summary;
        setIpSummary({
          sharedIpGroups: s?.sharedIpGroups ?? ip.value.data?.total ?? 0,
          highVolumeGroups: s?.highVolumeGroups ?? 0,
        });
      } else {
        setIpSummary(null);
      }

      if (support.status === "fulfilled") {
        const d = support.value.data;
        setSupportOpen(d?.data?.open ?? d?.data?.totalOpen ?? d?.total ?? null);
      } else {
        setSupportOpen(null);
      }

      if (countryChanges.status === "fulfilled") {
        setCountryChangesOpen(countryChanges.value.data?.total ?? 0);
      } else {
        setCountryChangesOpen(null);
      }
    } catch (err) {
      setError(adminErrorMessage(err, t("ops.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const cards = [
    {
      label: t("risk.moderationOpen"),
      value: moderationOpen,
      icon: ShieldAlert,
      href: "/moderation",
      tone: "text-admin-warning",
    },
    {
      label: t("risk.disputesOpen"),
      value: disputesOpen,
      icon: MessageSquareWarning,
      href: "/reports?queue=open",
      tone: "text-admin-error",
    },
    {
      label: t("risk.ipClusters"),
      value: ipSummary ? ipSummary.sharedIpGroups : null,
      hint: ipSummary ? `${ipSummary.highVolumeGroups} high volume` : undefined,
      icon: Network,
      href: "/users/ip-intel",
      tone: "text-admin-primary",
    },
    {
      label: t("risk.supportOpen"),
      value: supportOpen,
      icon: LifeBuoy,
      href: "/support",
      tone: "text-admin-primary",
    },
    {
      label: t("risk.countryChanges"),
      value: countryChangesOpen,
      icon: Flag,
      href: "/users/country-changes",
      tone: "text-admin-warning",
    },
  ];

  const attention = useMemo(() => {
    const items: AttentionItem[] = [];
    if (typeof moderationOpen === "number" && moderationOpen > 0) {
      items.push({
        id: "moderation",
        type: t("risk.moderationOpen"),
        severity: moderationOpen >= 15 ? "high" : moderationOpen >= 5 ? "medium" : "low",
        count: moderationOpen,
        href: "/moderation",
      });
    }
    if (typeof disputesOpen === "number" && disputesOpen > 0) {
      items.push({
        id: "disputes",
        type: t("risk.disputesOpen"),
        severity: disputesOpen >= 5 ? "high" : "medium",
        count: disputesOpen,
        href: "/reports?queue=open",
      });
    }
    if (ipSummary && ipSummary.highVolumeGroups > 0) {
      items.push({
        id: "ip",
        type: t("risk.ipClusters"),
        severity: ipSummary.highVolumeGroups >= 3 ? "high" : "medium",
        count: ipSummary.highVolumeGroups,
        href: "/users/ip-intel",
      });
    }
    if (typeof supportOpen === "number" && supportOpen > 0) {
      items.push({
        id: "support",
        type: t("risk.supportOpen"),
        severity: supportOpen >= 20 ? "high" : "low",
        count: supportOpen,
        href: "/support",
      });
    }
    if (typeof countryChangesOpen === "number" && countryChangesOpen > 0) {
      items.push({
        id: "country-changes",
        type: t("risk.countryChanges"),
        severity: countryChangesOpen >= 5 ? "medium" : "low",
        count: countryChangesOpen,
        href: "/users/country-changes",
      });
    }
    return items.sort((a, b) => {
      const rank: Record<AttentionSeverity, number> = { high: 0, medium: 1, low: 2 };
      return rank[a.severity] - rank[b.severity];
    });
  }, [moderationOpen, disputesOpen, ipSummary, supportOpen, countryChangesOpen, t]);

  const fmt = (n: number | null) => {
    if (n == null || Number.isNaN(n)) return "—";
    return n.toLocaleString();
  };

  return (
    <AdminPageShell maxWidthClass="max-w-6xl" className="space-y-5">
      <AdminPageHeader
        title={t("pages.risk.title")}
        description={t("pages.risk.subtitle")}
        icon={<Shield className="h-5 w-5" />}
        actions={
          <AdminButton size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("audit.refresh")}
          </AdminButton>
        }
      />

      {error ? (
        <AdminCard className="border-admin-error/40 text-sm text-admin-error">{error}</AdminCard>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} to={c.href} className="group block">
              <AdminCard className="min-h-[6.5rem] !p-3.5 transition-colors hover:border-admin-primary/40">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[10px] font-semibold uppercase leading-snug tracking-wide text-admin-text-muted">
                      {c.label}
                    </p>
                    <p className="text-3xl font-black text-admin-text">
                      {loading ? <Loader2 className="h-6 w-6 animate-spin" /> : fmt(c.value)}
                    </p>
                    {"hint" in c && c.hint ? (
                      <p className="text-[11px] leading-snug text-admin-text-dim">{c.hint}</p>
                    ) : null}
                  </div>
                  <Icon className={`h-5 w-5 shrink-0 ${c.tone} opacity-80 group-hover:opacity-100`} />
                </div>
              </AdminCard>
            </Link>
          );
        })}
      </div>

      <AdminCard className="space-y-3 !p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-admin-text">
          <AlertTriangle className="h-4 w-4 shrink-0 text-admin-warning" />
          {t("risk.needsAttention")}
        </p>
        {loading && !attention.length ? (
          <div className="flex justify-center py-8 text-admin-text-dim">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : !attention.length ? (
          <p className="rounded-xl border border-dashed border-admin-border/70 px-4 py-8 text-center text-sm text-admin-text-dim">
            {t("risk.empty")}
          </p>
        ) : (
          <ul className="divide-y divide-admin-border/50 rounded-xl border border-admin-border/60 overflow-hidden">
            {attention.map((item) => (
              <li key={item.id}>
                <Link
                  to={item.href}
                  className="flex flex-wrap items-center justify-between gap-3 bg-admin-bg/30 px-4 py-3 transition hover:bg-admin-elevated/50"
                >
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${severityTone[item.severity]}`}
                  >
                    {item.severity}
                  </span>
                  <span className="flex-1 text-sm font-medium text-admin-text">{item.type}</span>
                  <span className="font-mono text-sm font-semibold text-admin-text">{fmt(item.count)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
