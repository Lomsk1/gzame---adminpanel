import { useCallback, useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Flag, Loader2, MessageSquare, RefreshCw, ShieldAlert, Stethoscope, User, Users } from "lucide-react";
import { toast } from "sonner";
import { AdminBadge, AdminButton, AdminCard, AdminPageHeader, AdminPageShell } from "../../components/admin";
import { ReasonDialog } from "../../components/ui/reason-dialog";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import type { AdminMessages } from "../../i18n/translations";
import { useStaffRole } from "../../features/auth/role-access";

type TargetType = "user" | "room_message" | "direct_message" | "specialist";
type Status = "open" | "actioned" | "dismissed";
type Action = "dismiss" | "delete_content" | "warn" | "chat_block" | "ban";

type PersonRef = { _id: string; nickname?: string; email?: string; status?: string; role?: string } | null;

type ReportRow = {
  _id: string;
  target_type: TargetType;
  target_id: string;
  reason: string;
  details?: string;
  status: Status;
  snapshot: {
    content?: string;
    message_type?: string;
    attachment_url?: string;
    room_name?: string;
    nickname?: string;
    specialist_name?: string;
    message_created_at?: string;
  };
  reporter_id: PersonRef;
  subject_user_id: PersonRef;
  resolution_action?: Action;
  resolution_note?: string;
  content_deleted?: boolean;
  created_at: string;
  resolved_at?: string;
  open_reports_on_target?: number;
};

type ReportList = { total: number; page: number; pages: number; data: ReportRow[] };

type ReportDetail = {
  report: ReportRow & { resolved_by?: { nickname?: string } | null };
  contentExists: boolean;
  sameTarget: Array<{ _id: string; reason: string; details?: string; status: Status; created_at: string; reporter_id: PersonRef }>;
  subject: null | {
    status?: string;
    role?: string;
    warnings: number;
    chatBlocked: boolean;
    reports: Partial<Record<Status, number>>;
  };
};

type Overview = { open: Record<TargetType, number>; status: Record<Status, number> };

const TARGET_ICON: Record<TargetType, typeof User> = {
  user: User,
  room_message: Users,
  direct_message: MessageSquare,
  specialist: Stethoscope,
};

const BAN_DURATIONS: Array<{ key: string; hours: number | null }> = [
  { key: "24h", hours: 24 },
  { key: "7d", hours: 24 * 7 },
  { key: "30d", hours: 24 * 30 },
  { key: "permanent", hours: null },
];

const ago = (iso?: string) => (iso ? formatDistanceToNow(new Date(iso), { addSuffix: true }) : "—");
const tk = (key: string) => key as keyof AdminMessages;

export default function ModerationPage() {
  const { t } = useAdminT();
  const staffRole = useStaffRole();
  const [status, setStatus] = useState<Status>("open");
  const [targetType, setTargetType] = useState<TargetType | "">("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<ReportList | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReportDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [pending, setPending] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [alsoDelete, setAlsoDelete] = useState(true);
  const [banHours, setBanHours] = useState<number | null>(24 * 7);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [l, o] = await Promise.all([
        axiosAuth.get<ReportList & { status: string }>("/api/v1/moderation/admin/reports", {
          params: { status, targetType: targetType || undefined, page, limit: 30 },
        }),
        axiosAuth.get<{ data: Overview }>("/api/v1/moderation/admin/reports/overview"),
      ]);
      setList(l.data);
      setOverview(o.data.data);
    } catch (err) {
      toast.error(adminErrorMessage(err, t("ops.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [status, targetType, page, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const res = await axiosAuth.get<{ data: ReportDetail }>(`/api/v1/moderation/admin/reports/${id}`);
        setDetail(res.data.data);
      } catch (err) {
        toast.error(adminErrorMessage(err, t("ops.loadFailed")));
        setDetail(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  const resolve = async (note: string) => {
    if (!pending || !selectedId) return;
    setBusy(true);
    try {
      const res = await axiosAuth.post<{ data: { resolvedCount: number; contentDeleted: boolean } }>(
        `/api/v1/moderation/admin/reports/${selectedId}/resolve`,
        {
          action: pending,
          note,
          deleteContent: pending !== "dismiss" && pending !== "delete_content" ? alsoDelete : undefined,
          durationHours: pending === "ban" ? banHours ?? undefined : undefined,
        },
      );
      toast.success(t("moderation.toast.resolved", { count: res.data.data.resolvedCount }));
      setPending(null);
      await Promise.all([load(), loadDetail(selectedId)]);
    } catch (err) {
      toast.error(t("ops.toast.failed"), { description: adminErrorMessage(err, t("ops.loadFailed")) });
    } finally {
      setBusy(false);
    }
  };

  const openAction = (action: Action) => {
    setAlsoDelete(true);
    setBanHours(24 * 7);
    setPending(action);
  };

  const r = detail?.report;
  const isMessage = r?.target_type === "room_message" || r?.target_type === "direct_message";
  const subjectIsStaff = detail?.subject?.role === "admin" || detail?.subject?.role === "moderator";

  return (
    <AdminPageShell className="space-y-5">
      <AdminPageHeader
        title={t("moderation.title")}
        description={t("moderation.subtitle")}
        icon={<ShieldAlert className="h-5 w-5" />}
        actions={
          <AdminButton variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("audit.refresh")}
          </AdminButton>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(Object.keys(TARGET_ICON) as TargetType[]).map((type) => {
          const Icon = TARGET_ICON[type];
          const active = targetType === type;
          const count = overview?.open[type] ?? 0;
          return (
            <button
              key={type}
              type="button"
              onClick={() => {
                setTargetType(active ? "" : type);
                setPage(1);
              }}
              className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                active ? "border-admin-primary bg-admin-primary/10" : "border-admin-border bg-admin-card hover:border-admin-primary/40"
              }`}
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${count ? "bg-admin-warning/15 text-admin-warning" : "bg-admin-elevated text-admin-text-dim"}`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xl font-semibold text-admin-text">{count}</span>
                <span className="block truncate text-[11px] text-admin-text-dim">{t(tk(`moderation.target.${type}`))}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["open", "actioned", "dismissed"] as Status[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              setStatus(s);
              setPage(1);
              setSelectedId(null);
            }}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              status === s ? "border-admin-primary bg-admin-primary/15 text-admin-primary" : "border-admin-border text-admin-text-dim hover:text-admin-text"
            }`}
          >
            {t(tk(`moderation.status.${s}`))}
            <span className="ml-1.5 font-mono opacity-70">{overview?.status[s] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <AdminCard padding="none" className="overflow-hidden xl:col-span-7">
          {loading && !list ? (
            <div className="flex items-center justify-center p-12 text-admin-text-dim">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : !list?.data.length ? (
            <div className="p-12 text-center text-sm text-admin-text-dim">{t("moderation.empty")}</div>
          ) : (
            <ul className="divide-y divide-admin-border/60">
              {list.data.map((row) => {
                const Icon = TARGET_ICON[row.target_type];
                const selected = row._id === selectedId;
                return (
                  <li key={row._id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(selected ? null : row._id)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${selected ? "bg-admin-primary/8" : "hover:bg-admin-elevated/50"}`}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-admin-text-dim" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <AdminBadge tone={row.reason === "self_harm" || row.reason === "violence" ? "error" : "warning"}>
                            {t(tk(`moderation.reason.${row.reason}`))}
                          </AdminBadge>
                          <span className="text-xs font-semibold text-admin-text">
                            {row.subject_user_id?.nickname ?? row.snapshot.specialist_name ?? row.snapshot.nickname ?? "—"}
                          </span>
                          {(row.open_reports_on_target ?? 0) > 1 ? (
                            <AdminBadge tone="error">{t("moderation.reportsOnTarget", { count: row.open_reports_on_target ?? 0 })}</AdminBadge>
                          ) : null}
                          {row.resolution_action ? (
                            <AdminBadge tone="default">{t(tk(`moderation.action.${row.resolution_action}`))}</AdminBadge>
                          ) : null}
                        </div>
                        {row.snapshot.content ? (
                          <p className="line-clamp-2 text-[13px] text-admin-text-dim">“{row.snapshot.content}”</p>
                        ) : row.details ? (
                          <p className="line-clamp-2 text-[13px] text-admin-text-dim">{row.details}</p>
                        ) : null}
                        <p className="font-mono text-[10px] text-admin-text-muted">
                          {t("moderation.reportedBy", { name: row.reporter_id?.nickname ?? "—" })} · {ago(row.created_at)}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {list && list.pages > 1 ? (
            <div className="flex items-center justify-between border-t border-admin-border/60 px-4 py-3 text-[11px] text-admin-text-dim">
              <span className="font-mono">{t("audit.total", { count: list.total })}</span>
              <div className="flex items-center gap-2">
                <AdminButton size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  {t("common.previous")}
                </AdminButton>
                <span className="font-mono">{t("common.page", { current: page, total: list.pages })}</span>
                <AdminButton size="sm" variant="secondary" disabled={page >= list.pages} onClick={() => setPage((p) => p + 1)}>
                  {t("common.next")}
                </AdminButton>
              </div>
            </div>
          ) : null}
        </AdminCard>

        <AdminCard className="space-y-4 xl:sticky xl:top-4 xl:col-span-5">
          {!selectedId ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-admin-text-dim">
              <Flag className="h-6 w-6" />
              {t("moderation.pickReport")}
            </div>
          ) : detailLoading && !detail ? (
            <div className="flex justify-center py-10 text-admin-text-dim">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : r ? (
            <>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <AdminBadge tone="info">{t(tk(`moderation.target.${r.target_type}`))}</AdminBadge>
                  <AdminBadge tone="warning">{t(tk(`moderation.reason.${r.reason}`))}</AdminBadge>
                  <AdminBadge tone={r.status === "open" ? "warning" : r.status === "actioned" ? "success" : "default"}>
                    {t(tk(`moderation.status.${r.status}`))}
                  </AdminBadge>
                </div>
                <p className="font-mono text-[10px] text-admin-text-muted">
                  {r.snapshot.room_name ? `#${r.snapshot.room_name} · ` : ""}
                  {ago(r.snapshot.message_created_at ?? r.created_at)}
                </p>
              </div>

              {isMessage ? (
                <div className="space-y-2 rounded-xl border border-admin-border/60 bg-admin-bg/50 p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-admin-text">{r.snapshot.nickname ?? "—"}</span>
                    <span className={detail?.contentExists ? "text-admin-warning" : "text-admin-text-dim"}>
                      {detail?.contentExists ? t("moderation.stillVisible") : t("moderation.contentGone")}
                    </span>
                  </div>
                  {r.snapshot.attachment_url && r.snapshot.message_type === "image" ? (
                    <img src={r.snapshot.attachment_url} alt="" className="max-h-56 rounded-lg object-contain" />
                  ) : null}
                  {r.snapshot.content ? <p className="whitespace-pre-wrap break-words text-sm text-admin-text">{r.snapshot.content}</p> : null}
                </div>
              ) : null}

              {r.details ? (
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-admin-accent">{t("moderation.reporterSays")}</p>
                  <p className="whitespace-pre-wrap text-sm text-admin-text">{r.details}</p>
                </div>
              ) : null}

              {detail?.subject ? (
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <Stat label={t("moderation.subject")} value={r.subject_user_id?.nickname ?? "—"} />
                  <Stat label={t("moderation.accountStatus")} value={detail.subject.status ?? "—"} danger={detail.subject.status === "blocked"} />
                  <Stat label={t("moderation.warnings")} value={String(detail.subject.warnings)} danger={detail.subject.warnings > 0} />
                  <Stat
                    label={t("moderation.chatMuted")}
                    value={detail.subject.chatBlocked ? t("moderation.yes") : t("moderation.no")}
                    danger={detail.subject.chatBlocked}
                  />
                  <Stat
                    label={t("moderation.pastReports")}
                    value={`${detail.subject.reports.actioned ?? 0} / ${(detail.subject.reports.actioned ?? 0) + (detail.subject.reports.dismissed ?? 0) + (detail.subject.reports.open ?? 0)}`}
                    hint={t("moderation.pastReportsHint")}
                  />
                </div>
              ) : null}

              {detail && detail.sameTarget.length ? (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-admin-accent">
                    {t("moderation.otherReports", { count: detail.sameTarget.length })}
                  </p>
                  <ul className="space-y-1">
                    {detail.sameTarget.map((s) => (
                      <li key={s._id} className="flex items-center justify-between gap-2 text-[11px] text-admin-text-dim">
                        <span className="truncate">
                          {s.reporter_id?.nickname ?? "—"} · {t(tk(`moderation.reason.${s.reason}`))}
                        </span>
                        <span className="font-mono">{ago(s.created_at)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {r.status === "open" ? (
                <div className="space-y-2 border-t border-admin-border/60 pt-4">
                  {subjectIsStaff ? <p className="text-[11px] text-admin-warning">{t("moderation.staffHint")}</p> : null}
                  <div className="grid grid-cols-2 gap-2">
                    {isMessage && detail?.contentExists ? (
                      <AdminButton size="sm" variant="danger" onClick={() => openAction("delete_content")}>
                        {t("moderation.action.delete_content")}
                      </AdminButton>
                    ) : null}
                    {r.subject_user_id && !subjectIsStaff ? (
                      <>
                        <AdminButton size="sm" variant="secondary" onClick={() => openAction("warn")}>
                          {t("moderation.action.warn")}
                        </AdminButton>
                        <AdminButton size="sm" variant="secondary" disabled={detail?.subject?.chatBlocked} onClick={() => openAction("chat_block")}>
                          {t("moderation.action.chat_block")}
                        </AdminButton>
                        {staffRole === "admin" ? (
                          <AdminButton size="sm" variant="danger" disabled={detail?.subject?.status === "blocked"} onClick={() => openAction("ban")}>
                            {t("moderation.action.ban")}
                          </AdminButton>
                        ) : null}
                      </>
                    ) : null}
                    <AdminButton size="sm" variant="ghost" onClick={() => openAction("dismiss")}>
                      {t("moderation.action.dismiss")}
                    </AdminButton>
                  </div>
                </div>
              ) : (
                <div className="space-y-1 border-t border-admin-border/60 pt-4 text-[11px] text-admin-text-dim">
                  <p>
                    {t("moderation.resolvedBy", {
                      name: r.resolved_by?.nickname ?? "—",
                      when: ago(r.resolved_at),
                    })}
                  </p>
                  {r.resolution_note ? <p className="text-admin-text">{r.resolution_note}</p> : null}
                </div>
              )}
            </>
          ) : null}
        </AdminCard>
      </div>

      {pending ? (
        <ReasonDialog
          key={pending}
          open
          title={t(tk(`moderation.confirm.${pending}.title`))}
          message={t(tk(`moderation.confirm.${pending}.desc`))}
          confirmLabel={t(tk(`moderation.action.${pending}`))}
          variant={pending === "dismiss" ? "primary" : "danger"}
          loading={busy}
          onConfirm={(v) => void resolve(v.reason)}
          onCancel={() => setPending(null)}
        >
          {pending === "ban" ? (
            <div className="grid grid-cols-4 gap-2">
              {BAN_DURATIONS.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setBanHours(d.hours)}
                  className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                    banHours === d.hours ? "border-admin-error bg-admin-error/15 text-admin-error" : "border-admin-border text-admin-text-dim hover:text-admin-text"
                  }`}
                >
                  {t(tk(`moderation.ban.${d.key}`))}
                </button>
              ))}
            </div>
          ) : null}
          {isMessage && detail?.contentExists && (pending === "warn" || pending === "chat_block" || pending === "ban") ? (
            <label className="flex items-center gap-2 text-xs text-admin-text">
              <input type="checkbox" checked={alsoDelete} onChange={(e) => setAlsoDelete(e.target.checked)} />
              {t("moderation.alsoDelete")}
            </label>
          ) : null}
        </ReasonDialog>
      ) : null}
    </AdminPageShell>
  );
}

function Stat({ label, value, danger, hint }: { label: string; value: string; danger?: boolean; hint?: string }) {
  return (
    <div className="rounded-lg border border-admin-border/50 bg-admin-bg/40 px-3 py-2" title={hint}>
      <p className="text-[9px] font-bold uppercase tracking-wider text-admin-text-muted">{label}</p>
      <p className={`truncate font-semibold ${danger ? "text-admin-error" : "text-admin-text"}`}>{value}</p>
    </div>
  );
}
