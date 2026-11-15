import { useCallback, useEffect, useMemo, useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { Bell, CalendarClock, Copy, Loader2, Radio, RefreshCw, Send, Users, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AdminBadge, AdminButton, AdminCard, AdminPageHeader, AdminPageShell } from "../../components/admin";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import type { AdminMessages } from "../../i18n/translations";

type Priority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
type CampaignStatus = "scheduled" | "sending" | "sent" | "cancelled" | "failed";
type Subscription = "any" | "subscribed" | "free";

const TYPES = [
  "SYSTEM_DIRECTIVE",
  "SECURITY_ALERT",
  "ACHIEVEMENT",
  "NEURAL_UPDATE",
  "QUEST_REMINDER",
  "ENERGY_FILLED",
  "DAILY_MOTIVATION",
  "STREAK_MILESTONE",
  "LEVEL_UP",
] as const;
type NotificationType = (typeof TYPES)[number];

const SUGGESTED_ACTION_URL: Record<NotificationType, string> = {
  SYSTEM_DIRECTIVE: "/notifications",
  SECURITY_ALERT: "/notifications",
  ACHIEVEMENT: "/notifications",
  NEURAL_UPDATE: "/notifications",
  QUEST_REMINDER: "/quests",
  ENERGY_FILLED: "/quests",
  DAILY_MOTIVATION: "/quests",
  STREAK_MILESTONE: "/quests",
  LEVEL_UP: "/quests",
};

const PSYCHOTYPES = ["STALKER", "WARRIOR", "SHAMAN", "ARCHITECT", "SPARK", "ANOMALY", "PENDING"] as const;
const LANGUAGES = ["en", "ka", "ru", "ja"] as const;

type Segment = {
  psychotypes: string[];
  languages: string[];
  countries: string[];
  subscription: Subscription;
  minLevel?: number;
  maxLevel?: number;
  activeWithinDays?: number;
};

type Preview = {
  total: number;
  pushReachable: number;
  sample: Array<{ _id: string; nickname?: string; psychotype?: string; currentLevel?: number; language?: string; isSubscribed?: boolean }>;
};

type Campaign = {
  _id: string;
  title: string;
  content: string;
  type: NotificationType;
  priority: Priority;
  action_url: string;
  segment: Segment;
  status: CampaignStatus;
  scheduled_for: string;
  started_at?: string;
  finished_at?: string;
  created_by?: { nickname?: string } | null;
  cancelled_by?: { nickname?: string } | null;
  stats: { targeted: number; notificationsCreated: number; pushSent: number; pushFailed: number; usersWithoutToken: number };
  opened: number;
  error?: string;
};

type CampaignList = { total: number; page: number; pages: number; upcoming: number; data: Campaign[] };

const EMPTY_SEGMENT: Segment = { psychotypes: [], languages: [], countries: [], subscription: "any" };
const tk = (key: string) => key as keyof AdminMessages;
const STATUS_TONE: Record<CampaignStatus, "info" | "warning" | "success" | "default" | "error"> = {
  scheduled: "info",
  sending: "warning",
  sent: "success",
  cancelled: "default",
  failed: "error",
};

const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
const numOrUndef = (v: string) => (v.trim() === "" ? undefined : Math.max(0, Math.floor(Number(v)) || 0));

function localInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export type BroadcastSection = "compose" | "history" | "both";

export type BroadcastWorkspaceProps = {
  section?: BroadcastSection;
  /** When true, omit page shell (nested under Lifecycle). */
  embedded?: boolean;
  onOpenCompose?: () => void;
};

export function BroadcastWorkspace({
  section = "both",
  embedded = false,
  onOpenCompose,
}: BroadcastWorkspaceProps) {
  const { t } = useAdminT();
  const showCompose = section !== "history";
  const showHistory = section !== "compose";

  const [title, setTitle] = useState(() => t("broadcast.defaultTitle"));
  const [content, setContent] = useState("");
  const [priority, setPriority] = useState<Priority>("HIGH");
  const [type, setType] = useState<NotificationType>("SYSTEM_DIRECTIVE");
  const [actionUrl, setActionUrl] = useState(SUGGESTED_ACTION_URL.SYSTEM_DIRECTIVE);
  const [segment, setSegment] = useState<Segment>(EMPTY_SEGMENT);
  const [countriesText, setCountriesText] = useState("");
  const [schedule, setSchedule] = useState<"now" | "later">("now");
  const [scheduledFor, setScheduledFor] = useState(() => localInputValue(new Date(Date.now() + 3_600_000)));

  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);

  const [history, setHistory] = useState<CampaignList | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyPage, setHistoryPage] = useState(1);
  const [cancelId, setCancelId] = useState<string | null>(null);

  const effectiveSegment = useMemo<Segment>(
    () => ({
      ...segment,
      countries: countriesText
        .split(/[\s,]+/)
        .map((c) => c.trim().toUpperCase())
        .filter((c) => /^[A-Z]{2}$/.test(c)),
    }),
    [segment, countriesText],
  );
  const segmentKey = JSON.stringify(effectiveSegment);

  useEffect(() => {
    if (!showCompose) return;
    let cancelled = false;
    setPreviewLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await axiosAuth.post<{ data: Preview }>("/api/v1/notification/campaigns/preview", {
          segment: JSON.parse(segmentKey) as Segment,
        });
        if (!cancelled) setPreview(res.data.data);
      } catch (err) {
        if (!cancelled) {
          setPreview(null);
          toast.error(adminErrorMessage(err, t("ops.loadFailed")));
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [segmentKey, t, showCompose]);

  const loadHistory = useCallback(async (silent = false) => {
    setHistoryLoading(true);
    try {
      const res = await axiosAuth.get<CampaignList>("/api/v1/notification/campaigns", {
        params: { page: historyPage, limit: 15 },
        silent,
      });
      setHistory(res.data);
    } catch (err) {
      toast.error(adminErrorMessage(err, t("ops.loadFailed")));
    } finally {
      setHistoryLoading(false);
    }
  }, [historyPage, t]);

  useEffect(() => {
    if (!showHistory) return;
    void loadHistory();
  }, [loadHistory, showHistory]);

  useEffect(() => {
    if (!history?.data.some((c) => c.status === "sending")) return;
    const timer = window.setInterval(() => void loadHistory(true), 4000);
    return () => window.clearInterval(timer);
  }, [history, loadHistory]);

  const scheduledDate = schedule === "later" ? new Date(scheduledFor) : null;
  const scheduleInvalid = schedule === "later" && (!scheduledDate || Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() < Date.now());
  const canSend = content.trim().length >= 3 && title.trim().length > 0 && !scheduleInvalid && (preview?.total ?? 0) > 0;

  const audienceSummary = useMemo(() => {
    const parts: string[] = [];
    if (effectiveSegment.psychotypes.length) parts.push(effectiveSegment.psychotypes.join(", "));
    if (effectiveSegment.languages.length) parts.push(effectiveSegment.languages.map((l) => l.toUpperCase()).join("/"));
    if (effectiveSegment.countries.length) parts.push(effectiveSegment.countries.join(", "));
    if (effectiveSegment.subscription !== "any") parts.push(t(tk(`broadcast.campaign.sub.${effectiveSegment.subscription}`)));
    if (effectiveSegment.minLevel !== undefined || effectiveSegment.maxLevel !== undefined) {
      parts.push(`L${effectiveSegment.minLevel ?? 0}–${effectiveSegment.maxLevel ?? "∞"}`);
    }
    if (effectiveSegment.activeWithinDays) parts.push(t("broadcast.campaign.activeShort", { days: effectiveSegment.activeWithinDays }));
    return parts.length ? parts.join(" · ") : t("broadcast.audienceAll");
  }, [effectiveSegment, t]);

  const submit = async () => {
    setSending(true);
    try {
      const res = await axiosAuth.post<{ data: { sendNow: boolean } }>("/api/v1/notification/campaigns", {
        title: title.trim(),
        content: content.trim(),
        type,
        priority,
        actionUrl: actionUrl.trim() || "/notifications",
        segment: effectiveSegment,
        scheduledFor: scheduledDate ? scheduledDate.toISOString() : undefined,
      });
      toast.success(res.data.data.sendNow ? t("broadcast.campaign.toast.sending") : t("broadcast.campaign.toast.scheduled"));
      setContent("");
      setConfirmOpen(false);
      setHistoryPage(1);
      void loadHistory();
    } catch (err) {
      toast.error(t("broadcast.failed"), { description: adminErrorMessage(err, t("broadcast.failed")) });
    } finally {
      setSending(false);
    }
  };

  const cancelCampaign = async () => {
    if (!cancelId) return;
    setSending(true);
    try {
      await axiosAuth.post(`/api/v1/notification/campaigns/${cancelId}/cancel`);
      toast.success(t("broadcast.campaign.toast.cancelled"));
      setCancelId(null);
      void loadHistory();
    } catch (err) {
      toast.error(t("ops.toast.failed"), { description: adminErrorMessage(err, t("ops.loadFailed")) });
    } finally {
      setSending(false);
    }
  };

  const duplicate = (c: Campaign) => {
    setTitle(c.title);
    setContent(c.content);
    setType(c.type);
    setPriority(c.priority);
    setActionUrl(c.action_url);
    setSegment({ ...EMPTY_SEGMENT, ...c.segment, countries: [] });
    setCountriesText((c.segment.countries ?? []).join(", "));
    setSchedule("now");
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast.message(t("broadcast.campaign.toast.duplicated"));
    onOpenCompose?.();
  };

  const inputCls =
    "w-full rounded-lg border border-admin-border bg-admin-bg/80 px-3 py-2.5 text-sm text-admin-text outline-none focus:border-admin-primary";
  const labelCls = "text-[11px] font-semibold uppercase tracking-wide text-admin-text-dim";

  const body = (
    <>
      {showCompose ? (
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <AdminCard className="space-y-5 xl:col-span-7">
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-admin-text">
              <Users className="h-4 w-4 text-admin-primary" />
              {t("broadcast.campaign.audience")}
            </h3>

            <div className="space-y-1.5">
              <span className={labelCls}>{t("broadcast.psychotype")}</span>
              <div className="flex flex-wrap gap-1.5">
                {PSYCHOTYPES.map((p) => (
                  <Chip key={p} active={segment.psychotypes.includes(p)} onClick={() => setSegment((s) => ({ ...s, psychotypes: toggle(s.psychotypes, p) }))}>
                    {p}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <span className={labelCls}>{t("broadcast.campaign.language")}</span>
                <div className="flex flex-wrap gap-1.5">
                  {LANGUAGES.map((l) => (
                    <Chip key={l} active={segment.languages.includes(l)} onClick={() => setSegment((s) => ({ ...s, languages: toggle(s.languages, l) }))}>
                      {l.toUpperCase()}
                    </Chip>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <span className={labelCls}>{t("broadcast.campaign.subscription")}</span>
                <div className="flex flex-wrap gap-1.5">
                  {(["any", "subscribed", "free"] as Subscription[]).map((s) => (
                    <Chip key={s} active={segment.subscription === s} onClick={() => setSegment((prev) => ({ ...prev, subscription: s }))}>
                      {t(tk(`broadcast.campaign.sub.${s}`))}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <label className="space-y-1">
                <span className={labelCls}>{t("broadcast.campaign.minLevel")}</span>
                <input
                  type="number"
                  min={0}
                  value={segment.minLevel ?? ""}
                  onChange={(e) => setSegment((s) => ({ ...s, minLevel: numOrUndef(e.target.value) }))}
                  className={inputCls}
                />
              </label>
              <label className="space-y-1">
                <span className={labelCls}>{t("broadcast.campaign.maxLevel")}</span>
                <input
                  type="number"
                  min={0}
                  value={segment.maxLevel ?? ""}
                  onChange={(e) => setSegment((s) => ({ ...s, maxLevel: numOrUndef(e.target.value) }))}
                  className={inputCls}
                />
              </label>
              <label className="space-y-1">
                <span className={labelCls}>{t("broadcast.campaign.activeWithin")}</span>
                <select
                  value={segment.activeWithinDays ?? ""}
                  onChange={(e) => setSegment((s) => ({ ...s, activeWithinDays: e.target.value ? Number(e.target.value) : undefined }))}
                  className={inputCls}
                >
                  <option value="">{t("broadcast.campaign.anyTime")}</option>
                  {[3, 7, 14, 30, 90].map((d) => (
                    <option key={d} value={d}>
                      {t("broadcast.campaign.lastDays", { days: d })}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className={labelCls}>{t("broadcast.campaign.countries")}</span>
                <input value={countriesText} onChange={(e) => setCountriesText(e.target.value)} placeholder="GE, US" className={inputCls} />
              </label>
            </div>
          </section>

          <section className="space-y-3 border-t border-admin-border/60 pt-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-admin-text">
              <Bell className="h-4 w-4 text-admin-primary" />
              {t("broadcast.campaign.message")}
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <label className="space-y-1">
                <span className={labelCls}>{t("broadcast.type")}</span>
                <select
                  value={type}
                  onChange={(e) => {
                    const next = e.target.value as NotificationType;
                    setType(next);
                    setActionUrl(SUGGESTED_ACTION_URL[next]);
                  }}
                  className={inputCls}
                >
                  {TYPES.map((ty) => (
                    <option key={ty} value={ty}>
                      {ty}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className={labelCls}>{t("broadcast.priority")}</span>
                <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className={inputCls}>
                  {(["LOW", "MEDIUM", "HIGH", "CRITICAL"] as Priority[]).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className={labelCls}>{t("broadcast.actionUrl")}</span>
                <input value={actionUrl} onChange={(e) => setActionUrl(e.target.value)} placeholder={SUGGESTED_ACTION_URL[type]} className={inputCls} />
              </label>
            </div>
            <label className="block space-y-1">
              <span className={labelCls}>{t("broadcast.titleLabel")}</span>
              <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
            </label>
            <label className="block space-y-1">
              <span className="flex items-center justify-between">
                <span className={labelCls}>{t("broadcast.messageContent")}</span>
                <span className="font-mono text-[10px] text-admin-text-muted">{content.length}/1000</span>
              </span>
              <textarea
                rows={4}
                maxLength={1000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={t("broadcast.messagePlaceholder")}
                className={`${inputCls} resize-none`}
              />
            </label>
          </section>

          <section className="space-y-3 border-t border-admin-border/60 pt-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-admin-text">
              <CalendarClock className="h-4 w-4 text-admin-primary" />
              {t("broadcast.campaign.when")}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <Chip active={schedule === "now"} onClick={() => setSchedule("now")}>
                {t("broadcast.campaign.sendNow")}
              </Chip>
              <Chip active={schedule === "later"} onClick={() => setSchedule("later")}>
                {t("broadcast.campaign.scheduleLater")}
              </Chip>
              {schedule === "later" ? (
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  min={localInputValue(new Date())}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className={`${inputCls} w-auto`}
                />
              ) : null}
            </div>
            {scheduleInvalid ? <p className="text-[11px] text-admin-error">{t("broadcast.campaign.scheduleInvalid")}</p> : null}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-border/60 pt-5">
            <p className="text-[11px] text-admin-text-dim">
              {preview && !previewLoading
                ? t("broadcast.campaign.willReach", { total: preview.total, push: preview.pushReachable })
                : t("broadcast.campaign.counting")}
            </p>
            <AdminButton variant="oracle" disabled={!canSend || sending} onClick={() => setConfirmOpen(true)}>
              {schedule === "later" ? <CalendarClock className="h-4 w-4" /> : <Send className="h-4 w-4" />}
              {schedule === "later" ? t("broadcast.campaign.schedule") : t("broadcast.send")}
            </AdminButton>
          </div>
        </AdminCard>

        <div className="space-y-4 xl:sticky xl:top-4 xl:col-span-5">
          <AdminCard className="space-y-3">
            <p className={labelCls}>{t("broadcast.campaign.estimate")}</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-admin-border/60 bg-admin-bg/40 p-3">
                <p className="text-[10px] uppercase tracking-wide text-admin-text-muted">{t("broadcast.result.targeted")}</p>
                <p className="mt-1 flex items-center gap-2 text-2xl font-black text-admin-primary">
                  {previewLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : (preview?.total ?? 0).toLocaleString()}
                </p>
              </div>
              <div className="rounded-xl border border-admin-border/60 bg-admin-bg/40 p-3">
                <p className="text-[10px] uppercase tracking-wide text-admin-text-muted">{t("broadcast.campaign.pushReachable")}</p>
                <p className="mt-1 text-2xl font-black text-admin-text">
                  {previewLoading ? "…" : (preview?.pushReachable ?? 0).toLocaleString()}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-admin-text-dim">{audienceSummary}</p>
            {preview?.sample.length ? (
              <div className="flex flex-wrap gap-1.5">
                {preview.sample.map((u) => (
                  <span key={u._id} className="rounded-full border border-admin-border/60 bg-admin-bg/40 px-2 py-0.5 text-[10px] text-admin-text-dim">
                    {u.nickname ?? "—"} · L{u.currentLevel ?? 0} · {u.psychotype ?? "—"}
                  </span>
                ))}
              </div>
            ) : null}
          </AdminCard>

          <AdminCard className="space-y-3">
            <p className={labelCls}>{t("broadcast.campaign.devicePreview")}</p>
            <div className="mx-auto w-full max-w-[320px] rounded-[28px] border border-admin-border bg-gradient-to-b from-[#0C4A41] to-[#081B14] p-3 shadow-[var(--shadow-admin-lg)]">
              <div className="mb-3 flex items-center justify-between px-2 pt-1 text-[10px] font-semibold text-white/70">
                <span>{format(scheduledDate && !scheduleInvalid ? scheduledDate : new Date(), "HH:mm")}</span>
                <span>●●● 5G</span>
              </div>
              <div className="rounded-2xl bg-white/12 p-3 backdrop-blur">
                <div className="flex items-center gap-2">
                  <img src="/logo-icon.png" alt="" className="h-5 w-5 rounded-md" />
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-white/70">GzaMe</span>
                  <span className="ml-auto text-[10px] text-white/50">{t("broadcast.campaign.now")}</span>
                </div>
                <p className="mt-1.5 text-[13px] font-semibold text-white">{title.trim() || "GzaMe"}</p>
                <p className="mt-0.5 line-clamp-4 whitespace-pre-wrap text-[12px] leading-snug text-white/85">
                  {content.trim() || t("broadcast.messagePlaceholder")}
                </p>
              </div>
              <p className="mt-3 text-center font-mono text-[10px] text-white/45">→ {actionUrl || "/notifications"}</p>
            </div>
          </AdminCard>
        </div>
      </div>
      ) : null}

      {showHistory ? (
      <AdminCard padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-admin-border/60 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-admin-text">
              {embedded ? t("lifecycle.history") : t("broadcast.campaign.history")}
            </h3>
            <p className="text-[11px] text-admin-text-dim">
              {t("broadcast.campaign.upcoming", { count: history?.upcoming ?? 0 })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {embedded && onOpenCompose ? (
              <AdminButton size="sm" variant="secondary" onClick={onOpenCompose}>
                <Send className="h-3.5 w-3.5" />
                {t("lifecycle.compose")}
              </AdminButton>
            ) : null}
            <AdminButton size="sm" variant="secondary" onClick={() => void loadHistory()} disabled={historyLoading}>
              <RefreshCw className={`h-3.5 w-3.5 ${historyLoading ? "animate-spin" : ""}`} />
              {t("audit.refresh")}
            </AdminButton>
          </div>
        </div>
        {historyLoading && !history ? (
          <div className="flex justify-center p-10 text-admin-text-dim">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : !history?.data.length ? (
          <p className="p-10 text-center text-sm text-admin-text-dim">
            {embedded ? t("lifecycle.noHistory") : t("broadcast.campaign.empty")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-admin-bg/40 text-[10px] uppercase tracking-wide text-admin-text-muted">
                <tr>
                  <th className="px-4 py-2.5">{t("broadcast.campaign.col.campaign")}</th>
                  <th className="px-4 py-2.5">{t("broadcast.campaign.col.when")}</th>
                  <th className="px-4 py-2.5 text-right">{t("broadcast.result.targeted")}</th>
                  <th className="px-4 py-2.5 text-right">{t("broadcast.campaign.col.push")}</th>
                  <th className="px-4 py-2.5 text-right">{t("broadcast.campaign.col.opened")}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-border/50">
                {history.data.map((c) => {
                  const openRate = c.stats.notificationsCreated ? Math.round((c.opened / c.stats.notificationsCreated) * 100) : 0;
                  return (
                    <tr key={c._id} className="align-top hover:bg-admin-elevated/40">
                      <td className="max-w-[340px] px-4 py-3">
                        <div className="flex items-center gap-2">
                          <AdminBadge tone={STATUS_TONE[c.status]}>{t(tk(`broadcast.campaign.status.${c.status}`))}</AdminBadge>
                          <span className="truncate font-semibold text-admin-text">{c.title}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-admin-text-dim">{c.content}</p>
                        <p className="mt-1 font-mono text-[10px] text-admin-text-muted">
                          {c.created_by?.nickname ?? "—"}
                          {c.segment.psychotypes.length ? ` · ${c.segment.psychotypes.join(",")}` : ""}
                          {c.segment.languages.length ? ` · ${c.segment.languages.join("/").toUpperCase()}` : ""}
                          {c.segment.countries.length ? ` · ${c.segment.countries.join(",")}` : ""}
                          {c.segment.subscription !== "any" ? ` · ${c.segment.subscription}` : ""}
                        </p>
                        {c.error ? <p className="mt-1 text-[10px] text-admin-error">{c.error}</p> : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-admin-text-dim">
                        <p>{format(new Date(c.scheduled_for), "dd MMM yyyy · HH:mm")}</p>
                        <p className="text-[10px] text-admin-text-muted">
                          {formatDistanceToNow(new Date(c.scheduled_for), { addSuffix: true })}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-admin-text">{c.stats.targeted.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-mono text-admin-text-dim">
                        {c.stats.pushSent}
                        <span className="text-admin-text-muted"> / {c.stats.pushFailed}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-admin-text">
                        {c.opened}
                        <span className="ml-1 text-admin-text-muted">({openRate}%)</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          <AdminButton size="sm" variant="ghost" onClick={() => duplicate(c)} title={t("broadcast.campaign.duplicate")}>
                            <Copy className="h-3.5 w-3.5" />
                          </AdminButton>
                          {c.status === "scheduled" ? (
                            <AdminButton size="sm" variant="danger" onClick={() => setCancelId(c._id)}>
                              <XCircle className="h-3.5 w-3.5" />
                              {t("broadcast.campaign.cancel")}
                            </AdminButton>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {history && history.pages > 1 ? (
          <div className="flex items-center justify-end gap-2 border-t border-admin-border/60 px-4 py-3 text-[11px] text-admin-text-dim">
            <AdminButton size="sm" variant="secondary" disabled={historyPage <= 1} onClick={() => setHistoryPage((p) => p - 1)}>
              {t("common.previous")}
            </AdminButton>
            <span className="font-mono">{t("common.page", { current: historyPage, total: history.pages })}</span>
            <AdminButton size="sm" variant="secondary" disabled={historyPage >= history.pages} onClick={() => setHistoryPage((p) => p + 1)}>
              {t("common.next")}
            </AdminButton>
          </div>
        ) : null}
      </AdminCard>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        title={schedule === "later" ? t("broadcast.campaign.confirmScheduleTitle") : t("broadcast.confirmTitle")}
        message={t("broadcast.campaign.confirmDesc", {
          total: preview?.total ?? 0,
          audience: audienceSummary,
          when: scheduledDate && !scheduleInvalid ? format(scheduledDate, "dd MMM yyyy · HH:mm") : t("broadcast.campaign.now"),
          title: title.trim() || "GzaMe",
        })}
        confirmLabel={schedule === "later" ? t("broadcast.campaign.schedule") : t("broadcast.send")}
        variant="danger"
        loading={sending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void submit()}
      />
      <ConfirmDialog
        open={cancelId !== null}
        title={t("broadcast.campaign.cancelTitle")}
        message={t("broadcast.campaign.cancelDesc")}
        confirmLabel={t("broadcast.campaign.cancel")}
        variant="danger"
        loading={sending}
        onCancel={() => setCancelId(null)}
        onConfirm={() => void cancelCampaign()}
      />
    </>
  );

  if (embedded) {
    return <div className="space-y-6">{body}</div>;
  }

  return (
    <AdminPageShell className="space-y-6">
      <AdminPageHeader
        title={t("pages.broadcast.title")}
        description={t("broadcast.campaign.subtitle")}
        icon={<Radio className="h-5 w-5" />}
      />
      {body}
    </AdminPageShell>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
        active ? "border-admin-primary bg-admin-primary/15 text-admin-primary" : "border-admin-border text-admin-text-dim hover:text-admin-text"
      }`}
    >
      {children}
    </button>
  );
}
