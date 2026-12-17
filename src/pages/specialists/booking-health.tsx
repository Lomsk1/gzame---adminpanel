import { useLoaderData, useRevalidator, Link } from "react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Globe,
  RefreshCw,
  Stethoscope,
  Wrench,
} from "lucide-react";
import axiosAuth from "../../helper/axios";
import {
  AdminCard,
  AdminPageHeader,
  AdminPageShell,
  AdminSection,
  AdminTable,
  AdminTableBody,
  AdminTableHead,
  AdminTh,
} from "../../components/admin";
import { MetricCard } from "../../components/ui/psychotypeBadge";
import { SpecialistAvailabilityEditor } from "../../components/specialists/specialist-availability-editor";
import { useAdminT } from "../../store/locale/locale";
import type { BookingHealthRow } from "../../types/specialist/booking-health";
import type { bookingHealthPageLoader } from "../../features/specialists/booking-health.loaders";
import { hasBlockingReadinessIssues } from "../../lib/readiness";
import { useProductFlags } from "../../store/product/productFlags";

const ISSUE_KEYS = [
  "inactive",
  "portal_off",
  "no_stripe",
  "no_priced_service",
  "no_timed_service",
  "no_weekly_hours",
  "bad_timezone",
  "no_open_slots",
  "slot_error",
  "payments_paused",
  "must_change_password",
  "trial_expired",
  "subscription_inactive",
] as const;

function issueLabel(
  t: (key: keyof import("../../i18n/translations").AdminMessages) => string,
  issue: string,
) {
  const key = `bookingHealth.issue.${issue}` as keyof import("../../i18n/translations").AdminMessages;
  if ((ISSUE_KEYS as readonly string[]).includes(issue)) return t(key);
  return issue;
}

export default function BookingHealthPage() {
  const { t } = useAdminT();
  const data = useLoaderData() as Awaited<ReturnType<typeof bookingHealthPageLoader>>;
  const revalidator = useRevalidator();
  const [filter, setFilter] = useState<"all" | "issues" | "portal">("issues");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<BookingHealthRow | null>(null);
  const marketplaceOn = useProductFlags((s) => s.marketplacePaymentsEnabled);

  const rows = useMemo(() => {
    let list = data.specialists;
    if (filter === "portal") list = list.filter((r) => r.portal_enabled);
    if (filter === "issues") {
      list = list.filter((r) => hasBlockingReadinessIssues(r.issues));
    }
    return list;
  }, [data.specialists, filter]);

  const fixTimezone = async (row: BookingHealthRow) => {
    setBusyId(row._id);
    const id = toast.loading(t("bookingHealth.fixingTz"));
    try {
      await axiosAuth.post(`/api/v1/specialists/${row._id}/normalize-timezone`);
      toast.success(
        t("bookingHealth.fixedTz", {
          name: row.name,
          tz: row.timezone_canonical,
        }),
        { id },
      );
      revalidator.revalidate();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data
              ?.message
          : t("common.actionFailed");
      toast.error(msg ?? t("common.actionFailed"), { id });
    } finally {
      setBusyId(null);
    }
  };

  const fixAllTimezones = async () => {
    const bad = data.specialists.filter((r) => r.timezone_needs_fix);
    if (bad.length === 0) {
      toast.message(t("bookingHealth.noBadTz"));
      return;
    }
    setBusyId("all");
    const id = toast.loading(t("bookingHealth.fixingAllTz", { count: bad.length }));
    try {
      for (const row of bad) {
        await axiosAuth.post(`/api/v1/specialists/${row._id}/normalize-timezone`);
      }
      toast.success(t("bookingHealth.fixedAllTz", { count: bad.length }), { id });
      revalidator.revalidate();
    } catch {
      toast.error(t("common.actionFailed"), { id });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminPageShell className="space-y-6">
      <AdminPageHeader
        title={t("pages.bookingHealth.title")}
        description={t("pages.bookingHealth.desc")}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <MetricCard label={t("bookingHealth.stats.total")} value={String(data.summary.total)} variant="primary" />
        <MetricCard label={t("bookingHealth.stats.portal")} value={String(data.summary.portal)} variant="accent" />
        <MetricCard label={t("bookingHealth.stats.unhealthy")} value={String(data.summary.unhealthy)} variant="warning" />
        <MetricCard label={t("bookingHealth.stats.badTimezone")} value={String(data.summary.badTimezone)} variant="warning" />
        <MetricCard label={t("bookingHealth.stats.noSlots")} value={String(data.summary.noSlots)} variant="warning" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["issues", "portal", "all"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold border transition-colors ${
              filter === key
                ? "border-admin-primary bg-admin-primary/15 text-admin-primary"
                : "border-admin-border text-admin-text-dim hover:text-admin-text"
            }`}
          >
            {t(`bookingHealth.filter.${key}`)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => revalidator.revalidate()}
          className="ml-auto inline-flex items-center gap-2 rounded-xl border border-admin-border px-3 py-2 text-sm text-admin-text-dim hover:text-admin-text"
        >
          <RefreshCw className="h-4 w-4" />
          {t("common.refresh")}
        </button>
        {data.summary.badTimezone > 0 ? (
          <button
            type="button"
            disabled={busyId === "all"}
            onClick={() => void fixAllTimezones()}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
          >
            <Wrench className="h-4 w-4" />
            {t("bookingHealth.fixAllTz")}
          </button>
        ) : null}
        <Link
          to="/specialists"
          className="inline-flex items-center gap-2 rounded-xl border border-admin-border px-3 py-2 text-sm text-admin-text-dim hover:text-admin-text"
        >
          <Stethoscope className="h-4 w-4" />
          {t("nav.specialists")}
        </Link>
      </div>

      <AdminSection title={t("bookingHealth.tableTitle")}>
        <AdminCard className="overflow-hidden p-0">
          <AdminTable>
            <AdminTableHead>
              <tr>
                <AdminTh>{t("bookingHealth.col.specialist")}</AdminTh>
                <AdminTh>{t("bookingHealth.col.timezone")}</AdminTh>
                <AdminTh>{t("bookingHealth.col.hours")}</AdminTh>
                <AdminTh>{t("bookingHealth.col.slots")}</AdminTh>
                {marketplaceOn ? <AdminTh>{t("bookingHealth.col.stripe")}</AdminTh> : <AdminTh>{t("bookingHealth.col.plan")}</AdminTh>}
                <AdminTh>{t("bookingHealth.col.issues")}</AdminTh>
                <AdminTh>{t("bookingHealth.col.actions")}</AdminTh>
              </tr>
            </AdminTableHead>
            <AdminTableBody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-admin-text-dim">
                    {t("bookingHealth.empty")}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const critical = row.issues.filter((i) => i !== "portal_off" && i !== "inactive" && i !== "payments_paused");
                  return (
                    <tr key={row._id} className="border-t border-admin-border/60">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-admin-text">{row.name}</div>
                        <div className="mt-1 flex flex-wrap gap-1 text-[11px]">
                          {row.portal_enabled ? (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                              {t("bookingHealth.badge.portal")}
                            </span>
                          ) : (
                            <span className="rounded bg-admin-border/40 px-1.5 py-0.5 text-admin-text-muted">
                              {t("bookingHealth.badge.directory")}
                            </span>
                          )}
                          {!row.isActive ? (
                            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300">
                              {t("bookingHealth.badge.inactive")}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="flex items-center gap-1.5 text-admin-text">
                          <Globe className="h-3.5 w-3.5 text-admin-text-muted" />
                          <span className="font-mono text-xs">{row.timezone}</span>
                        </div>
                        {row.timezone_needs_fix ? (
                          <p className="mt-1 text-[11px] text-amber-300">
                            → {row.timezone_canonical}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-sm text-admin-text-dim">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5" />
                          {row.enabled_days.length
                            ? `${row.enabled_days.join(", ")} · ${row.rest_minutes ?? row.slot_minutes ?? 15}m rest`
                            : "—"}
                        </div>
                        <div className="mt-0.5 text-[11px]">
                          Notice {row.min_notice_hours}h
                          {row.blocked_ranges_count
                            ? ` · ${row.blocked_ranges_count} blocks`
                            : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="flex items-center gap-1.5">
                          <CalendarCheck className="h-3.5 w-3.5 text-admin-text-muted" />
                          <span
                            className={
                              row.open_slots_next_14 > 0
                                ? "font-semibold text-emerald-300"
                                : "font-semibold text-amber-300"
                            }
                          >
                            {row.open_slots_next_14}
                          </span>
                          <span className="text-admin-text-muted text-xs">/ 14d</span>
                        </div>
                        {row.slot_error ? (
                          <p className="mt-1 text-[11px] text-rose-300">{row.slot_error}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {marketplaceOn ? (
                          row.stripe_connected ? (
                            <span className="inline-flex items-center gap-1 text-emerald-300">
                              <CreditCard className="h-3.5 w-3.5" /> OK
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <AlertTriangle className="h-3.5 w-3.5" /> Missing
                            </span>
                          )
                        ) : (
                          <span className="font-mono text-xs text-admin-text">
                            {row.specialistSubscriptionStatus ?? "none"}
                            {row.must_change_password ? ` · ${t("specialists.roster.passwordGate")}` : ""}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {critical.length === 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t("bookingHealth.ok")}
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {critical.map((issue) => (
                              <span
                                key={issue}
                                className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[11px] text-rose-300"
                              >
                                {issueLabel(t, issue)}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {row.timezone_needs_fix ? (
                            <button
                              type="button"
                              disabled={busyId === row._id}
                              onClick={() => void fixTimezone(row)}
                              className="rounded-lg border border-amber-500/40 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/10 disabled:opacity-50"
                            >
                              {t("bookingHealth.fixTz")}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setEditing(row)}
                            className="rounded-lg border border-admin-border px-2 py-1 text-[11px] font-semibold text-admin-text-dim hover:text-admin-text"
                          >
                            {t("bookingHealth.manage")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </AdminTableBody>
          </AdminTable>
        </AdminCard>
      </AdminSection>

      {editing ? (
        <SpecialistAvailabilityEditor
          specialistId={editing._id}
          specialistName={editing.name}
          initialWeekly={editing.weekly}
          initialTimezone={editing.timezone_canonical}
          initialRestMinutes={editing.rest_minutes ?? editing.slot_minutes ?? 15}
          initialMinNoticeHours={editing.min_notice_hours}
          initialBlockedRanges={editing.blocked_ranges}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            revalidator.revalidate();
          }}
        />
      ) : null}
    </AdminPageShell>
  );
}
