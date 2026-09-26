import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import axiosAuth from "../../helper/axios";
import ButtonCloseDrawer from "../ui/button-close-drawer";
import { ButtonComponent } from "../form/button";
import { AdminDateField } from "../ui/admin-date-field";
import { useAdminT } from "../../store/locale/locale";
import type { BookingHealthWeekly } from "../../types/specialist/booking-health";

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
const DAY_LABELS: Record<number, string> = {
  0: "Sun",
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
};

type BlockedRange = { start: string; end: string; reason?: string };

type Props = {
  specialistId: string;
  specialistName: string;
  initialWeekly: BookingHealthWeekly[];
  initialTimezone: string;
  initialRestMinutes: number;
  initialMinNoticeHours: number;
  initialBlockedRanges: BlockedRange[];
  onClose: () => void;
  onSaved: () => void;
};

function defaultWeekly(): BookingHealthWeekly[] {
  return [1, 2, 3, 4, 5, 6, 0].map((day) => ({
    day,
    enabled: day >= 1 && day <= 5,
    start: day >= 1 && day <= 5 ? "09:00" : "10:00",
    end: day >= 1 && day <= 5 ? "18:00" : "14:00",
  }));
}

function mergeWeekly(initial: BookingHealthWeekly[]): BookingHealthWeekly[] {
  const map = new Map(initial.map((w) => [w.day, w]));
  return defaultWeekly().map((d) => {
    const hit = map.get(d.day);
    return hit
      ? {
          day: hit.day,
          enabled: hit.enabled,
          start: hit.start || d.start,
          end: hit.end || d.end,
        }
      : d;
  });
}

function toDateInput(iso: string): string {
  try {
    return iso.slice(0, 10);
  } catch {
    return "";
  }
}

function formatNowInZone(tz: string, now: Date): string | null {
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: tz.trim() || "UTC",
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(now);
  } catch {
    return null;
  }
}

export function SpecialistAvailabilityEditor({
  specialistId,
  specialistName,
  initialWeekly,
  initialTimezone,
  initialRestMinutes,
  initialMinNoticeHours,
  initialBlockedRanges,
  onClose,
  onSaved,
}: Props) {
  const { t } = useAdminT();
  const [timezone, setTimezone] = useState(initialTimezone || "Asia/Tbilisi");
  const [restMinutes, setRestMinutes] = useState(
    Number.isFinite(initialRestMinutes) ? initialRestMinutes : 15,
  );
  const [minNoticeHours, setMinNoticeHours] = useState(initialMinNoticeHours || 24);
  const [weekly, setWeekly] = useState(() => mergeWeekly(initialWeekly ?? []));
  const [blocked, setBlocked] = useState<BlockedRange[]>(
    () =>
      (initialBlockedRanges ?? []).map((b) => ({
        start: toDateInput(b.start),
        end: toDateInput(b.end),
        reason: b.reason,
      })),
  );
  const [blockStart, setBlockStart] = useState("");
  const [blockEnd, setBlockEnd] = useState("");
  const [blockReason, setBlockReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [nowTick, setNowTick] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const localNow = useMemo(() => formatNowInZone(timezone, nowTick), [timezone, nowTick]);

  const commonZones = useMemo(
    () => [
      "Asia/Tbilisi",
      "UTC",
      "Europe/London",
      "Europe/Berlin",
      "Europe/Moscow",
      "Europe/Istanbul",
      "Asia/Dubai",
      "America/New_York",
    ],
    [],
  );

  const updateDay = (day: number, patch: Partial<BookingHealthWeekly>) => {
    setWeekly((prev) => prev.map((w) => (w.day === day ? { ...w, ...patch } : w)));
  };

  const addBlock = () => {
    if (!blockStart || !blockEnd) {
      toast.error(t("bookingHealth.blockDatesRequired"));
      return;
    }
    if (blockEnd < blockStart) {
      toast.error(t("bookingHealth.blockOrder"));
      return;
    }
    setBlocked((prev) => [
      ...prev,
      { start: blockStart, end: blockEnd, reason: blockReason.trim() || undefined },
    ]);
    setBlockStart("");
    setBlockEnd("");
    setBlockReason("");
  };

  const save = async () => {
    setSaving(true);
    const id = toast.loading(t("common.processing"));
    try {
      await axiosAuth.patch(`/api/v1/specialists/${specialistId}`, {
        booking_availability: {
          timezone: timezone.trim() || "Asia/Tbilisi",
          rest_minutes: Math.min(120, Math.max(0, Number(restMinutes) || 0)),
          min_notice_hours: Number(minNoticeHours) || 24,
          weekly: weekly.map((w) => ({
            day: w.day,
            enabled: w.enabled,
            start: w.start,
            end: w.end,
          })),
        },
        booking_blocked_ranges: blocked.map((b) => ({
          start: `${b.start}T00:00:00.000Z`,
          end: `${b.end}T23:59:59.999Z`,
          reason: b.reason,
        })),
      });
      toast.success(t("bookingHealth.saved"), { id });
      onSaved();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : t("common.actionFailed");
      toast.error(msg ?? t("common.actionFailed"), { id });
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9990] flex justify-end">
      <button type="button" className="absolute inset-0 bg-black/60" onClick={onClose} aria-label="Close" />
      <div className="relative flex h-full w-full max-w-lg flex-col border-l border-admin-border bg-admin-panel shadow-2xl admin-drawer-in">
        <div className="flex items-start justify-between border-b border-admin-border/50 p-5">
          <div>
            <h2 className="text-lg font-black text-admin-text">{t("bookingHealth.editorTitle")}</h2>
            <p className="text-sm text-admin-text-dim">{specialistName}</p>
          </div>
          <ButtonCloseDrawer onClose={onClose} />
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-admin-text-muted">
              {t("bookingHealth.settings")}
            </h3>
            <label className="block space-y-1">
              <span className="text-xs text-admin-text-dim">{t("bookingHealth.timezone")}</span>
              <input
                list="admin-tz-list"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-admin-border bg-admin-card px-3 py-2 text-sm text-admin-text"
              />
              <datalist id="admin-tz-list">
                {commonZones.map((z) => (
                  <option key={z} value={z} />
                ))}
              </datalist>
            </label>
            <div
              className={`rounded-xl border px-3 py-2.5 ${
                localNow
                  ? "border-admin-primary/30 bg-admin-primary/10"
                  : "border-rose-500/30 bg-rose-500/10"
              }`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-dim">
                {t("bookingHealth.localNow")}
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-admin-text">
                {localNow ?? t("bookingHealth.localNowInvalid")}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-admin-text-dim">{t("bookingHealth.restMinutes")}</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  step={5}
                  value={restMinutes}
                  onChange={(e) => setRestMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-admin-border bg-admin-card px-3 py-2 text-sm text-admin-text"
                />
                <span className="text-[10px] leading-snug text-admin-text-muted">
                  {t("bookingHealth.restMinutesHint")}
                </span>
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-admin-text-dim">{t("bookingHealth.minNotice")}</span>
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={minNoticeHours}
                  onChange={(e) => setMinNoticeHours(Number(e.target.value))}
                  className="w-full rounded-xl border border-admin-border bg-admin-card px-3 py-2 text-sm text-admin-text"
                />
              </label>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-admin-text-muted">
              {t("bookingHealth.weekly")}
            </h3>
            {DAY_ORDER.map((day) => {
              const row = weekly.find((w) => w.day === day)!;
              return (
                <div
                  key={day}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-admin-border/70 bg-admin-card/40 px-3 py-2"
                >
                  <label className="flex items-center gap-2 min-w-[4.5rem]">
                    <input
                      type="checkbox"
                      checked={row.enabled}
                      onChange={(e) => updateDay(day, { enabled: e.target.checked })}
                    />
                    <span className="text-sm font-semibold text-admin-text">{DAY_LABELS[day]}</span>
                  </label>
                  <input
                    type="time"
                    disabled={!row.enabled}
                    value={row.start}
                    onChange={(e) => updateDay(day, { start: e.target.value })}
                    className="rounded-lg border border-admin-border bg-admin-panel px-2 py-1 text-xs text-admin-text disabled:opacity-40"
                  />
                  <span className="text-admin-text-muted text-xs">→</span>
                  <input
                    type="time"
                    disabled={!row.enabled}
                    value={row.end}
                    onChange={(e) => updateDay(day, { end: e.target.value })}
                    className="rounded-lg border border-admin-border bg-admin-panel px-2 py-1 text-xs text-admin-text disabled:opacity-40"
                  />
                </div>
              );
            })}
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-admin-text-muted">
              {t("bookingHealth.blocked")}
            </h3>
            {blocked.length === 0 ? (
              <p className="text-xs text-admin-text-muted">{t("bookingHealth.blockedEmpty")}</p>
            ) : (
              <ul className="space-y-1.5">
                {blocked.map((b, i) => (
                  <li
                    key={`${b.start}-${b.end}-${i}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-admin-border/60 px-3 py-2 text-xs"
                  >
                    <span className="text-admin-text">
                      {b.start} → {b.end}
                      {b.reason ? ` · ${b.reason}` : ""}
                    </span>
                    <button
                      type="button"
                      className="text-rose-300 hover:underline"
                      onClick={() => setBlocked((prev) => prev.filter((_, idx) => idx !== i))}
                    >
                      {t("bookingHealth.remove")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <AdminDateField
                label={t("bookingHealth.blockFrom")}
                value={blockStart}
                onChange={setBlockStart}
                max={blockEnd || undefined}
              />
              <AdminDateField
                label={t("bookingHealth.blockTo")}
                value={blockEnd}
                onChange={setBlockEnd}
                min={blockStart || undefined}
              />
            </div>
            <input
              type="text"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder={t("bookingHealth.blockReason")}
              className="w-full rounded-xl border border-admin-border bg-admin-card px-3 py-2 text-xs text-admin-text"
            />
            <button
              type="button"
              onClick={addBlock}
              className="rounded-xl border border-admin-border px-3 py-1.5 text-xs font-semibold text-admin-text-dim hover:text-admin-text"
            >
              {t("bookingHealth.addBlock")}
            </button>
          </section>
        </div>

        <div className="border-t border-admin-border/50 p-4">
          <ButtonComponent
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="w-full"
          >
            {t("bookingHealth.save")}
          </ButtonComponent>
        </div>
      </div>
    </div>,
    document.body,
  );
}
