import { useCallback, useEffect, useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Inbox, LifeBuoy, Loader2, RefreshCw, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { AdminBadge, AdminButton, AdminCard, AdminPageHeader, AdminPageShell } from "../../components/admin";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import type { AdminMessages } from "../../i18n/translations";

type Status = "open" | "pending_user" | "resolved" | "closed";
type StatusFilter = Status | "active" | "";
type Category = "account" | "billing" | "bug" | "specialist" | "privacy" | "feedback" | "other";
type ReplyStatus = "pending_user" | "resolved" | "open";

const CATEGORIES: Category[] = ["account", "billing", "bug", "specialist", "privacy", "feedback", "other"];
const STATUS_TABS: StatusFilter[] = ["active", "open", "pending_user", "resolved", "closed", ""];

type PersonRef = { _id: string; nickname?: string; email?: string; isSubscribed?: boolean; role?: string } | null;

type TicketRow = {
  _id: string;
  subject: string;
  category: Category;
  status: Status;
  priority: "normal" | "high";
  message_count: number;
  last_message_at: string;
  last_author: "user" | "staff";
  unread_by_staff: boolean;
  user_id: PersonRef;
  assigned_to: { _id: string; nickname?: string } | null;
  created_at: string;
};

type TicketList = { total: number; page: number; pages: number; data: TicketRow[] };

type TicketDetail = {
  ticket: Omit<TicketRow, "user_id"> & {
    user_id: (PersonRef & { role?: string; status?: string; subscriptionProvider?: string; created_at?: string }) | null;
    meta?: { app_version?: string; platform?: string; locale?: string };
    messages: Array<{
      _id: string;
      author: "user" | "staff";
      author_id: { _id: string; nickname?: string } | null;
      body: string;
      created_at: string;
    }>;
  };
  previousTickets: number;
};

type Overview = { status: Record<Status, number>; unread: number };

const ago = (iso?: string) => (iso ? formatDistanceToNow(new Date(iso), { addSuffix: true }) : "—");
const tk = (key: string) => key as keyof AdminMessages;
const STATUS_TONE: Record<Status, "warning" | "info" | "success" | "default"> = {
  open: "warning",
  pending_user: "info",
  resolved: "success",
  closed: "default",
};

export default function SupportInboxPage() {
  const { t } = useAdminT();
  const [status, setStatus] = useState<StatusFilter>("active");
  const [category, setCategory] = useState<Category | "">("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<TicketList | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reply, setReply] = useState("");
  const [replyStatus, setReplyStatus] = useState<ReplyStatus>("pending_user");
  const [busy, setBusy] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [l, o] = await Promise.all([
        axiosAuth.get<TicketList>("/api/v1/support/admin/tickets", {
          params: {
            status: status || undefined,
            category: category || undefined,
            unread: unreadOnly ? "1" : undefined,
            q: query || undefined,
            page,
            limit: 30,
          },
        }),
        axiosAuth.get<{ data: Overview }>("/api/v1/support/admin/tickets/overview"),
      ]);
      setList(l.data);
      setOverview(o.data.data);
    } catch (err) {
      toast.error(adminErrorMessage(err, t("ops.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [status, category, unreadOnly, query, page, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const res = await axiosAuth.get<{ data: TicketDetail }>(`/api/v1/support/admin/tickets/${id}`);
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
    setReply("");
    setReplyStatus("pending_user");
    if (selectedId) void loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight });
  }, [detail?.ticket.message_count, detail?.ticket._id]);

  const markReadLocally = (id: string) =>
    setList((prev) =>
      prev ? { ...prev, data: prev.data.map((row) => (row._id === id ? { ...row, unread_by_staff: false } : row)) } : prev,
    );

  const sendReply = async () => {
    if (!selectedId || reply.trim().length < 3) return;
    setBusy(true);
    try {
      const res = await axiosAuth.post<{ data: TicketDetail }>(`/api/v1/support/admin/tickets/${selectedId}/reply`, {
        body: reply.trim(),
        status: replyStatus,
      });
      setDetail(res.data.data);
      setReply("");
      toast.success(t("support.toast.replied"));
      void load();
    } catch (err) {
      toast.error(t("ops.toast.failed"), { description: adminErrorMessage(err, t("ops.loadFailed")) });
    } finally {
      setBusy(false);
    }
  };

  const update = async (patch: { status?: Status; priority?: "normal" | "high"; assignToMe?: boolean }) => {
    if (!selectedId) return;
    setBusy(true);
    try {
      const res = await axiosAuth.patch<{ data: TicketDetail }>(`/api/v1/support/admin/tickets/${selectedId}`, patch);
      setDetail(res.data.data);
      toast.success(t("support.toast.updated"));
      void load();
    } catch (err) {
      toast.error(t("ops.toast.failed"), { description: adminErrorMessage(err, t("ops.loadFailed")) });
    } finally {
      setBusy(false);
    }
  };

  const tkt = detail?.ticket;
  const statusCount = (s: StatusFilter) => {
    if (!overview) return null;
    if (s === "active") return overview.status.open + overview.status.pending_user;
    if (s === "") return Object.values(overview.status).reduce((a, b) => a + b, 0);
    return overview.status[s];
  };

  return (
    <AdminPageShell className="space-y-5">
      <AdminPageHeader
        title={t("support.title")}
        description={t("support.subtitle")}
        icon={<LifeBuoy className="h-5 w-5" />}
        actions={
          <AdminButton variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("audit.refresh")}
          </AdminButton>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {STATUS_TABS.map((s) => (
          <button
            key={s || "all"}
            type="button"
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              status === s ? "border-admin-primary bg-admin-primary/15 text-admin-primary" : "border-admin-border text-admin-text-dim hover:text-admin-text"
            }`}
          >
            {t(tk(`support.status.${s || "all"}`))}
            <span className="ml-1.5 font-mono opacity-70">{statusCount(s) ?? "—"}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setUnreadOnly((v) => !v);
            setPage(1);
          }}
          className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
            unreadOnly ? "border-admin-warning bg-admin-warning/15 text-admin-warning" : "border-admin-border text-admin-text-dim hover:text-admin-text"
          }`}
        >
          {t("support.unreadOnly")}
          <span className="ml-1.5 font-mono opacity-70">{overview?.unread ?? 0}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form
          className="relative min-w-[220px] flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search.trim());
            setPage(1);
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-admin-text-dim" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("support.searchPlaceholder")}
            className="w-full rounded-lg border border-admin-border bg-admin-card py-2 pl-9 pr-3 text-sm text-admin-text placeholder:text-admin-text-muted focus:border-admin-primary focus:outline-none"
          />
        </form>
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value as Category | "");
            setPage(1);
          }}
          className="rounded-lg border border-admin-border bg-admin-card px-3 py-2 text-sm text-admin-text focus:border-admin-primary focus:outline-none"
        >
          <option value="">{t("support.allCategories")}</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(tk(`support.category.${c}`))}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <AdminCard padding="none" className="overflow-hidden xl:col-span-5">
          {loading && !list ? (
            <div className="flex items-center justify-center p-12 text-admin-text-dim">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : !list?.data.length ? (
            <div className="p-12 text-center text-sm text-admin-text-dim">{t("support.empty")}</div>
          ) : (
            <ul className="divide-y divide-admin-border/60">
              {list.data.map((row) => {
                const selected = row._id === selectedId;
                return (
                  <li key={row._id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(selected ? null : row._id);
                        if (!selected) markReadLocally(row._id);
                      }}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${selected ? "bg-admin-primary/8" : "hover:bg-admin-elevated/50"}`}
                    >
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${row.unread_by_staff ? "bg-admin-warning" : "bg-transparent"}`} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`truncate text-sm ${row.unread_by_staff ? "font-bold text-admin-text" : "font-medium text-admin-text"}`}>
                            {row.subject}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-admin-text-muted">{ago(row.last_message_at)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AdminBadge tone={STATUS_TONE[row.status]}>{t(tk(`support.status.${row.status}`))}</AdminBadge>
                          <AdminBadge tone="default">{t(tk(`support.category.${row.category}`))}</AdminBadge>
                          {row.priority === "high" ? <AdminBadge tone="error">{t("support.priority.high")}</AdminBadge> : null}
                        </div>
                        <p className="truncate text-[11px] text-admin-text-dim">
                          {row.user_id?.nickname ?? "—"}
                          {row.user_id?.role === "specialist" ? ` · ${t("support.specialist")}` : ""}
                          {row.user_id?.email ? ` · ${row.user_id.email}` : ""}
                          {row.assigned_to?.nickname ? ` · ${t("support.assignedTo", { name: row.assigned_to.nickname })}` : ""}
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

        <AdminCard padding="none" className="flex flex-col overflow-hidden xl:sticky xl:top-4 xl:col-span-7 xl:max-h-[calc(100vh-2rem)]">
          {!selectedId ? (
            <div className="flex flex-col items-center gap-2 py-16 text-center text-sm text-admin-text-dim">
              <Inbox className="h-6 w-6" />
              {t("support.pickTicket")}
            </div>
          ) : detailLoading && !detail ? (
            <div className="flex justify-center py-16 text-admin-text-dim">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : tkt ? (
            <>
              <div className="space-y-3 border-b border-admin-border/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-admin-text">{tkt.subject}</h2>
                    <p className="text-[11px] text-admin-text-dim">
                      {tkt.user_id?.nickname ?? "—"}
                      {tkt.user_id?.role === "specialist" ? ` · ${t("support.specialist")}` : ""}
                      {tkt.user_id?.email ? ` · ${tkt.user_id.email}` : ""}
                      {tkt.user_id?.isSubscribed ? ` · ${t("support.subscriber")}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AdminBadge tone={STATUS_TONE[tkt.status]}>{t(tk(`support.status.${tkt.status}`))}</AdminBadge>
                    <AdminBadge tone="default">{t(tk(`support.category.${tkt.category}`))}</AdminBadge>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-admin-text-dim">
                  <span className="font-mono">
                    {[tkt.meta?.platform, tkt.meta?.locale, tkt.meta?.app_version].filter(Boolean).join(" · ") || "—"}
                  </span>
                  <span>·</span>
                  <span>{t("support.previousTickets", { count: detail.previousTickets })}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <AdminButton
                    size="sm"
                    variant={tkt.priority === "high" ? "danger" : "secondary"}
                    disabled={busy}
                    onClick={() => void update({ priority: tkt.priority === "high" ? "normal" : "high" })}
                  >
                    {tkt.priority === "high" ? t("support.priority.lower") : t("support.priority.raise")}
                  </AdminButton>
                  <AdminButton size="sm" variant="secondary" disabled={busy} onClick={() => void update({ assignToMe: !tkt.assigned_to })}>
                    {tkt.assigned_to ? t("support.unassign", { name: tkt.assigned_to.nickname ?? "—" }) : t("support.assignMe")}
                  </AdminButton>
                  {tkt.status !== "resolved" && tkt.status !== "closed" ? (
                    <AdminButton size="sm" variant="secondary" disabled={busy} onClick={() => void update({ status: "resolved" })}>
                      {t("support.markResolved")}
                    </AdminButton>
                  ) : null}
                  {tkt.status !== "closed" ? (
                    <AdminButton size="sm" variant="ghost" disabled={busy} onClick={() => void update({ status: "closed" })}>
                      {t("support.close")}
                    </AdminButton>
                  ) : (
                    <AdminButton size="sm" variant="secondary" disabled={busy} onClick={() => void update({ status: "open" })}>
                      {t("support.reopen")}
                    </AdminButton>
                  )}
                </div>
              </div>

              <div ref={threadRef} className="min-h-[240px] flex-1 space-y-3 overflow-y-auto bg-admin-bg/40 p-4">
                {tkt.messages.map((m) => {
                  const staff = m.author === "staff";
                  return (
                    <div key={m._id} className={`flex flex-col gap-1 ${staff ? "items-end" : "items-start"}`}>
                      <div
                        className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm ${
                          staff ? "rounded-br-md bg-admin-primary/20 text-admin-text" : "rounded-bl-md border border-admin-border/60 bg-admin-card text-admin-text"
                        }`}
                      >
                        {m.body}
                      </div>
                      <span className="font-mono text-[10px] text-admin-text-muted">
                        {staff ? m.author_id?.nickname ?? t("support.staff") : tkt.user_id?.nickname ?? "—"} · {ago(m.created_at)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {tkt.status === "closed" ? (
                <p className="border-t border-admin-border/60 p-4 text-center text-xs text-admin-text-dim">{t("support.closedHint")}</p>
              ) : (
                <div className="space-y-2 border-t border-admin-border/60 p-4">
                  <textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void sendReply();
                    }}
                    rows={4}
                    maxLength={4000}
                    placeholder={t("support.replyPlaceholder")}
                    className="w-full resize-y rounded-lg border border-admin-border bg-admin-bg px-3 py-2 text-sm text-admin-text placeholder:text-admin-text-muted focus:border-admin-primary focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-[11px] text-admin-text-dim">
                      {t("support.afterReply")}
                      <select
                        value={replyStatus}
                        onChange={(e) => setReplyStatus(e.target.value as ReplyStatus)}
                        className="rounded-md border border-admin-border bg-admin-card px-2 py-1 text-[11px] text-admin-text focus:outline-none"
                      >
                        <option value="pending_user">{t("support.status.pending_user")}</option>
                        <option value="resolved">{t("support.status.resolved")}</option>
                        <option value="open">{t("support.status.open")}</option>
                      </select>
                    </label>
                    <AdminButton size="sm" disabled={busy || reply.trim().length < 3} onClick={() => void sendReply()}>
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      {t("support.sendReply")}
                    </AdminButton>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </AdminCard>
      </div>
    </AdminPageShell>
  );
}
