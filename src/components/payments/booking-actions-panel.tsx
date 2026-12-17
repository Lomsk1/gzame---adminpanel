import { useState } from "react";
import { toast } from "sonner";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import { ReasonDialog } from "../ui/reason-dialog";
import { formatPrice } from "../specialists/constants";
import { marketplacePaused } from "../../store/product/productFlags";

type BookingAction = "refund_full" | "refund_partial" | "cancel" | "force_release" | "unfreeze";

type Props = {
  bookingId: string;
  status: string;
  totalCents: number;
  orderCents: number;
  refundedCents?: number;
  currency?: string;
  frozen?: boolean;
  payoutStatus?: string;
  payoutFailureReason?: string;
  onChanged: () => void;
};

/** Admin money actions for a consultation booking outside the dispute flow. Every action is reasoned + audited server-side. */
export function BookingActionsPanel({
  bookingId,
  status,
  totalCents,
  orderCents,
  refundedCents = 0,
  currency = "EUR",
  frozen,
  payoutStatus,
  payoutFailureReason,
  onChanged,
}: Props) {
  const { t } = useAdminT();
  const [action, setAction] = useState<BookingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("");
  const [refundFee, setRefundFee] = useState(true);

  const paused = marketplacePaused();
  const refundable = !paused && (status === "paid" || status === "completed");
  const maxPartial = Math.max(0, orderCents - refundedCents - 1);
  const amountCents = Math.round(Number(amount.replace(",", ".")) * 100);
  const amountValid = Number.isFinite(amountCents) && amountCents > 0 && amountCents <= maxPartial;
  const money = (c: number) => formatPrice(c, currency.toUpperCase());

  const open = (next: BookingAction) => {
    setAmount("");
    setRefundFee(true);
    setAction(next);
  };

  const submit = async (reason: string) => {
    if (!action) return;
    setBusy(true);
    try {
      const res = await axiosAuth.post<{ message?: string }>(`/api/v1/stats/payments/bookings/${bookingId}/actions`, {
        action,
        reason,
        amountCents: action === "refund_partial" ? amountCents : undefined,
        refundServiceFee: action === "refund_full" ? refundFee : undefined,
      });
      toast.success(res.data?.message ?? t("ops.toast.done"));
      setAction(null);
      onChanged();
    } catch (err) {
      toast.error(t("ops.toast.failed"), { description: adminErrorMessage(err, t("ops.loadFailed")) });
    } finally {
      setBusy(false);
    }
  };

  const buttons: { key: BookingAction; label: string; show: boolean; danger?: boolean }[] = [
    { key: "refund_full", label: t("bookingActions.refundFull"), show: refundable, danger: true },
    { key: "refund_partial", label: t("bookingActions.refundPartial"), show: refundable && maxPartial > 0 },
    { key: "force_release", label: t("bookingActions.forceRelease"), show: refundable },
    { key: "cancel", label: t("bookingActions.cancel"), show: status === "pending_payment" || status === "scheduled", danger: true },
    { key: "unfreeze", label: t("bookingActions.unfreeze"), show: Boolean(frozen) && status !== "disputed" },
  ];
  const visible = buttons.filter((b) => b.show);

  const copy: Record<BookingAction, { title: string; desc: string }> = {
    refund_full: { title: t("bookingActions.refundFullTitle"), desc: t("bookingActions.refundFullDesc") },
    refund_partial: {
      title: t("bookingActions.refundPartialTitle"),
      desc: t("bookingActions.refundPartialDesc", { max: money(maxPartial) }),
    },
    force_release: { title: t("bookingActions.forceReleaseTitle"), desc: t("bookingActions.forceReleaseDesc") },
    cancel: { title: t("bookingActions.cancelTitle"), desc: t("bookingActions.cancelDesc") },
    unfreeze: { title: t("bookingActions.unfreezeTitle"), desc: t("bookingActions.unfreezeDesc") },
  };

  return (
    <div className="mt-2 space-y-1.5">
      {payoutStatus ? (
        <p className="text-[10px] font-mono text-admin-text-dim">
          {t("bookingActions.payout")}:{" "}
          <span className={payoutStatus === "failed" ? "text-admin-error" : "text-admin-text"}>{payoutStatus}</span>
          {refundedCents > 0 ? ` · ${t("bookingActions.refunded")} ${money(refundedCents)}` : ""}
        </p>
      ) : null}
      {payoutFailureReason && payoutStatus === "failed" ? (
        <p className="break-words text-[10px] text-admin-error/90">{payoutFailureReason}</p>
      ) : null}
      {frozen ? <p className="text-[10px] font-semibold text-admin-warning">{t("bookingActions.frozen")}</p> : null}
      {visible.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {visible.map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => open(b.key)}
              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                b.danger
                  ? "border-admin-error/40 text-admin-error hover:bg-admin-error/10"
                  : "border-admin-border text-admin-text-dim hover:border-admin-primary/40 hover:text-admin-text"
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      ) : null}

      {action ? (
        <ReasonDialog
          key={action}
          open
          title={copy[action].title}
          message={copy[action].desc}
          confirmLabel={buttons.find((b) => b.key === action)?.label}
          variant={action === "refund_full" || action === "cancel" ? "danger" : "primary"}
          loading={busy}
          extraValid={action !== "refund_partial" || amountValid}
          onConfirm={(v) => void submit(v.reason)}
          onCancel={() => setAction(null)}
        >
          {action === "refund_partial" ? (
            <label className="block space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-admin-text-dim">
                {t("bookingActions.amount", { currency: currency.toUpperCase() })}
              </span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-admin-border bg-admin-bg/60 px-3 py-2.5 font-mono text-sm text-admin-text outline-none focus:border-admin-primary/60"
              />
            </label>
          ) : null}
          {action === "refund_full" ? (
            <label className="flex items-center gap-2 text-xs text-admin-text">
              <input type="checkbox" checked={refundFee} onChange={(e) => setRefundFee(e.target.checked)} />
              {t("bookingActions.includeFee", { total: money(totalCents), order: money(orderCents) })}
            </label>
          ) : null}
        </ReasonDialog>
      ) : null}
    </div>
  );
}
