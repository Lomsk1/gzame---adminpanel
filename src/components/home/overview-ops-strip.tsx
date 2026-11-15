import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  Activity,
  AlertTriangle,
  Inbox,
  LifeBuoy,
  ShieldAlert,
} from "lucide-react";
import axiosAuth from "../../helper/axios";
import { useAdminT } from "../../store/locale/locale";

type OpsPulse = {
  openReports: number | null;
  openSupport: number | null;
  failedJobs: number | null;
};

const chipClass =
  "inline-flex items-center gap-1.5 rounded-lg border border-admin-border bg-admin-elevated/60 px-2.5 py-1.5 text-[11px] font-semibold text-admin-text transition hover:border-admin-primary/40";

/** Lightweight command links + live queue counts for Overview. */
export function OverviewOpsStrip() {
  const { t } = useAdminT();
  const [pulse, setPulse] = useState<OpsPulse>({
    openReports: null,
    openSupport: null,
    failedJobs: null,
  });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const next: OpsPulse = {
        openReports: null,
        openSupport: null,
        failedJobs: null,
      };
      try {
        const mod = await axiosAuth.get<{
          data?: {
            open?: number | Record<string, number>;
            status?: { open?: number };
            openCount?: number;
            pending?: number;
          };
        }>("/api/v1/moderation/admin/reports/overview");
        const d = mod.data?.data;
        // API returns { open: { room, user, ... }, status: { open, actioned, dismissed } }
        if (typeof d?.status?.open === "number") {
          next.openReports = d.status.open;
        } else if (typeof d?.open === "number") {
          next.openReports = d.open;
        } else if (d?.open && typeof d.open === "object") {
          next.openReports = Object.values(d.open).reduce(
            (sum, n) => sum + (Number(n) || 0),
            0,
          );
        } else {
          next.openReports = d?.openCount ?? d?.pending ?? null;
        }
      } catch {
        /* optional */
      }
      try {
        const jobs = await axiosAuth.get<{
          data?: Array<{ lastStatus?: string; failing?: boolean }>;
        }>("/api/v1/stats/jobs");
        const list = Array.isArray(jobs.data?.data) ? jobs.data.data : [];
        next.failedJobs = list.filter(
          (j) => j.failing || j.lastStatus === "failed" || j.lastStatus === "error",
        ).length;
      } catch {
        /* optional */
      }
      try {
        const support = await axiosAuth.get<{
          data?: { open?: number; totalOpen?: number };
          total?: number;
        }>("/api/v1/support/admin/tickets", {
          params: { status: "open", limit: 1 },
        });
        next.openSupport =
          support.data?.data?.open ??
          support.data?.data?.totalOpen ??
          support.data?.total ??
          null;
      } catch {
        /* optional — endpoint shape may vary */
      }
      if (!cancelled) setPulse(next);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const fmt = (n: number | null) => {
    if (n == null || typeof n !== "number" || Number.isNaN(n)) return "—";
    return n.toLocaleString();
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link to="/moderation" className={chipClass}>
        <ShieldAlert className="h-3.5 w-3.5 text-admin-warning" />
        {t("home.ops.moderation")}
        <span className="rounded bg-admin-warning/15 px-1.5 py-0.5 font-mono text-[10px] text-admin-warning">
          {fmt(pulse.openReports)}
        </span>
      </Link>
      <Link to="/support" className={chipClass}>
        <LifeBuoy className="h-3.5 w-3.5 text-admin-primary" />
        {t("home.ops.support")}
        <span className="rounded bg-admin-primary/15 px-1.5 py-0.5 font-mono text-[10px] text-admin-primary">
          {fmt(pulse.openSupport)}
        </span>
      </Link>
      <Link to="/ops-inbox" className={chipClass}>
        <Inbox className="h-3.5 w-3.5" />
        {t("home.ops.inbox")}
      </Link>
      <Link to="/jobs" className={chipClass}>
        <AlertTriangle className="h-3.5 w-3.5 text-admin-error" />
        {t("home.ops.jobs")}
        <span className="rounded bg-admin-error/15 px-1.5 py-0.5 font-mono text-[10px] text-admin-error">
          {fmt(pulse.failedJobs)}
        </span>
      </Link>
      <Link to="/system-checks" className={chipClass}>
        <Activity className="h-3.5 w-3.5" />
        {t("home.ops.system")}
      </Link>
    </div>
  );
}
