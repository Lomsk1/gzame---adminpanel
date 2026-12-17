import { useEffect, useState } from "react";
import { Bot, Infinity, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import type { UserDataType } from "../../types/user/user";
import { ReasonDialog } from "../ui/reason-dialog";

type QuotaPayload = {
  ai_daily_message_limit: number | null;
  ai_quota_exempt: boolean;
  app_trial_ends_at: string | null;
  default_trial_limit: number;
  usage?: {
    limited: boolean;
    dailyLimit: number;
    dailyUsed: number;
    dailyRemaining: number;
    isConsumerTrial: boolean;
  };
};

type Pending =
  | { kind: "save"; limit: number | null; exempt: boolean }
  | { kind: "clear" };

interface Props {
  user: UserDataType;
  onChanged: () => void;
}

export function UserAiQuotaPanel({ user, onChanged }: Props) {
  const { t } = useAdminT();
  const [data, setData] = useState<QuotaPayload | null>(null);
  const [limitInput, setLimitInput] = useState("");
  const [exempt, setExempt] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);

  if (user.role === "specialist") return null;

  const load = async () => {
    setLoading(true);
    try {
      const res = await axiosAuth.get<{ status: string; data: QuotaPayload }>(
        `/api/v1/auth/users/${user._id}/ai-quota`,
      );
      const d = res.data.data;
      setData(d);
      setLimitInput(
        d.ai_daily_message_limit == null ? "" : String(d.ai_daily_message_limit),
      );
      setExempt(Boolean(d.ai_quota_exempt));
    } catch (err) {
      toast.error(t("ops.toast.failed"), {
        description: adminErrorMessage(err, t("ops.loadFailed")),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when user changes
  }, [user._id]);

  const submit = async (reason: string) => {
    if (!pending) return;
    setBusy(true);
    try {
      const body =
        pending.kind === "clear"
          ? { reason, clear_override: true }
          : {
              reason,
              ai_daily_message_limit: pending.limit,
              ai_quota_exempt: pending.exempt,
            };
      const res = await axiosAuth.patch<{ message?: string; data: QuotaPayload }>(
        `/api/v1/auth/users/${user._id}/ai-quota`,
        body,
      );
      setData(res.data.data);
      setLimitInput(
        res.data.data.ai_daily_message_limit == null
          ? ""
          : String(res.data.data.ai_daily_message_limit),
      );
      setExempt(Boolean(res.data.data.ai_quota_exempt));
      toast.success(res.data.message ?? t("ops.toast.done"));
      setPending(null);
      onChanged();
    } catch (err) {
      toast.error(t("ops.toast.failed"), {
        description: adminErrorMessage(err, t("ops.loadFailed")),
      });
    } finally {
      setBusy(false);
    }
  };

  const openSave = () => {
    const trimmed = limitInput.trim();
    let limit: number | null = null;
    if (trimmed !== "") {
      const n = Number(trimmed);
      if (!Number.isFinite(n) || n < 0 || n > 1000) {
        toast.error(t("users.aiQuota.invalidLimit"));
        return;
      }
      limit = Math.floor(n);
    }
    setPending({ kind: "save", limit, exempt });
  };

  const defaultLimit = data?.default_trial_limit ?? 5;
  const usage = data?.usage;

  return (
    <section className="space-y-3">
      <label className="block text-[9px] font-black uppercase tracking-[0.2em] text-admin-accent">
        {t("users.aiQuota.title")}
      </label>
      <div className="space-y-3 rounded-xl border border-admin-border/50 bg-admin-bg/40 p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-admin-accent/15 text-admin-accent">
            <Bot className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-admin-text">
              {t("users.aiQuota.heading")}
            </p>
            <p className="font-mono text-[10px] text-admin-text-dim">
              {loading
                ? "…"
                : usage?.limited
                  ? t("users.aiQuota.usageLine", {
                      used: String(usage.dailyUsed),
                      limit: String(usage.dailyLimit),
                    })
                  : t("users.aiQuota.unlimitedOrOutsideTrial")}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-admin-text-dim">
          {t("users.aiQuota.defaultHint", { limit: String(defaultLimit) })}
        </p>
        {data?.app_trial_ends_at ? (
          <p className="text-[11px] text-admin-text-dim">
            {t("users.aiQuota.trialEnds", { date: new Date(data.app_trial_ends_at).toLocaleString() })}
          </p>
        ) : null}

        <label className="flex items-center gap-2 text-xs text-admin-text">
          <input
            type="checkbox"
            checked={exempt}
            onChange={(e) => setExempt(e.target.checked)}
            className="rounded border-admin-border"
          />
          <Infinity className="h-3.5 w-3.5 text-admin-accent" />
          {t("users.aiQuota.exempt")}
        </label>

        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-admin-text-dim">
              {t("users.aiQuota.dailyLimit")}
            </label>
            <input
              type="number"
              min={0}
              max={1000}
              placeholder={String(defaultLimit)}
              value={limitInput}
              onChange={(e) => setLimitInput(e.target.value)}
              disabled={exempt}
              className="w-full rounded-lg border border-admin-border bg-admin-elevated px-3 py-2 text-sm text-admin-text disabled:opacity-50"
            />
          </div>
          <button
            type="button"
            onClick={openSave}
            disabled={busy || loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-admin-accent px-3 py-2 text-xs font-bold text-admin-bg disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {t("users.aiQuota.save")}
          </button>
          <button
            type="button"
            onClick={() => setPending({ kind: "clear" })}
            disabled={busy || loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-admin-border px-3 py-2 text-xs font-semibold text-admin-text disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t("users.aiQuota.clear")}
          </button>
        </div>
      </div>

      {pending ? (
        <ReasonDialog
          key={pending.kind}
          open
          title={
            pending.kind === "clear"
              ? t("users.aiQuota.clearTitle")
              : t("users.aiQuota.saveTitle")
          }
          message={
            pending.kind === "clear"
              ? t("users.aiQuota.clearDesc", { nickname: user.nickname })
              : t("users.aiQuota.saveDesc", { nickname: user.nickname })
          }
          confirmLabel={
            pending.kind === "clear" ? t("users.aiQuota.clear") : t("users.aiQuota.save")
          }
          variant={pending.kind === "clear" ? "danger" : "primary"}
          loading={busy}
          onConfirm={(v) => void submit(v.reason)}
          onCancel={() => {
            if (!busy) setPending(null);
          }}
        />
      ) : null}
    </section>
  );
}
