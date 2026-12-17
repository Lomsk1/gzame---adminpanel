import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  AlertOctagon,
  Banknote,
  CheckCircle2,
  GitCompareArrows,
  Inbox,
  Loader2,
  RefreshCw,
  Users,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import { AdminBadge, AdminButton, AdminCard, AdminPageHeader, AdminPageShell, MarketplacePauseBanner } from "../../components/admin";
import { ReasonDialog, type ReasonDialogValues } from "../../components/ui/reason-dialog";
import { formatPrice } from "../../components/specialists/constants";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import { useProductFlags } from "../../store/product/productFlags";
import { Link } from "react-router";

type Ref = { _id?: string; name?: string; nickname?: string; kyc_status?: string } | null | undefined;

type BookingPayoutRow = {
  _id: string;
  payout_status: string;
  payout_amount_cents?: number;
  payout_failure_reason?: string;
  payout_attempts?: number;
  payout_failed_at?: string;
  stripe_payout_id?: string;
  service_snapshot?: { title?: string; currency?: string };
  specialist_id?: Ref;
  updated_at: string;
};

type MilestonePayoutRow = {
  _id: string;
  order_id: string;
  title: string;
  currency?: string;
  specialist?: Ref;
  milestone: {
    idx: number;
    title: string;
    payout_status?: string;
    payout_amount_cents?: number;
    payout_failure_reason?: string;
    payout_attempts?: number;
    payout_failed_at?: string;
    payout_clearance_at?: string;
  };
};

type AccrualRow = {
  _id: string;
  amount_cents: number;
  currency?: string;
  kind?: string;
  transfer_attempts?: number;
  last_transfer_error?: string;
  transferable_after?: string;
  ambassador_id?: Ref & { stripe_connect_account_id?: string };
  updated_at: string;
};

type WebhookRow = {
  _id: string;
  stripe_event_id: string;
  type: string;
  received_at: string;
  attempts?: number;
  last_error?: string;
  failed_at?: string;
  replayed_at?: string;
  payload?: { data?: { object?: { id?: string; object?: string } } };
};

type ReconcileRow = {
  _id: string;
  booking_id: string;
  kind: "ledger_escrow" | "stripe_amount" | "missing_pi";
  expected_cents: number;
  actual_cents: number;
  payment_intent_id?: string;
  status: "open" | "acknowledged" | "resolved";
  seen_count?: number;
  last_seen_at: string;
  note?: string;
  acknowledged_by?: Ref;
};

type SpecialistOpsRow = {
  _id: string;
  name?: string;
  email?: string;
  inviteDeliveryStatus?: string;
  mustChangePassword?: boolean;
  specialistSubscriptionStatus?: string;
  trialEndsAt?: string | null;
  reason?: string;
};

type StuckSessionRow = {
  _id: string;
  status?: string;
  scheduled_at?: string;
  service_snapshot?: { title?: string };
  specialist_id?: Ref;
  user_id?: Ref & { email?: string };
};

type InboxData = {
  generatedAt: string;
  marketplace_payments_enabled?: boolean;
  thresholds: { stuckSentDays: number; webhookStallMinutes: number };
  counts: {
    bookingPayouts: number;
    milestonePayouts: number;
    accruals: number;
    webhooks: number;
    reconcileOpen: number;
    reconcileAcknowledged: number;
    invites?: number;
    passwordGate?: number;
    saasExpiry?: number;
    stuckScheduled?: number;
  };
  lastReconcileSeenAt: string | null;
  bookingPayouts: BookingPayoutRow[];
  milestonePayouts: MilestonePayoutRow[];
  accruals: AccrualRow[];
  webhooks: WebhookRow[];
  reconcile: ReconcileRow[];
  invites?: SpecialistOpsRow[];
  passwordGate?: SpecialistOpsRow[];
  saasExpiry?: SpecialistOpsRow[];
  stuckScheduled?: StuckSessionRow[];
};

type Section = "invites" | "passwordGate" | "saasExpiry" | "stuckScheduled" | "webhooks" | "payouts" | "accruals" | "reconcile";

type PendingAction = {
  url: string;
  action: string;
  title: string;
  message?: string;
  confirmLabel: string;
  variant: "primary" | "danger";
  requireReference?: boolean;
  noteField?: boolean;
};

const ago = (d?: string | null) => (d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : "—");
const eur = (cents?: number, currency = "EUR") => formatPrice(cents ?? 0, currency.toUpperCase());

export default function OpsInboxPage() {
  const { t } = useAdminT();
  const marketplaceOn = useProductFlags((s) => s.marketplacePaymentsEnabled);
  const [data, setData] = useState<InboxData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<Section | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [reconcileRunning, setReconcileRunning] = useState(false);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    setError(null);
    try {
      const res = await axiosAuth.get<{ data: InboxData }>("/api/v1/stats/ops/inbox");
      setData(res.data.data);
    } catch (err) {
      const msg = adminErrorMessage(err, t("ops.loadFailed"));
      setError(msg);
      toast.error(t("ops.refreshFailed"), { description: msg });
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = data?.counts;
  const sectionCounts: Record<Section, number> = useMemo(
    () => ({
      invites: counts?.invites ?? 0,
      passwordGate: counts?.passwordGate ?? 0,
      saasExpiry: counts?.saasExpiry ?? 0,
      stuckScheduled: counts?.stuckScheduled ?? 0,
      webhooks: counts?.webhooks ?? 0,
      payouts: marketplaceOn ? (counts?.bookingPayouts ?? 0) + (counts?.milestonePayouts ?? 0) : 0,
      accruals: marketplaceOn ? counts?.accruals ?? 0 : 0,
      reconcile: marketplaceOn ? counts?.reconcileOpen ?? 0 : 0,
    }),
    [counts, marketplaceOn],
  );
  const firstBusy = (Object.keys(sectionCounts) as Section[]).find((s) => sectionCounts[s] > 0) ?? "invites";
  const active = section ?? firstBusy;
  const totalOpen = Object.values(sectionCounts).reduce((a, b) => a + b, 0);
  const allClear = Boolean(data) && totalOpen === 0;
  const actionsDisabled = loading || busy || reconcileRunning;

  const confirm = async (values: ReasonDialogValues) => {
    if (!pending || actionsDisabled) return;
    setBusy(true);
    try {
      const body: Record<string, unknown> = { action: pending.action };
      if (pending.noteField) body.note = values.reason;
      else body.reason = values.reason;
      if (pending.requireReference) body.reference = values.reference;
      const res = await axiosAuth.post<{ message?: string }>(pending.url, body);
      toast.success(res.data?.message ?? t("ops.toast.done"));
      setPending(null);
      await load();
    } catch (err) {
      toast.error(t("ops.toast.failed"), { description: adminErrorMessage(err, t("ops.loadFailed")) });
    } finally {
      setBusy(false);
    }
  };

  const runReconcile = async () => {
    setReconcileRunning(true);
    try {
      const res = await axiosAuth.post<{ data: { mismatches: number; created: number; resolved: number; scanned: number } }>(
        "/api/v1/stats/ops/reconcile/run",
        {},
      );
      const s = res.data.data;
      toast.success(t("ops.reconcile.ran", { scanned: s.scanned, mismatches: s.mismatches, created: s.created, resolved: s.resolved }));
      await load();
    } catch (err) {
      toast.error(t("ops.toast.failed"), { description: adminErrorMessage(err, t("ops.loadFailed")) });
    } finally {
      setReconcileRunning(false);
    }
  };

  const ask = (next: PendingAction) => {
    if (actionsDisabled) return;
    setPending(next);
  };

  const payoutActions = (url: string, status?: string) => (
    <div className="flex flex-wrap justify-end gap-1.5">
      {status === "failed" ? (
        <>
          <AdminButton
            size="sm"
            disabled={actionsDisabled}
            onClick={() =>
              ask({ url, action: "retry_now", title: t("ops.payout.retryNowTitle"), message: t("ops.payout.retryNowDesc"), confirmLabel: t("ops.payout.retryNow"), variant: "primary" })
            }
          >
            {t("ops.payout.retryNow")}
          </AdminButton>
          <AdminButton
            size="sm"
            variant="secondary"
            disabled={actionsDisabled}
            onClick={() =>
              ask({ url, action: "retry", title: t("ops.payout.requeueTitle"), message: t("ops.payout.requeueDesc"), confirmLabel: t("ops.payout.requeue"), variant: "primary" })
            }
          >
            {t("ops.payout.requeue")}
          </AdminButton>
        </>
      ) : null}
      <AdminButton
        size="sm"
        variant="secondary"
        disabled={actionsDisabled}
        onClick={() =>
          ask({
            url,
            action: "mark_paid",
            title: t("ops.payout.markPaidTitle"),
            message: status === "failed" ? t("ops.payout.markPaidFailedDesc") : t("ops.payout.markPaidSentDesc"),
            confirmLabel: t("ops.payout.markPaid"),
            variant: "primary",
            requireReference: true,
          })
        }
      >
        {t("ops.payout.markPaid")}
      </AdminButton>
    </div>
  );

  return (
    <AdminPageShell className="space-y-6">
      <AdminPageHeader
        title={t("ops.title")}
        description={
          data?.generatedAt
            ? `${t("ops.subtitle")} · ${t("ops.asOf", { when: ago(data.generatedAt) })}`
            : t("ops.subtitle")
        }
        icon={<Inbox className="h-5 w-5" />}
        actions={
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-admin-border bg-admin-card px-3 py-2 text-xs font-semibold text-admin-text-dim transition-colors hover:text-admin-text disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("audit.refresh")}
          </button>
        }
      />

      {error ? (
        <div className="rounded-xl border border-admin-error/40 bg-admin-error/10 px-4 py-3 text-sm text-admin-error">{error}</div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SectionTile
          active={active === "invites"}
          onClick={() => setSection("invites")}
          icon={<Users className="h-4 w-4" />}
          label={t("ops.section.invites")}
          count={sectionCounts.invites}
          hint={t("ops.section.invitesHint")}
        />
        <SectionTile
          active={active === "passwordGate"}
          onClick={() => setSection("passwordGate")}
          icon={<AlertOctagon className="h-4 w-4" />}
          label={t("ops.section.passwordGate")}
          count={sectionCounts.passwordGate}
          hint={t("ops.section.passwordGateHint")}
        />
        <SectionTile
          active={active === "saasExpiry"}
          onClick={() => setSection("saasExpiry")}
          icon={<Users className="h-4 w-4" />}
          label={t("ops.section.saasExpiry")}
          count={sectionCounts.saasExpiry}
          hint={t("ops.section.saasExpiryHint")}
        />
        <SectionTile
          active={active === "stuckScheduled"}
          onClick={() => setSection("stuckScheduled")}
          icon={<Inbox className="h-4 w-4" />}
          label={t("ops.section.stuckScheduled")}
          count={sectionCounts.stuckScheduled}
          hint={t("ops.section.stuckScheduledHint")}
        />
        <SectionTile
          active={active === "webhooks"}
          onClick={() => setSection("webhooks")}
          icon={<Webhook className="h-4 w-4" />}
          label={t("ops.section.webhooks")}
          count={sectionCounts.webhooks}
          hint={t("ops.section.webhooksHint", { minutes: data?.thresholds.webhookStallMinutes ?? 15 })}
        />
        {marketplaceOn ? (
          <>
            <SectionTile
              active={active === "payouts"}
              onClick={() => setSection("payouts")}
              icon={<Banknote className="h-4 w-4" />}
              label={t("ops.section.payouts")}
              count={sectionCounts.payouts}
              hint={t("ops.section.payoutsHint", { days: data?.thresholds.stuckSentDays ?? 7 })}
            />
            <SectionTile
              active={active === "accruals"}
              onClick={() => setSection("accruals")}
              icon={<Users className="h-4 w-4" />}
              label={t("ops.section.accruals")}
              count={sectionCounts.accruals}
              hint={t("ops.section.accrualsHint")}
            />
            <SectionTile
              active={active === "reconcile"}
              onClick={() => setSection("reconcile")}
              icon={<GitCompareArrows className="h-4 w-4" />}
              label={t("ops.section.reconcile")}
              count={sectionCounts.reconcile}
              hint={t("ops.section.reconcileHint", { ack: counts?.reconcileAcknowledged ?? 0 })}
            />
          </>
        ) : null}
      </div>
      {!marketplaceOn ? (
        <details className="rounded-xl border border-admin-border/60 bg-admin-panel/30 p-3">
          <summary className="cursor-pointer text-xs font-semibold text-admin-text-dim">{t("ops.legacyParked")}</summary>
          <div className="mt-3 space-y-3">
            <MarketplacePauseBanner parked />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="rounded-lg border border-admin-border px-3 py-1.5 text-xs" onClick={() => setSection("payouts")}>
                {t("ops.section.payouts")} ({(counts?.bookingPayouts ?? 0) + (counts?.milestonePayouts ?? 0)})
              </button>
              <button type="button" className="rounded-lg border border-admin-border px-3 py-1.5 text-xs" onClick={() => setSection("accruals")}>
                {t("ops.section.accruals")} ({counts?.accruals ?? 0})
              </button>
              <button type="button" className="rounded-lg border border-admin-border px-3 py-1.5 text-xs" onClick={() => setSection("reconcile")}>
                {t("ops.section.reconcile")} ({counts?.reconcileOpen ?? 0})
              </button>
            </div>
          </div>
        </details>
      ) : null}

      {loading && !data ? (
        <div className="flex items-center justify-center py-16 text-admin-text-dim">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : null}

      {allClear ? (
        <AdminCard className="flex flex-col items-center gap-2 py-12 text-center">
          <CheckCircle2 className="h-8 w-8 text-admin-success" />
          <p className="text-sm font-semibold text-admin-text">{t("ops.allClear")}</p>
          <p className="text-xs text-admin-text-dim">{t("ops.allClearHint")}</p>
        </AdminCard>
      ) : null}

      {data && active === "invites" ? (
        <OpsSpecialistQueue title={t("ops.section.invites")} rows={data.invites ?? []} empty={t("ops.sectionEmpty")} />
      ) : null}
      {data && active === "passwordGate" ? (
        <OpsSpecialistQueue title={t("ops.section.passwordGate")} rows={data.passwordGate ?? []} empty={t("ops.sectionEmpty")} />
      ) : null}
      {data && active === "saasExpiry" ? (
        <OpsSpecialistQueue title={t("ops.section.saasExpiry")} rows={data.saasExpiry ?? []} empty={t("ops.sectionEmpty")} />
      ) : null}
      {data && active === "stuckScheduled" ? (
        <AdminCard className="space-y-3">
          <SectionHeading title={t("ops.section.stuckScheduled")} />
          {(data.stuckScheduled ?? []).length === 0 ? (
            <p className="py-8 text-center text-sm text-admin-text-dim">{t("ops.sectionEmpty")}</p>
          ) : (
            <ul className="divide-y divide-admin-border/40 overflow-hidden rounded-xl border border-admin-border/60">
              {(data.stuckScheduled ?? []).map((row) => (
                <li key={row._id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-admin-text">{row.service_snapshot?.title ?? row._id}</p>
                    <p className="text-xs text-admin-text-dim">
                      {row.specialist_id?.name ?? "—"} · {row.user_id?.nickname ?? row.user_id?.email ?? "—"} · {row.scheduled_at ? new Date(row.scheduled_at).toLocaleString() : "—"}
                    </p>
                  </div>
                  <Link
                    to={`/payments?tab=bookings&status=scheduled${row.specialist_id?._id ? `&specialistId=${row.specialist_id._id}` : ""}`}
                    className="text-xs font-semibold text-admin-primary hover:underline"
                  >
                    {t("specialists.detail.openBookings")}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </AdminCard>
      ) : null}

      {data && active === "payouts" && (data.bookingPayouts.length + data.milestonePayouts.length) === 0 ? (
        <AdminCard className="py-10 text-center text-sm text-admin-text-dim">{t("ops.sectionEmpty")}</AdminCard>
      ) : null}

      {data && active === "payouts" && (data.bookingPayouts.length + data.milestonePayouts.length) > 0 ? (
        <AdminCard className="space-y-3" padding="md">
          <SectionHeading title={t("ops.section.payouts")} />
          <ul className="divide-y divide-admin-border/40 overflow-hidden rounded-xl border border-admin-border/60">
            {data.bookingPayouts.map((row) => (
              <IssueRow
                key={row._id}
                tone={row.payout_status === "failed" ? "error" : "warning"}
                badge={row.payout_status === "failed" ? t("ops.badge.failed") : t("ops.badge.stuck")}
                title={row.service_snapshot?.title ?? t("ops.payout.booking")}
                meta={[
                  row.specialist_id?.name ?? "—",
                  eur(row.payout_amount_cents, row.service_snapshot?.currency),
                  t("ops.attempts", { count: row.payout_attempts ?? 0 }),
                  ago(row.payout_failed_at ?? row.updated_at),
                ]}
                detail={row.payout_failure_reason ?? (row.stripe_payout_id ? `${t("ops.payout.sentAs")} ${row.stripe_payout_id}` : undefined)}
                idLabel={row._id}
                actions={payoutActions(`/api/v1/stats/ops/bookings/${row._id}/payout`, row.payout_status)}
              />
            ))}
            {data.milestonePayouts.map((row) => (
              <IssueRow
                key={`${row.order_id}-${row.milestone.idx}`}
                tone={row.milestone.payout_status === "failed" ? "error" : "warning"}
                badge={row.milestone.payout_status === "failed" ? t("ops.badge.failed") : t("ops.badge.stuck")}
                title={`${row.title} · ${t("ops.payout.milestone", { n: row.milestone.idx + 1 })}`}
                meta={[
                  row.specialist?.name ?? "—",
                  eur(row.milestone.payout_amount_cents, row.currency),
                  t("ops.attempts", { count: row.milestone.payout_attempts ?? 0 }),
                  ago(row.milestone.payout_failed_at ?? row.milestone.payout_clearance_at),
                ]}
                detail={row.milestone.payout_failure_reason}
                idLabel={row.order_id}
                actions={payoutActions(
                  `/api/v1/stats/ops/course-orders/${row.order_id}/milestones/${row.milestone.idx}/payout`,
                  row.milestone.payout_status,
                )}
              />
            ))}
          </ul>
        </AdminCard>
      ) : null}

      {data && active === "accruals" && data.accruals.length === 0 ? (
        <AdminCard className="py-10 text-center text-sm text-admin-text-dim">{t("ops.sectionEmpty")}</AdminCard>
      ) : null}

      {data && active === "accruals" && data.accruals.length > 0 ? (
        <AdminCard className="space-y-3">
          <SectionHeading title={t("ops.section.accruals")} />
          <ul className="divide-y divide-admin-border/40 overflow-hidden rounded-xl border border-admin-border/60">
            {data.accruals.map((row) => {
              const url = `/api/v1/stats/ops/accruals/${row._id}`;
              return (
                <IssueRow
                  key={row._id}
                  tone="error"
                  badge={t("ops.badge.stalled")}
                  title={row.ambassador_id?.name ?? t("ops.accrual.ambassador")}
                  meta={[
                    eur(row.amount_cents, row.currency),
                    row.kind ?? "marketplace",
                    t("ops.attempts", { count: row.transfer_attempts ?? 0 }),
                    ago(row.updated_at),
                  ]}
                  detail={row.last_transfer_error}
                  idLabel={row._id}
                  actions={
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <AdminButton
                        size="sm"
                        onClick={() =>
                          ask({ url, action: "retry_now", title: t("ops.accrual.retryNowTitle"), message: t("ops.accrual.retryNowDesc"), confirmLabel: t("ops.payout.retryNow"), variant: "primary" })
                        }
                      >
                        {t("ops.payout.retryNow")}
                      </AdminButton>
                      <AdminButton
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          ask({ url, action: "retry", title: t("ops.accrual.resetTitle"), message: t("ops.accrual.resetDesc"), confirmLabel: t("ops.accrual.reset"), variant: "primary" })
                        }
                      >
                        {t("ops.accrual.reset")}
                      </AdminButton>
                      <AdminButton
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          ask({
                            url,
                            action: "mark_transferred",
                            title: t("ops.accrual.markTitle"),
                            message: t("ops.accrual.markDesc"),
                            confirmLabel: t("ops.accrual.mark"),
                            variant: "primary",
                            requireReference: true,
                          })
                        }
                      >
                        {t("ops.accrual.mark")}
                      </AdminButton>
                      <AdminButton
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          ask({ url, action: "reverse", title: t("ops.accrual.reverseTitle"), message: t("ops.accrual.reverseDesc"), confirmLabel: t("ops.accrual.reverse"), variant: "danger" })
                        }
                      >
                        {t("ops.accrual.reverse")}
                      </AdminButton>
                    </div>
                  }
                />
              );
            })}
          </ul>
        </AdminCard>
      ) : null}

      {data && !allClear && active === "webhooks" && sectionCounts.webhooks === 0 ? (
        <AdminCard className="py-10 text-center text-sm text-admin-text-dim">{t("ops.sectionEmpty")}</AdminCard>
      ) : null}

      {data && active === "webhooks" && sectionCounts.webhooks > 0 ? (
        <AdminCard className="space-y-3">
          <SectionHeading title={t("ops.section.webhooks")} />
          <ul className="divide-y divide-admin-border/40 overflow-hidden rounded-xl border border-admin-border/60">
            {data.webhooks.map((row) => (
              <IssueRow
                key={row._id}
                tone={row.failed_at ? "error" : "warning"}
                badge={row.failed_at ? t("ops.badge.failed") : t("ops.badge.stalled")}
                title={row.type}
                mono
                meta={[
                  row.payload?.data?.object?.id ?? "—",
                  t("ops.attempts", { count: row.attempts ?? 0 }),
                  `${t("ops.webhook.received")} ${ago(row.received_at)}`,
                  row.replayed_at ? `${t("ops.webhook.replayed")} ${ago(row.replayed_at)}` : "",
                ].filter(Boolean)}
                detail={row.last_error}
                idLabel={row.stripe_event_id}
                actions={
                  <AdminButton
                    size="sm"
                    onClick={() =>
                      ask({
                        url: `/api/v1/stats/ops/webhooks/${row._id}/replay`,
                        action: "replay",
                        title: t("ops.webhook.replayTitle"),
                        message: t("ops.webhook.replayDesc", { type: row.type }),
                        confirmLabel: t("ops.webhook.replay"),
                        variant: "primary",
                      })
                    }
                  >
                    {t("ops.webhook.replay")}
                  </AdminButton>
                }
              />
            ))}
          </ul>
        </AdminCard>
      ) : null}

      {data && active === "reconcile" ? (
        <AdminCard className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <SectionHeading title={t("ops.section.reconcile")} />
              <p className="mt-1 text-xs text-admin-text-dim">
                {t("ops.reconcile.lastSeen", { when: ago(data.lastReconcileSeenAt) })}
              </p>
            </div>
            <AdminButton size="sm" variant="secondary" isLoading={reconcileRunning} onClick={() => void runReconcile()}>
              <GitCompareArrows className="h-3.5 w-3.5" />
              {t("ops.reconcile.runNow")}
            </AdminButton>
          </div>
          {data.reconcile.length === 0 ? (
            <div className="rounded-xl border border-dashed border-admin-border px-4 py-10 text-center text-sm text-admin-text-dim">
              {t("ops.reconcile.empty")}
            </div>
          ) : (
            <ul className="divide-y divide-admin-border/40 overflow-hidden rounded-xl border border-admin-border/60">
              {data.reconcile.map((row) => {
                const url = `/api/v1/stats/ops/reconcile/${row._id}`;
                return (
                  <IssueRow
                    key={row._id}
                    tone={row.status === "open" ? "error" : "default"}
                    badge={t(`ops.reconcile.status.${row.status}`)}
                    title={t(`ops.reconcile.kind.${row.kind}`)}
                    meta={[
                      `${t("ops.reconcile.expected")} ${eur(row.expected_cents)}`,
                      `${t("ops.reconcile.actual")} ${eur(row.actual_cents)}`,
                      t("ops.reconcile.seen", { count: row.seen_count ?? 1 }),
                      ago(row.last_seen_at),
                      row.payment_intent_id ? `PI ${row.payment_intent_id}` : "",
                      row.acknowledged_by
                        ? `ack ${(row.acknowledged_by as { name?: string; nickname?: string }).name || (row.acknowledged_by as { nickname?: string }).nickname || "—"}`
                        : "",
                    ].filter(Boolean)}
                    detail={row.note}
                    idLabel={row.booking_id}
                    actions={
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {row.status === "open" ? (
                          <AdminButton
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              ask({ url, action: "acknowledge", title: t("ops.reconcile.ackTitle"), message: t("ops.reconcile.ackDesc"), confirmLabel: t("ops.reconcile.ack"), variant: "primary", noteField: true })
                            }
                          >
                            {t("ops.reconcile.ack")}
                          </AdminButton>
                        ) : null}
                        <AdminButton
                          size="sm"
                          onClick={() =>
                            ask({ url, action: "resolve", title: t("ops.reconcile.resolveTitle"), message: t("ops.reconcile.resolveDesc"), confirmLabel: t("ops.reconcile.resolve"), variant: "primary", noteField: true })
                          }
                        >
                          {t("ops.reconcile.resolve")}
                        </AdminButton>
                      </div>
                    }
                  />
                );
              })}
            </ul>
          )}
        </AdminCard>
      ) : null}

      {pending ? (
        <ReasonDialog
          key={`${pending.url}:${pending.action}`}
          open
          title={pending.title}
          message={pending.message}
          confirmLabel={pending.confirmLabel}
          variant={pending.variant}
          requireReference={pending.requireReference}
          loading={busy}
          onConfirm={(v) => void confirm(v)}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </AdminPageShell>
  );
}

function OpsSpecialistQueue({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: SpecialistOpsRow[];
  empty: string;
}) {
  return (
    <AdminCard className="space-y-3">
      <SectionHeading title={title} />
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-admin-text-dim">{empty}</p>
      ) : (
        <ul className="divide-y divide-admin-border/40 overflow-hidden rounded-xl border border-admin-border/60">
          {rows.map((row) => (
            <li key={row._id} className="px-4 py-3 text-sm">
              <p className="font-semibold text-admin-text">{row.name ?? row._id}</p>
              <p className="text-xs text-admin-text-dim">
                {row.email ?? "—"}
                {row.inviteDeliveryStatus ? ` · ${row.inviteDeliveryStatus}` : ""}
                {row.mustChangePassword ? " · password" : ""}
                {row.specialistSubscriptionStatus ? ` · ${row.specialistSubscriptionStatus}` : ""}
                {row.reason ? ` · ${row.reason}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </AdminCard>
  );
}

function SectionTile({
  active,
  onClick,
  icon,
  label,
  count,
  hint,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  count: number;
  hint: string;
}) {
  const hot = count > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative cursor-pointer overflow-hidden rounded-xl border p-4 text-left transition-all ${
        active
          ? "border-admin-primary/60 bg-admin-primary/10 shadow-[var(--shadow-admin-sm)]"
          : "border-admin-border bg-admin-card hover:border-admin-primary/30"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${hot ? "bg-admin-error/15 text-admin-error" : "bg-admin-success/10 text-admin-success"}`}>
          {hot ? icon : <CheckCircle2 className="h-4 w-4" />}
        </span>
        <span className={`font-mono text-2xl font-bold ${hot ? "text-admin-text" : "text-admin-text-dim"}`}>{count}</span>
      </div>
      <p className="mt-3 text-sm font-semibold text-admin-text">{label}</p>
      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-admin-text-dim">{hint}</p>
      {hot ? <span className="absolute right-3 top-3 h-1.5 w-1.5 animate-pulse rounded-full bg-admin-error" /> : null}
    </button>
  );
}

function SectionHeading({ title }: { title: string }) {
  return (
    <h2 className="flex items-center gap-2 text-sm font-bold text-admin-text">
      <AlertOctagon className="h-4 w-4 text-admin-warning" />
      {title}
    </h2>
  );
}

function IssueRow({
  tone,
  badge,
  title,
  meta,
  detail,
  idLabel,
  actions,
  mono,
}: {
  tone: "error" | "warning" | "default";
  badge: string;
  title: string;
  meta: string[];
  detail?: string;
  idLabel: string;
  actions: ReactNode;
  mono?: boolean;
}) {
  return (
    <li className="grid gap-3 bg-admin-bg/20 px-4 py-3 md:grid-cols-[1fr_auto] md:items-center">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <AdminBadge tone={tone}>{badge}</AdminBadge>
          <span className={`truncate text-sm font-semibold text-admin-text ${mono ? "font-mono text-xs" : ""}`}>{title}</span>
        </div>
        <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-admin-text-dim">
          {meta.map((m, i) => (
            <span key={i}>{m}</span>
          ))}
          <span className="font-mono text-[10px] opacity-70">#{idLabel.slice(-8)}</span>
        </p>
        {detail ? (
          <p className="break-words rounded-md border border-admin-error/20 bg-admin-error/5 px-2 py-1 font-mono text-[11px] text-admin-error/90">
            {detail}
          </p>
        ) : null}
      </div>
      {actions}
    </li>
  );
}
