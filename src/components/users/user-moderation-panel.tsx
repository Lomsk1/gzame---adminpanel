import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { format } from "date-fns";
import { Ban, Battery, MessageSquareWarning, ShieldCheck, ShieldOff, Sparkles, Unlock } from "lucide-react";
import { toast } from "sonner";
import axiosAuth from "../../helper/axios";
import useUserStore from "../../store/user/user";
import { useAdminT } from "../../store/locale/locale";
import type { UserDataType } from "../../types/user/user";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { useStaffRole } from "../../features/auth/role-access";

type SecurityFlags = NonNullable<UserDataType["securityFlags"]> & {
  lastWarnedAt?: string;
  banReason?: string;
  bannedAt?: string;
  bannedUntil?: string;
};

type ModerationState = {
  role: UserDataType["role"];
  status: UserDataType["status"];
  energyPoints: number;
  currentLevel: number;
  currentEXP: number;
  admin_notes: string;
  securityFlags: SecurityFlags;
};

type ModerationResponse = { data: ModerationState & { blockExpiresAt?: string | null } };

type Dialog = "ban" | "unban" | "warn" | "energy" | "exp" | "revoke" | "promote" | "promoteMod" | null;

const BAN_DURATIONS: { hours: number | null; key: "24" | "72" | "168" | "720" | "permanent" }[] = [
  { hours: 24, key: "24" },
  { hours: 72, key: "72" },
  { hours: 168, key: "168" },
  { hours: 720, key: "720" },
  { hours: null, key: "permanent" },
];

const EXP_AMOUNTS = [100, 250, 500, 1000];

function errorMessage(err: unknown, fallback: string): string {
  const msg = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof msg === "string" && msg ? msg : fallback;
}

function fmt(date?: string | Date | null): string {
  if (!date) return "—";
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy · HH:mm");
}

interface Props {
  user: UserDataType;
  onChanged: () => void;
}

export function UserModerationPanel({ user, onChanged }: Props) {
  const { t } = useAdminT();
  const adminId = useUserStore((s) => s.user?._id);
  const viewerIsAdmin = useStaffRole() === "admin";

  const [state, setState] = useState<ModerationState>(() => ({
    role: user.role,
    status: user.status,
    energyPoints: user.energyPoints,
    currentLevel: user.currentLevel,
    currentEXP: user.currentEXP,
    admin_notes: user.admin_notes ?? "",
    securityFlags: (user.securityFlags ?? {}) as SecurityFlags,
  }));
  const [savedNotes, setSavedNotes] = useState(user.admin_notes ?? "");
  const [notes, setNotes] = useState(user.admin_notes ?? "");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [notesBusy, setNotesBusy] = useState(false);

  const [reason, setReason] = useState("");
  const [banHours, setBanHours] = useState<number | null>(72);
  const [notify, setNotify] = useState(true);
  const [expAmount, setExpAmount] = useState(250);

  const isSelf = adminId === user._id;
  const isAdmin = state.role === "admin";
  const isModerator = state.role === "moderator";
  const isStaff = isAdmin || isModerator;
  const isSpecialist = state.role === "specialist";
  const banned = state.status === "blocked";
  const flags = state.securityFlags;
  const warnings = flags.warningCount ?? 0;
  const notesDirty = notes.trim() !== savedNotes.trim();

  const openDialog = (next: Exclude<Dialog, null>) => {
    setReason("");
    setNotify(true);
    setDialog(next);
  };

  const run = async (
    request: () => Promise<{ data: ModerationResponse }>,
    successKey: Parameters<typeof t>[0],
  ) => {
    setBusy(true);
    try {
      const res = await request();
      const next = res.data.data;
      setState((prev) => ({ ...prev, ...next, securityFlags: (next.securityFlags ?? {}) as SecurityFlags }));
      toast.success(t(successKey, { nickname: user.nickname }));
      setDialog(null);
      onChanged();
    } catch (err) {
      toast.error(t("users.mod.toast.failed"), { description: errorMessage(err, t("users.toast.uplinkFailure")) });
    } finally {
      setBusy(false);
    }
  };

  const reasonValid = reason.trim().length >= 3;
  const base = `/api/v1/auth/users/${user._id}`;

  const submitBan = () =>
    run(() => axiosAuth.patch(`${base}/status`, { action: "ban", reason: reason.trim(), durationHours: banHours }), "users.mod.toast.banned");
  const submitUnban = () =>
    run(() => axiosAuth.patch(`${base}/status`, { action: "unban", reason: reason.trim() || undefined }), "users.mod.toast.unbanned");
  const submitWarn = () =>
    run(() => axiosAuth.post(`${base}/warn`, { reason: reason.trim(), notify }), "users.mod.toast.warned");
  const submitEnergy = () =>
    run(() => axiosAuth.post(`${base}/reset-energy`, { notify }), "users.mod.toast.energy");
  const submitExp = () =>
    run(() => axiosAuth.post(`${base}/grant-exp`, { amount: expAmount, notify, reason: reason.trim() || undefined }), "users.mod.toast.exp");
  const submitRole = (role: "user" | "admin" | "moderator") =>
    run(
      () => axiosAuth.patch(`${base}/role`, { role }),
      role === "admin"
        ? "users.toast.permissionsElevated"
        : role === "moderator"
          ? "users.mod.toast.moderatorGranted"
          : "users.mod.toast.revoked",
    );

  const saveNotes = async () => {
    setNotesBusy(true);
    try {
      const res = await axiosAuth.patch<ModerationResponse>(`${base}/notes`, { note: notes });
      const saved = res.data.data.admin_notes ?? "";
      setSavedNotes(saved);
      setNotes(saved);
      toast.success(t("users.toast.logUpdated"));
      onChanged();
    } catch (err) {
      toast.error(t("users.toast.syncFailure"), { description: errorMessage(err, t("users.toast.uplinkFailure")) });
    } finally {
      setNotesBusy(false);
    }
  };

  const statusTone = banned
    ? "border-admin-error/50 bg-admin-error/10 text-admin-error"
    : state.status === "active"
      ? "border-admin-success/40 bg-admin-success/10 text-admin-success"
      : "border-admin-border bg-admin-bg/60 text-admin-text-dim";

  const enforcementLocked = isSelf || isStaff;

  return (
    <section className="space-y-4 rounded-2xl border border-admin-border/60 bg-admin-bg/30 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[9px] font-black uppercase tracking-[0.2em] text-admin-primary">
          {t("users.mod.title")}
        </label>
        <div className="flex items-center gap-1.5">
          <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${statusTone}`}>
            {t(`users.mod.status.${state.status}` as Parameters<typeof t>[0])}
          </span>
          {warnings > 0 ? (
            <span className="rounded-full border border-admin-warning/40 bg-admin-warning/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-admin-warning">
              {t("users.mod.warnings", { count: warnings })}
            </span>
          ) : null}
        </div>
      </header>

      {banned ? (
        <div className="space-y-1 rounded-xl border border-admin-error/40 bg-admin-error/10 p-3 admin-fade-up">
          <p className="text-xs font-bold text-admin-error">
            {flags.bannedUntil
              ? t("users.mod.bannedUntil", { date: fmt(flags.bannedUntil) })
              : t("users.mod.bannedPermanent")}
          </p>
          {flags.banReason ? (
            <p className="text-[11px] text-admin-text">{t("users.mod.bannedReason", { reason: flags.banReason })}</p>
          ) : null}
          {flags.bannedAt ? (
            <p className="font-mono text-[10px] text-admin-text-dim">{t("users.mod.bannedAt", { date: fmt(flags.bannedAt) })}</p>
          ) : null}
        </div>
      ) : null}

      {warnings > 0 && flags.lastWarningReason ? (
        <div className="rounded-xl border border-admin-warning/30 bg-admin-warning/5 p-3">
          <p className="text-[11px] text-admin-text">
            {t("users.mod.lastWarning", {
              date: fmt(flags.lastWarnedAt),
              reason: flags.lastWarningReason,
            })}
          </p>
        </div>
      ) : null}

      {enforcementLocked ? (
        <p className="rounded-lg border border-dashed border-admin-border px-3 py-2 text-[10px] text-admin-text-dim">
          {isSelf ? t("users.mod.self") : isModerator ? t("users.mod.staffProtected") : t("users.mod.adminProtected")}
        </p>
      ) : null}

      {!viewerIsAdmin ? (
        <p className="rounded-lg border border-dashed border-admin-border px-3 py-2 text-[10px] text-admin-text-dim">
          {t("users.mod.moderatorLimited")}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {!viewerIsAdmin ? null : banned ? (
          <ActionTile
            icon={<Unlock className="h-4 w-4" />}
            label={t("users.mod.unban")}
            hint={t("users.mod.unbanHint")}
            tone="success"
            disabled={isSelf}
            onClick={() => openDialog("unban")}
          />
        ) : (
          <ActionTile
            icon={<Ban className="h-4 w-4" />}
            label={t("users.mod.ban")}
            hint={t("users.mod.banHint")}
            tone="error"
            disabled={enforcementLocked}
            onClick={() => {
              setBanHours(72);
              openDialog("ban");
            }}
          />
        )}
        <ActionTile
          icon={<MessageSquareWarning className="h-4 w-4" />}
          label={t("users.mod.warn")}
          hint={t("users.mod.warnHint")}
          tone="warning"
          disabled={enforcementLocked}
          onClick={() => openDialog("warn")}
        />
        {viewerIsAdmin ? (
          <>
            <ActionTile
              icon={<Battery className="h-4 w-4" />}
              label={t("users.mod.energy")}
              hint={t("users.mod.energyHint", { value: state.energyPoints })}
              tone="primary"
              onClick={() => openDialog("energy")}
            />
            <ActionTile
              icon={<Sparkles className="h-4 w-4" />}
              label={t("users.mod.exp")}
              hint={t("users.mod.expHint", { level: state.currentLevel, exp: state.currentEXP })}
              tone="accent"
              onClick={() => {
                setExpAmount(250);
                openDialog("exp");
              }}
            />
          </>
        ) : null}
      </div>

      {viewerIsAdmin && !isSelf && !isSpecialist ? (
        isStaff ? (
          <div className="grid gap-2">
            {isModerator && !banned ? (
              <button
                type="button"
                onClick={() => setDialog("promote")}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-admin-accent/40 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-admin-accent transition-colors hover:bg-admin-accent/10 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {t("users.dossier.promoteBtn")}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setDialog("revoke")}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-admin-error/40 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-admin-error transition-colors hover:bg-admin-error/10 cursor-pointer"
            >
              <ShieldOff className="h-3.5 w-3.5" />
              {isModerator ? t("users.mod.revokeModerator") : t("users.mod.revokeAdmin")}
            </button>
          </div>
        ) : !banned ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDialog("promoteMod")}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-admin-primary/40 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-admin-primary transition-colors hover:bg-admin-primary/10 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {t("users.mod.makeModerator")}
            </button>
            <button
              type="button"
              onClick={() => setDialog("promote")}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-admin-accent/40 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-admin-accent transition-colors hover:bg-admin-accent/10 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {t("users.dossier.promoteBtn")}
            </button>
          </div>
        ) : null
      ) : null}

      <div className="space-y-2 border-t border-admin-border/30 pt-4">
        <div className="flex items-center justify-between">
          <label className="text-[9px] font-black uppercase tracking-widest text-admin-primary">
            {t("users.dossier.adminNotes")}
          </label>
          <span className={`text-[9px] font-semibold ${notesDirty ? "text-admin-warning" : "text-admin-text-dim"}`}>
            {notesBusy ? t("users.mod.saving") : notesDirty ? t("users.mod.notesUnsaved") : savedNotes ? t("users.mod.notesSaved") : ""}
          </span>
        </div>
        <textarea
          value={notes}
          maxLength={5000}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t("users.dossier.notesPlaceholder")}
          className="h-24 w-full resize-y rounded-lg border border-admin-border/50 bg-black/30 p-2.5 font-mono text-[11px] text-admin-text outline-none transition-colors focus:border-admin-accent"
        />
        <button
          type="button"
          disabled={!notesDirty || notesBusy}
          onClick={() => void saveNotes()}
          className="w-full rounded-lg border border-admin-border bg-admin-card py-2 text-[10px] font-bold uppercase tracking-wider text-admin-text-dim transition-colors hover:border-admin-primary/40 hover:text-admin-text disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          {t("users.dossier.saveNotes")}
        </button>
      </div>

      {dialog === "ban" ? (
        <ActionModal
          title={t("users.mod.banTitle", { nickname: user.nickname })}
          description={t("users.mod.banDesc")}
          tone="error"
          confirmLabel={t("users.mod.confirmBan")}
          confirmDisabled={!reasonValid}
          loading={busy}
          onClose={() => setDialog(null)}
          onConfirm={() => void submitBan()}
        >
          <FieldLabel>{t("users.mod.duration")}</FieldLabel>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {BAN_DURATIONS.map((d) => (
              <Chip key={d.key} active={banHours === d.hours} tone="error" onClick={() => setBanHours(d.hours)}>
                {t(`users.mod.duration.${d.key}` as Parameters<typeof t>[0])}
              </Chip>
            ))}
          </div>
          <ReasonField value={reason} onChange={setReason} placeholder={t("users.mod.reasonPlaceholder")} required />
        </ActionModal>
      ) : null}

      {dialog === "warn" ? (
        <ActionModal
          title={t("users.mod.warnTitle", { nickname: user.nickname })}
          description={t("users.mod.warnDesc")}
          tone="warning"
          confirmLabel={t("users.mod.confirmWarn")}
          confirmDisabled={!reasonValid}
          loading={busy}
          onClose={() => setDialog(null)}
          onConfirm={() => void submitWarn()}
        >
          <ReasonField value={reason} onChange={setReason} placeholder={t("users.mod.warnReasonPlaceholder")} required />
          <NotifyToggle checked={notify} onChange={setNotify} />
        </ActionModal>
      ) : null}

      {dialog === "exp" ? (
        <ActionModal
          title={t("users.mod.expTitle", { nickname: user.nickname })}
          description={t("users.mod.expDesc")}
          tone="accent"
          confirmLabel={t("users.mod.confirmExp", { amount: expAmount })}
          loading={busy}
          onClose={() => setDialog(null)}
          onConfirm={() => void submitExp()}
        >
          <FieldLabel>{t("users.mod.amount")}</FieldLabel>
          <div className="grid grid-cols-4 gap-1.5">
            {EXP_AMOUNTS.map((amount) => (
              <Chip key={amount} active={expAmount === amount} tone="accent" onClick={() => setExpAmount(amount)}>
                +{amount}
              </Chip>
            ))}
          </div>
          <ReasonField value={reason} onChange={setReason} placeholder={t("users.mod.reasonOptional")} />
          <NotifyToggle checked={notify} onChange={setNotify} />
        </ActionModal>
      ) : null}

      {dialog === "energy" ? (
        <ActionModal
          title={t("users.mod.energyTitle", { nickname: user.nickname })}
          description={t("users.mod.energyDesc", { value: state.energyPoints })}
          tone="primary"
          confirmLabel={t("users.mod.energy")}
          loading={busy}
          onClose={() => setDialog(null)}
          onConfirm={() => void submitEnergy()}
        >
          <NotifyToggle checked={notify} onChange={setNotify} />
        </ActionModal>
      ) : null}

      <ConfirmDialog
        open={dialog === "unban"}
        title={t("users.mod.unbanTitle", { nickname: user.nickname })}
        message={t("users.mod.unbanDesc")}
        confirmLabel={t("users.mod.unban")}
        variant="success"
        loading={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => void submitUnban()}
      />
      <ConfirmDialog
        open={dialog === "revoke"}
        title={isModerator ? t("users.mod.revokeModeratorTitle") : t("users.mod.revokeTitle")}
        message={t("users.mod.revokeDesc", { nickname: user.nickname })}
        confirmLabel={isModerator ? t("users.mod.revokeModerator") : t("users.mod.revokeAdmin")}
        variant="danger"
        loading={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => void submitRole("user")}
      />
      <ConfirmDialog
        open={dialog === "promote"}
        title={t("users.dossier.promoteTitle")}
        message={t("users.dossier.promoteDesc", { nickname: user.nickname })}
        confirmLabel={t("users.dossier.promoteConfirm")}
        variant="primary"
        loading={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => void submitRole("admin")}
      />
      <ConfirmDialog
        open={dialog === "promoteMod"}
        title={t("users.mod.makeModeratorTitle")}
        message={t("users.mod.makeModeratorDesc", { nickname: user.nickname })}
        confirmLabel={t("users.mod.makeModerator")}
        variant="primary"
        loading={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => void submitRole("moderator")}
      />
    </section>
  );
}

type Tone = "error" | "warning" | "success" | "primary" | "accent";

const TILE_TONES: Record<Tone, string> = {
  error: "border-admin-error/30 bg-admin-error/5 text-admin-error hover:bg-admin-error/15",
  warning: "border-admin-warning/30 bg-admin-warning/5 text-admin-warning hover:bg-admin-warning/15",
  success: "border-admin-success/30 bg-admin-success/5 text-admin-success hover:bg-admin-success/15",
  primary: "border-admin-primary/30 bg-admin-primary/5 text-admin-primary hover:bg-admin-primary/15",
  accent: "border-admin-accent/30 bg-admin-accent/5 text-admin-accent hover:bg-admin-accent/15",
};

const CONFIRM_TONES: Record<Tone, string> = {
  error: "bg-admin-error text-white border-admin-error/50 hover:bg-admin-error/90",
  warning: "bg-admin-warning text-admin-bg border-admin-warning/50 hover:bg-admin-warning/90",
  success: "bg-admin-success text-admin-bg border-admin-success/50 hover:bg-admin-success/90",
  primary: "bg-admin-primary text-admin-bg border-admin-primary/50 hover:bg-admin-primary/90",
  accent: "bg-admin-accent text-admin-bg border-admin-accent/50 hover:bg-admin-accent/90",
};

function ActionTile({
  icon,
  label,
  hint,
  tone,
  disabled,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  tone: Tone;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`group flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all duration-200 hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-35 cursor-pointer ${TILE_TONES[tone]}`}
    >
      <span className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wide">
        <span className="transition-transform duration-200 group-hover:scale-110">{icon}</span>
        {label}
      </span>
      <span className="text-[10px] font-medium text-admin-text-dim">{hint}</span>
    </button>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  return <p className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">{children}</p>;
}

function Chip({
  active,
  tone,
  onClick,
  children,
}: {
  active: boolean;
  tone: Tone;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border py-2 text-[10px] font-bold transition-colors cursor-pointer ${
        active ? TILE_TONES[tone] : "border-admin-border bg-admin-bg/40 text-admin-text-dim hover:text-admin-text"
      }`}
    >
      {children}
    </button>
  );
}

function ReasonField({
  value,
  onChange,
  placeholder,
  required,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  required?: boolean;
}) {
  const { t } = useAdminT();
  const tooShort = required && value.trim().length > 0 && value.trim().length < 3;
  return (
    <div className="space-y-1.5">
      <FieldLabel>
        {t("users.mod.reason")}
        {!required ? <span className="ml-1 font-normal lowercase text-admin-text-dim/60">({t("common.optional")})</span> : null}
      </FieldLabel>
      <textarea
        autoFocus
        rows={3}
        maxLength={1000}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full resize-none rounded-lg border border-admin-border bg-black/30 p-3 text-xs text-admin-text outline-none transition-colors focus:border-admin-primary placeholder:text-admin-text-dim/40"
      />
      {tooShort ? <p className="text-[10px] text-admin-error">{t("users.mod.reasonRequired")}</p> : null}
    </div>
  );
}

function NotifyToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useAdminT();
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-[11px] text-admin-text">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-admin-border accent-admin-primary"
      />
      {t("users.mod.notifyUser")}
    </label>
  );
}

function ActionModal({
  title,
  description,
  tone,
  confirmLabel,
  confirmDisabled,
  loading,
  onClose,
  onConfirm,
  children,
}: {
  title: string;
  description: string;
  tone: Tone;
  confirmLabel: string;
  confirmDisabled?: boolean;
  loading: boolean;
  onClose: () => void;
  onConfirm: () => void;
  children: ReactNode;
}) {
  const { t } = useAdminT();
  return createPortal(
    <div className="fixed inset-0 z-[9995] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label={t("common.cancel")}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm admin-overlay-in"
        onClick={loading ? undefined : onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-admin-border bg-admin-panel shadow-[var(--shadow-admin-lg)] admin-dialog-in"
      >
        <div className={`h-0.5 w-full ${CONFIRM_TONES[tone].split(" ")[0]}`} />
        <div className="space-y-4 p-6">
          <div className="space-y-1.5">
            <h3 className="text-lg font-semibold tracking-tight text-admin-text">{title}</h3>
            <p className="text-sm leading-relaxed text-admin-text-dim">{description}</p>
          </div>
          {children}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="rounded-xl border border-admin-border px-4 py-2.5 text-sm font-semibold text-admin-text-dim transition-colors hover:bg-admin-card hover:text-admin-text disabled:opacity-50 cursor-pointer"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              disabled={loading || confirmDisabled}
              onClick={onConfirm}
              className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${CONFIRM_TONES[tone]}`}
            >
              {loading ? t("common.processing") : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
