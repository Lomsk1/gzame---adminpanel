import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAdminT } from "../../store/locale/locale";

export type ReasonDialogValues = { reason: string; reference: string };

type Props = {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  variant?: "danger" | "primary";
  loading?: boolean;
  /** Ask for a bank / transfer reference in addition to the reason. */
  requireReference?: boolean;
  /** Extra controls rendered above the reason field (amounts, durations…). */
  children?: ReactNode;
  /** Disable confirm until the extra controls are valid. */
  extraValid?: boolean;
  onConfirm: (values: ReasonDialogValues) => void;
  onCancel: () => void;
};

const INPUT =
  "w-full rounded-xl border border-admin-border bg-admin-bg/60 px-3 py-2.5 text-sm text-admin-text outline-none transition focus:border-admin-primary/60";

/** Confirmation for audited admin writes: always collects a reason (≥3 chars). Mount fresh per action so fields reset. */
export function ReasonDialog({
  open,
  title,
  message,
  confirmLabel,
  variant = "primary",
  loading = false,
  requireReference = false,
  children,
  extraValid = true,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useAdminT();
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");

  if (!open) return null;

  const valid =
    reason.trim().length >= 3 && (!requireReference || reference.trim().length >= 3) && extraValid;

  const confirmTone =
    variant === "danger"
      ? "bg-admin-error border-admin-error/50 text-white hover:bg-admin-error/90"
      : "bg-admin-primary border-admin-primary/50 text-admin-bg hover:bg-admin-primary/90";

  return createPortal(
    <div className="fixed inset-0 z-[9995] flex items-center justify-center admin-overlay-in">
      <button
        type="button"
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        aria-label={t("common.cancel")}
        onClick={loading ? undefined : onCancel}
      />
      <div
        className="relative mx-4 w-full max-w-md overflow-hidden rounded-xl border border-admin-border bg-admin-panel shadow-[var(--shadow-admin-lg)] admin-dialog-in"
        role="dialog"
        aria-modal="true"
      >
        <div className={`h-0.5 w-full ${variant === "danger" ? "bg-admin-error/70" : "bg-admin-primary/60"}`} />
        <form
          className="space-y-4 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && !loading) onConfirm({ reason: reason.trim(), reference: reference.trim() });
          }}
        >
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-admin-text">{title}</h2>
            {message ? (
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-admin-text-dim">{message}</p>
            ) : null}
          </div>

          {children}

          {requireReference ? (
            <label className="block space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-admin-text-dim">
                {t("ops.dialog.reference")}
              </span>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={t("ops.dialog.referencePlaceholder")}
                className={`${INPUT} font-mono`}
                maxLength={200}
              />
            </label>
          ) : null}

          <label className="block space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-admin-text-dim">
              {t("ops.dialog.reason")}
            </span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("ops.dialog.reasonPlaceholder")}
              rows={3}
              maxLength={1000}
              autoFocus
              className={`${INPUT} resize-none`}
            />
          </label>

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              className="rounded-xl border border-admin-border px-4 py-2.5 text-sm font-semibold text-admin-text-dim transition-colors hover:bg-admin-card hover:text-admin-text disabled:opacity-50"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              disabled={!valid || loading}
              className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 ${confirmTone}`}
            >
              {loading ? t("common.processing") : confirmLabel ?? t("common.confirm")}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}