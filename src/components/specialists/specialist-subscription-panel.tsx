import { useState, type ReactNode } from "react";
import { format } from "date-fns";
import { Crown, Gift, TimerReset, XCircle } from "lucide-react";
import { toast } from "sonner";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import type { Specialist } from "../../types/specialist/specialist";
import { ReasonDialog } from "../ui/reason-dialog";

type Action = "grant" | "extend" | "revoke";
type Provider = NonNullable<Specialist["specialistSubscriptionProvider"]>;

const DAY_PRESETS = [7, 30, 90, 365];

interface Props {
  specialist: Specialist;
  onChanged: () => void;
}

/** Complimentary specialist portal plan (grant / extend / revoke). Lives on the Specialist record. */
export function SpecialistSubscriptionPanel({ specialist, onChanged }: Props) {
  const { t } = useAdminT();
  const [status, setStatus] = useState(specialist.specialistSubscriptionStatus ?? "none");
  const [provider, setProvider] = useState(specialist.specialistSubscriptionProvider ?? "none");
  const [expiresAt, setExpiresAt] = useState<string | null>(specialist.specialistSubscriptionExpiresAt ?? null);
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState(30);
  const [lifetime, setLifetime] = useState(false);
  const [until, setUntil] = useState("");

  const isAdminGrant = provider === "admin";
  const paidActive =
    ["active", "past_due"].includes(status) && ["stripe", "apple", "google"].includes(provider);
  const trialEnds = specialist.trialEndsAt ? new Date(specialist.trialEndsAt) : null;
  const isTrial = status === "trialing" && (!trialEnds || trialEnds.getTime() >= Date.now());
  const isActive = (status === "active" && provider !== "none") || isTrial;
  const isLifetime = isAdminGrant && status === "active" && !expiresAt;
  const expires = expiresAt ? new Date(expiresAt) : null;

  const open = (next: Action) => {
    setDays(30);
    setLifetime(false);
    setUntil("");
    setAction(next);
  };

  const submit = async (reason: string) => {
    if (!action) return;
    setBusy(true);
    try {
      const grantish = action === "grant" || action === "extend";
      const res = await axiosAuth.post<{
        message?: string;
        data: { specialistSubscriptionStatus: string; specialistSubscriptionProvider: string; specialistSubscriptionExpiresAt: string | null };
      }>(`/api/v1/specialists/${specialist._id}/subscription`, {
        action,
        reason,
        lifetime: grantish && lifetime ? true : undefined,
        until: grantish && !lifetime && until ? until : undefined,
        days: grantish && !lifetime && !until ? days : undefined,
      });
      setStatus(res.data.data.specialistSubscriptionStatus);
      setProvider(res.data.data.specialistSubscriptionProvider as Provider);
      setExpiresAt(res.data.data.specialistSubscriptionExpiresAt);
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
    grant: {
      title: t("specialists.subscription.grantTitle"),
      desc: t("specialists.subscription.grantDesc", { name: specialist.name }),
      label: t("specialists.subscription.grant"),
      danger: false,
    },
    extend: {
      title: t("specialists.subscription.extendTitle"),
      desc: t("specialists.subscription.extendDesc"),
      label: t("specialists.subscription.extend"),
      danger: false,
    },
    revoke: {
      title: t("specialists.subscription.revokeTitle"),
      desc: t("specialists.subscription.revokeDesc"),
      label: t("specialists.subscription.revoke"),
      danger: true,
    },
  };

  const statusLine = [
    t(`specialists.subscription.provider.${provider}`),
    status,
    trialEnds ? t("specialists.subscription.trialUntil", { date: format(trialEnds, "dd MMM yyyy") }) : null,
    isLifetime
      ? t("specialists.subscription.lifetime")
      : expires
        ? t("specialists.subscription.until", { date: format(expires, "dd MMM yyyy") })
        : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className="space-y-3">
      <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">
        {t("specialists.subscription.title")}
      </h3>
      <div className="space-y-3 rounded-xl border border-admin-border/50 bg-admin-bg/40 p-4">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-lg ${
              isActive ? "bg-admin-accent/15 text-admin-accent" : "bg-admin-elevated text-admin-text-dim"
            }`}
          >
            <Crown className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-admin-text">
              {isTrial
                ? t("specialists.subscription.trialActive")
                : isActive
                  ? t("specialists.subscription.activePlan")
                  : t("specialists.subscription.noPlan")}
            </p>
            <p className="truncate font-mono text-[10px] text-admin-text-dim">{statusLine}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {!paidActive && !isAdminGrant ? (
            <PanelButton
              icon={<Gift className="h-3.5 w-3.5" />}
              label={t("specialists.subscription.grant")}
              disabled={busy}
              onClick={() => open("grant")}
            />
          ) : null}
          {isAdminGrant && !isLifetime ? (
            <PanelButton
              icon={<TimerReset className="h-3.5 w-3.5" />}
              label={t("specialists.subscription.extend")}
              disabled={busy}
              onClick={() => open("extend")}
            />
          ) : null}
          {isAdminGrant ? (
            <PanelButton
              icon={<XCircle className="h-3.5 w-3.5" />}
              label={t("specialists.subscription.revoke")}
              disabled={busy}
              danger
              onClick={() => open("revoke")}
            />
          ) : null}
        </div>
        {paidActive ? (
          <p className="text-[10px] leading-snug text-admin-text-dim">{t("specialists.subscription.paidHint")}</p>
        ) : null}
        {status === "trialing" && trialEnds && trialEnds.getTime() < Date.now() ? (
          <p className="text-[10px] leading-snug text-amber-200">{t("specialists.subscription.grace")}</p>
        ) : null}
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
              <span className="text-[11px] font-semibold uppercase tracking-wide text-admin-text-dim">
                {t("specialists.subscription.duration")}
              </span>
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
                    {t("specialists.subscription.days", { count: d })}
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
                  {t("specialists.subscription.lifetime")}
                </button>
              </div>
              {lifetime ? (
                <p className="text-[11px] leading-snug text-admin-text-dim">
                  {t("specialists.subscription.lifetimeHint")}
                </p>
              ) : (
                <label className="mt-2 block text-[11px] text-admin-text-dim">
                  {t("specialists.subscription.untilDate")}
                  <input
                    type="date"
                    value={until}
                    onChange={(e) => {
                      setUntil(e.target.value);
                      setLifetime(false);
                    }}
                    className="mt-1 w-full rounded-lg border border-admin-border bg-admin-bg px-2 py-1.5 text-xs text-admin-text"
                  />
                </label>
              )}
            </div>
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
  disabled,
  danger,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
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
