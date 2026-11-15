import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { useAdminT } from "../../store/locale/locale";
import { GlassCard } from "../cards/card-glass";
import { AdminBadge } from "../admin";
import { ReasonDialog } from "../ui/reason-dialog";
import { formatPrice } from "../specialists/constants";

type Milestone = {
  idx: number;
  title: string;
  amount_cents: number;
  state: "pending" | "delivered" | "confirmed" | "released" | "disputed" | "refunded";
  delivered_at?: string;
  released_at?: string;
  payout_status?: "pending" | "sent" | "paid" | "failed";
  payout_amount_cents?: number;
  payout_failure_reason?: string;
};

type CourseOrderRow = {
  _id: string;
  title: string;
  status: string;
  currency?: string;
  total_amount_cents: number;
  total_charge_cents?: number;
  service_fee_cents?: number;
  refunded_cents?: number;
  dispute_reason?: string;
  stripe_dispute_id?: string;
  created_at: string;
  milestones: Milestone[];
  specialist_id?: { _id?: string; name?: string } | null;
  user_id?: { nickname?: string; email?: string } | null;
  anonymized_user_ref?: string;
};

type ListResponse = {
  data: CourseOrderRow[];
  total: number;
  page: number;
  limit: number;
  byStatus: Record<string, number>;
};

type Detail = {
  order: CourseOrderRow;
  ledger: Array<{ _id: string; account: string; direction: string; amount_cents: number; ref_type?: string }>;
  accruals: Array<{ _id: string; state: string; amount_cents: number }>;
  refundQuote: { unreleasedCents: number; serviceFeeCents: number; refundCents: number; anyReleased: boolean };
};

type CourseAction = "refund_remaining" | "freeze" | "unfreeze" | "release_milestone";

const STATUSES = ["", "active", "disputed", "completed", "refunded", "pending_payment", "cancelled"] as const;
const LIMIT = 25;

const STATUS_TONE: Record<string, "success" | "warning" | "error" | "default" | "primary"> = {
  active: "primary",
  completed: "success",
  disputed: "error",
  refunded: "warning",
  cancelled: "default",
  pending_payment: "default",
};

export function CourseOrdersPanel() {
  const { t } = useAdminT();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [payoutIssue, setPayoutIssue] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [pending, setPending] = useState<{ orderId: string; action: CourseAction; milestoneIdx?: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
      if (status) params.set("status", status);
      if (query) params.set("q", query);
      if (payoutIssue) params.set("payout_issue", "1");
      const res = await axiosAuth.get<ListResponse>(`/api/v1/stats/payments/course-orders?${params.toString()}`);
      setData(res.data);
    } catch (err) {
      toast.error(t("ops.toast.failed"), { description: adminErrorMessage(err, t("ops.loadFailed")) });
    } finally {
      setLoading(false);
    }
  }, [page, status, query, payoutIssue, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setPage(1);
      setQuery(q.trim());
    }, 350);
    return () => window.clearTimeout(id);
  }, [q]);

  const loadDetail = useCallback(async (id: string) => {
    const res = await axiosAuth.get<{ data: Detail }>(`/api/v1/stats/payments/course-orders/${id}`);
    setDetails((prev) => ({ ...prev, [id]: res.data.data }));
  }, []);

  const toggle = (id: string) => {
    const next = expanded === id ? null : id;
    setExpanded(next);
    if (next && !details[next]) void loadDetail(next).catch(() => undefined);
  };

  const submit = async (reason: string) => {
    if (!pending) return;
    setBusy(true);
    try {
      const res = await axiosAuth.post<{ message?: string }>(
        `/api/v1/stats/payments/course-orders/${pending.orderId}/actions`,
        { action: pending.action, reason, milestoneIdx: pending.milestoneIdx },
      );
      toast.success(res.data?.message ?? t("ops.toast.done"));
      const orderId = pending.orderId;
      setPending(null);
      await Promise.all([load(), loadDetail(orderId)]);
    } catch (err) {
      toast.error(t("ops.toast.failed"), { description: adminErrorMessage(err, t("ops.loadFailed")) });
    } finally {
      setBusy(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / LIMIT));
  const rows = data?.data ?? [];
  const pendingDetail = pending ? details[pending.orderId] : undefined;
  const pendingCurrency = (pendingDetail?.order.currency ?? "eur").toUpperCase();

  const dialogCopy = (): { title: string; desc: string; label: string; danger: boolean } => {
    if (!pending) return { title: "", desc: "", label: "", danger: false };
    switch (pending.action) {
      case "refund_remaining":
        return {
          title: t("courseOrders.refundTitle"),
          desc: t("courseOrders.refundDesc", {
            amount: formatPrice(pendingDetail?.refundQuote.refundCents ?? 0, pendingCurrency),
          }),
          label: t("courseOrders.refund"),
          danger: true,
        };
      case "freeze":
        return { title: t("courseOrders.freezeTitle"), desc: t("courseOrders.freezeDesc"), label: t("courseOrders.freeze"), danger: true };
      case "unfreeze":
        return { title: t("courseOrders.unfreezeTitle"), desc: t("courseOrders.unfreezeDesc"), label: t("courseOrders.unfreeze"), danger: false };
      case "release_milestone":
        return {
          title: t("courseOrders.releaseTitle", { n: (pending.milestoneIdx ?? 0) + 1 }),
          desc: t("courseOrders.releaseDesc"),
          label: t("courseOrders.release"),
          danger: false,
        };
    }
  };
  const copy = dialogCopy();

  return (
    <GlassCard className="space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        {STATUSES.map((s) => (
          <button
            key={s || "all"}
            type="button"
            onClick={() => {
              setPage(1);
              setStatus(s);
            }}
            className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
              status === s ? "border-admin-primary text-admin-primary" : "border-admin-border text-admin-text-dim"
            }`}
          >
            {s
              ? t(`payments.status.${s}` as "payments.status.paid")
              : t("payments.filter.all")}
            {s && data?.byStatus?.[s] ? <span className="ml-1 font-mono opacity-70">{data.byStatus[s]}</span> : null}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-xs text-admin-text-dim">
          <input
            type="checkbox"
            checked={payoutIssue}
            onChange={(e) => {
              setPage(1);
              setPayoutIssue(e.target.checked);
            }}
          />
          {t("courseOrders.failedPayoutsOnly")}
        </label>
      </div>

      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-admin-text-dim" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("courseOrders.searchPlaceholder")}
          className="w-full rounded-xl border border-admin-border bg-admin-bg/60 py-2.5 pl-9 pr-3 text-sm text-admin-text outline-none focus:border-admin-primary/60"
        />
      </label>

      <div className="flex items-center justify-between text-xs text-admin-text-dim">
        <span>{t("audit.total", { count: data?.total ?? 0 })}</span>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      </div>

      {!loading && rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-admin-border px-4 py-10 text-center text-sm text-admin-text-dim">
          {t("common.noResults")}
        </div>
      ) : null}

      <ul className="divide-y divide-admin-border/40 overflow-hidden rounded-xl border border-admin-border/60">
        {rows.map((o) => {
          const currency = (o.currency ?? "eur").toUpperCase();
          const released = o.milestones.filter((m) => m.state === "released").length;
          const failed = o.milestones.some((m) => m.payout_status === "failed");
          const open = expanded === o._id;
          const detail = details[o._id];
          return (
            <li key={o._id} className="bg-admin-bg/20">
              <button
                type="button"
                onClick={() => toggle(o._id)}
                className="grid w-full cursor-pointer grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-admin-card/60 md:grid-cols-[110px_1fr_160px_120px_auto]"
              >
                <span className="hidden font-mono text-[11px] text-admin-text-dim md:block">
                  {format(new Date(o.created_at), "yyyy-MM-dd")}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-admin-text">{o.title}</span>
                  <span className="block truncate text-[11px] text-admin-text-dim">
                    {o.specialist_id?.name ?? "—"} → {o.user_id?.nickname ?? o.user_id?.email ?? o.anonymized_user_ref ?? "—"}
                  </span>
                </span>
                <span className="hidden text-[11px] text-admin-text-dim md:block">
                  {t("courseOrders.milestonesReleased", { released, total: o.milestones.length })}
                  {failed ? <span className="ml-1 text-admin-error">· {t("ops.badge.failed")}</span> : null}
                </span>
                <span className="hidden font-mono text-xs text-admin-text md:block">
                  {formatPrice(o.total_charge_cents || o.total_amount_cents, currency)}
                </span>
                <span className="flex items-center gap-2">
                  <AdminBadge tone={STATUS_TONE[o.status] ?? "default"}>{o.status}</AdminBadge>
                  <ChevronDown className={`h-4 w-4 text-admin-text-dim transition-transform ${open ? "rotate-180" : ""}`} />
                </span>
              </button>

              {open ? (
                <div className="space-y-4 border-t border-admin-border/40 bg-admin-bg/40 px-4 py-4 admin-fade-up">
                  {!detail ? (
                    <Loader2 className="h-4 w-4 animate-spin text-admin-text-dim" />
                  ) : (
                    <>
                      {o.status === "disputed" ? (
                        <p className="rounded-lg border border-admin-error/30 bg-admin-error/5 px-3 py-2 text-xs text-admin-error">
                          {t("courseOrders.frozenBanner")} {o.dispute_reason ? `— ${o.dispute_reason}` : ""}
                          {o.stripe_dispute_id ? <span className="ml-1 font-mono">({o.stripe_dispute_id})</span> : null}
                        </p>
                      ) : null}

                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-admin-border text-left text-admin-text-dim">
                              <th className="py-1.5 pr-3">#</th>
                              <th className="py-1.5 pr-3">{t("courseOrders.milestone")}</th>
                              <th className="py-1.5 pr-3">{t("courseOrders.amount")}</th>
                              <th className="py-1.5 pr-3">{t("courseOrders.state")}</th>
                              <th className="py-1.5 pr-3">{t("bookingActions.payout")}</th>
                              <th className="py-1.5 text-right">{t("payments.table.actions")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detail.order.milestones.map((m) => (
                              <tr key={m.idx} className="border-b border-admin-border/30 align-top">
                                <td className="py-1.5 pr-3 font-mono">{m.idx + 1}</td>
                                <td className="py-1.5 pr-3 text-admin-text">{m.title}</td>
                                <td className="py-1.5 pr-3 font-mono">{formatPrice(m.amount_cents, currency)}</td>
                                <td className="py-1.5 pr-3 font-mono">{m.state}</td>
                                <td className="py-1.5 pr-3">
                                  <span className={`font-mono ${m.payout_status === "failed" ? "text-admin-error" : ""}`}>
                                    {m.payout_status ?? "—"}
                                  </span>
                                  {m.payout_failure_reason && m.payout_status === "failed" ? (
                                    <span className="block max-w-xs break-words text-[10px] text-admin-error/90">{m.payout_failure_reason}</span>
                                  ) : null}
                                </td>
                                <td className="py-1.5 text-right">
                                  {o.status === "active" && m.state !== "released" && m.state !== "refunded" ? (
                                    <button
                                      type="button"
                                      onClick={() => setPending({ orderId: o._id, action: "release_milestone", milestoneIdx: m.idx })}
                                      className="rounded-md border border-admin-border px-2 py-0.5 text-[10px] font-semibold text-admin-text-dim hover:border-admin-primary/40 hover:text-admin-text"
                                    >
                                      {t("courseOrders.release")}
                                    </button>
                                  ) : null}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="grid gap-2 text-[11px] text-admin-text-dim sm:grid-cols-3">
                        <span>
                          {t("courseOrders.refundable")}:{" "}
                          <span className="font-mono text-admin-text">{formatPrice(detail.refundQuote.refundCents, currency)}</span>
                        </span>
                        <span>
                          {t("bookingActions.refunded")}:{" "}
                          <span className="font-mono text-admin-text">{formatPrice(o.refunded_cents ?? 0, currency)}</span>
                        </span>
                        <span>{t("courseOrders.ledgerRows", { count: detail.ledger.length })}</span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {["active", "completed", "disputed"].includes(o.status) && detail.refundQuote.refundCents > 0 ? (
                          <button
                            type="button"
                            onClick={() => setPending({ orderId: o._id, action: "refund_remaining" })}
                            className="rounded-lg border border-admin-error/40 px-3 py-1.5 text-xs font-semibold text-admin-error hover:bg-admin-error/10"
                          >
                            {t("courseOrders.refund")}
                          </button>
                        ) : null}
                        {o.status === "active" || o.status === "completed" ? (
                          <button
                            type="button"
                            onClick={() => setPending({ orderId: o._id, action: "freeze" })}
                            className="rounded-lg border border-admin-warning/40 px-3 py-1.5 text-xs font-semibold text-admin-warning hover:bg-admin-warning/10"
                          >
                            {t("courseOrders.freeze")}
                          </button>
                        ) : null}
                        {o.status === "disputed" ? (
                          <button
                            type="button"
                            onClick={() => setPending({ orderId: o._id, action: "unfreeze" })}
                            className="rounded-lg border border-admin-border px-3 py-1.5 text-xs font-semibold text-admin-text hover:border-admin-primary/40"
                          >
                            {t("courseOrders.unfreeze")}
                          </button>
                        ) : null}
                      </div>
                    </>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="flex items-center gap-1 rounded-lg border border-admin-border px-3 py-1.5 text-xs text-admin-text-dim hover:text-admin-text disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            {t("common.previous")}
          </button>
          <span className="text-xs text-admin-text-dim">{t("common.page", { current: page, total: totalPages })}</span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="flex items-center gap-1 rounded-lg border border-admin-border px-3 py-1.5 text-xs text-admin-text-dim hover:text-admin-text disabled:opacity-40"
          >
            {t("common.next")}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {pending ? (
        <ReasonDialog
          key={`${pending.orderId}:${pending.action}:${pending.milestoneIdx ?? ""}`}
          open
          title={copy.title}
          message={copy.desc}
          confirmLabel={copy.label}
          variant={copy.danger ? "danger" : "primary"}
          loading={busy}
          onConfirm={(v) => void submit(v.reason)}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </GlassCard>
  );
}
