import { useState, type ReactNode } from "react";
import { format } from "date-fns";
import { Crown, Gift, TimerReset, XCircle } from "lucide-react";
import { toast } from "sonner";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import type { UserDataType } from "../../types/user/user";
import { ReasonDialog } from "../ui/reason-dialog";

type Action = "grant" | "extend" | "revoke" | "cancel_stripe";

type SubscriptionState = Pick<
  UserDataType,
  "isSubscribed" | "subscriptionStatus" | "subscriptionProvider" | "subscriptionExpiresAt" | "stripe_subscription_id"
>;

const DAY_PRESETS = [7, 30, 90, 365];

interface Props {
  user: UserDataType;
  onChanged: () => void;
}

/** Complimentary premium (grant / extend / revoke) and Stripe cancellation for one user. */
export function UserSubscriptionPanel({ user, onChanged }: Props) {
  const { t } = useAdminT();
  const [sub, setSub] = useState<SubscriptionState>({
    isSubscribed: user.isSubscribed,
    subscriptionStatus: user.subscriptionStatus,
    subscriptionProvider: user.subscriptionProvider,
    subscriptionExpiresAt: user.subscriptionExpiresAt,
    stripe_subscription_id: user.stripe_subscription_id,
  });
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState(30);
  const [lifetime, setLifetime] = useState(false);
  const [immediately, setImmediately] = useState(false);

  const provider = sub.subscriptionProvider ?? "none";
  const isAdminGrant = provider === "admin";
  const paidActive = sub.isSubscribed && ["stripe", "apple", "google", "revenuecat"].includes(provider);
  const expires = sub.subscriptionExpiresAt ? new Date(sub.subscriptionExpiresAt) : null;
  /** Admin grant with no end date. Server rejects extend on these; it can only be revoked or re-granted. */
  const isLifetime = isAdminGrant && sub.isSubscribed && !sub.subscriptionExpiresAt;

  if (user.role === "specialist") return null;

  const open = (next: Action) => {
    setDays(30);
    setLifetime(false);
    setImmediately(false);
    setAction(next);
  };

  const submit = async (reason: string) => {
    if (!action) return;
    setBusy(true);
    try {
      const res = await axiosAuth.post<{ message?: string; data: SubscriptionState }>(
        `/api/v1/auth/users/${user._id}/subscription`,
        {
          action,
          reason,
          lifetime: (action === "grant" || action === "extend") && lifetime ? true : undefined,
          days: (action === "grant" || action === "extend") && !lifetime ? days : undefined,
          immediately: action === "cancel_stripe" ? immediately : undefined,
        },
      );
      setSub((prev) => ({ ...prev, ...res.data.data }));
      toast.success(res.data.message ?? t("ops.toast.done"));
      setAction(null);
      onChanged();
    } catch (err) {
      toast.error(t("ops.toast.failed"), { description: adminErrorMessage(err, t("ops.loadFailed")) });
    } finally {
      setBusy(false);
    }
  };

  const copy: Record<Action, { title: string; desc: string; label: string; danger: boolean }> = {
    grant: { title: t("users.sub.grantTitle"), desc: t("users.sub.grantDesc", { nickname: user.nickname }), label: t("users.sub.grant"), danger: false },
    extend: { title: t("users.sub.extendTitle"), desc: t("users.sub.extendDesc"), label: t("users.sub.extend"), danger: false },
    revoke: { title: t("users.sub.revokeTitle"), desc: t("users.sub.revokeDesc"), label: t("users.sub.revoke"), danger: true },
    cancel_stripe: { title: t("users.sub.cancelTitle"), desc: t("users.sub.cancelDesc"), label: t("users.sub.cancelStripe"), danger: true },
  };

  return (
    <section className="space-y-3">
      <label className="block text-[9px] font-black uppercase tracking-[0.2em] text-admin-accent">
        {t("users.sub.title")}
      </label>
      <div className="space-y-3 rounded-xl border border-admin-border/50 bg-admin-bg/40 p-4">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-lg ${
              sub.isSubscribed ? "bg-admin-accent/15 text-admin-accent" : "bg-admin-elevated text-admin-text-dim"
            }`}
          >
            <Crown className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-admin-text">
              {sub.isSubscribed
                ? t("users.dossier.activeSubscriber")
                : user.app_trial_ends_at && new Date(user.app_trial_ends_at).getTime() > Date.now()
                  ? t("users.dossier.trial")
                  : sub.subscriptionStatus === "grace_period" || sub.subscriptionStatus === "billing_retry"
                    ? sub.subscriptionStatus
                    : t("users.dossier.freeTier")}
            </p>
            <p className="truncate font-mono text-[10px] text-admin-text-dim">
              {t(`users.sub.provider.${provider}`)} · {sub.subscriptionStatus ?? "none"}
              {isLifetime
                ? ` · ${t("users.sub.lifetime")}`
                : expires
                  ? ` · ${t("users.sub.until", { date: format(expires, "dd MMM yyyy") })}`
                  : ""}
              {!sub.isSubscribed && user.app_trial_ends_at
                ? ` · ${t("users.dossier.trialUntil", { date: format(new Date(user.app_trial_ends_at), "dd MMM yyyy") })}`
                : ""}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {!paidActive && !isAdminGrant ? (
            <PanelButton icon={<Gift className="h-3.5 w-3.5" />} label={t("users.sub.grant")} onClick={() => open("grant")} />
          ) : null}
          {isAdminGrant && !isLifetime ? (
            <PanelButton icon={<TimerReset className="h-3.5 w-3.5" />} label={t("users.sub.extend")} onClick={() => open("extend")} />
          ) : null}
          {isAdminGrant && sub.isSubscribed ? (
            <PanelButton icon={<XCircle className="h-3.5 w-3.5" />} label={t("users.sub.revoke")} onClick={() => open("revoke")} danger />
          ) : null}
          {sub.stripe_subscription_id && sub.subscriptionStatus !== "expired" ? (
            <PanelButton icon={<XCircle className="h-3.5 w-3.5" />} label={t("users.sub.cancelStripe")} onClick={() => open("cancel_stripe")} danger />
          ) : null}
        </div>
        {paidActive ? <p className="text-[10px] leading-snug text-admin-text-dim">{t("users.sub.paidHint")}</p> : null}
      </div>

      {action ? (
        <ReasonDialog
          key={action}
          open
          title={copy[action].title}
          message={copy[action].desc}
          confirmLabel={copy[action].label}
          variant={copy[action].danger ? "danger" : "primary"}
          loading={busy}
          onConfirm={(v) => void submit(v.reason)}
          onCancel={() => setAction(null)}
        >
          {action === "grant" || action === "extend" ? (
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-admin-text-dim">{t("users.sub.duration")}</span>
              <div className="grid grid-cols-5 gap-2">
                {DAY_PRESETS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setLifetime(false);
                      setDays(d);
                    }}
                    className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                      !lifetime && days === d
                        ? "border-admin-accent bg-admin-accent/15 text-admin-accent"
                        : "border-admin-border text-admin-text-dim hover:text-admin-text"
                    }`}
                  >
                    {t("users.sub.days", { count: d })}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setLifetime(true)}
                  className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                    lifetime
                      ? "border-admin-accent bg-admin-accent/15 text-admin-accent"
                      : "border-admin-border text-admin-text-dim hover:text-admin-text"
                  }`}
                >
                  {t("users.sub.lifetime")}
                </button>
              </div>
              {lifetime ? <p className="text-[11px] leading-snug text-admin-text-dim">{t("users.sub.lifetimeHint")}</p> : null}
            </div>
          ) : null}
          {action === "cancel_stripe" ? (
            <label className="flex items-start gap-2 text-xs text-admin-text">
              <input type="checkbox" className="mt-0.5" checked={immediately} onChange={(e) => setImmediately(e.target.checked)} />
              {t("users.sub.cancelImmediately")}
            </label>
          ) : null}
        </ReasonDialog>
      ) : null}
    </section>
  );
}

function PanelButton({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold transition-colors ${
        danger
          ? "border-admin-error/40 text-admin-error hover:bg-admin-error/10"
          : "border-admin-accent/40 text-admin-accent hover:bg-admin-accent/10"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
