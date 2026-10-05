import { useEffect, useMemo, useState } from "react";
import axiosAuth from "../../helper/axios";
import { GlassCard } from "../cards/card-glass";
import { MetricCard } from "../ui/psychotypeBadge";
import { formatPrice, getCountryName, countryToFlag } from "../specialists/constants";
import { format } from "date-fns";
import { AdminSelect, AdminInput } from "../admin/admin-field";
import { useAdminT } from "../../store/locale/locale";
import type { AdminMessages } from "../../i18n/translations";
import { ConfirmDialog } from "../ui/confirm-dialog";

type PayoutDetails = {
  account_holder?: string;
  iban?: string;
  bank_name?: string;
  routing_number?: string;
  account_number?: string;
  account_type?: "checking" | "savings";
  wise_email?: string;
  payoneer_email?: string;
  other?: string;
  currency?: string;
};

type Wallet = {
  availableCents: number;
  pendingReserveCents: number;
  currency: string;
  stripeConnectLinked: boolean;
  kycStatus: string;
  payoutsEnabled: boolean;
};

export type SpecialistPayoutRow = {
  specialistId: string;
  name: string;
  email?: string;
  country?: string;
  rail: "connect" | "platform";
  railOverride: "auto" | "connect" | "platform";
  payoutMethod: "none" | "bank" | "wise" | "payoneer" | "other";
  payoutDetails: PayoutDetails;
  kycStatus: string;
  stripeConnected: boolean;
  trustTier: string;
  wallet: Wallet | null;
  pendingBookings: number;
  pendingBookingCents: number;
  clearedBookings: number;
  clearedBookingCents: number;
  isActive: boolean;
  portalEnabled: boolean;
};

type Summary = {
  totalSpecialists: number;
  connectRail: number;
  platformRail: number;
  totalAvailableCents: number;
  totalClearedPendingCents: number;
  missingPayoutDetails: number;
  dueCount?: number;
};

type PendingBooking = {
  _id: string;
  service_snapshot?: { title?: string; currency?: string };
  scheduled_at?: string;
  payout_status?: string;
  payout_amount_cents?: number;
  payout_clearance_at?: string;
};

type HistoryRow = {
  _id: string;
  amount_cents: number;
  currency?: string;
  method?: string;
  status?: string;
  external_reference?: string;
  notes?: string;
  created_at?: string;
  specialist_id?: { name?: string } | string;
};

function eur(cents: number) {
  return formatPrice(cents, "EUR");
}

type Props = {
  onChanged?: () => void;
};

export function SpecialistPayoutsPanel({ onChanged }: Props) {
  const { t } = useAdminT();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<SpecialistPayoutRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [railFilter, setRailFilter] = useState<"all" | "connect" | "platform">("all");
  const [dueOnly, setDueOnly] = useState(false);
  const [missingOnly, setMissingOnly] = useState(false);
  const [countryFilter, setCountryFilter] = useState("");
  const [q, setQ] = useState("");
  const [csvBusy, setCsvBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [pendingBookings, setPendingBookings] = useState<PendingBooking[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [payAmount, setPayAmount] = useState("");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payMethod, setPayMethod] = useState<"bank" | "wise" | "payoneer" | "other">("wise");
  const [busy, setBusy] = useState(false);
  const [editMethod, setEditMethod] = useState<"none" | "bank" | "wise" | "payoneer" | "other">("none");
  const [editRail, setEditRail] = useState<"auto" | "connect" | "platform">("auto");
  const [editDetails, setEditDetails] = useState<PayoutDetails>({});
  const [selectedBookingIds, setSelectedBookingIds] = useState<string[]>([]);
  const [confirmPayOpen, setConfirmPayOpen] = useState(false);

  const selected = useMemo(
    () => rows.find((r) => r.specialistId === selectedId) ?? null,
    [rows, selectedId],
  );

  const visibleRows = useMemo(() => {
    if (!countryFilter) return rows;
    return rows.filter(
      (r) => (r.country || "").toUpperCase() === countryFilter.toUpperCase(),
    );
  }, [rows, countryFilter]);

  const countriesInList = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows) {
      const c = (r.country || "").toUpperCase();
      if (!c) continue;
      map.set(c, (map.get(c) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([code, count]) => ({ code, count }));
  }, [rows]);

  const load = async (opts?: {
    rail?: string;
    q?: string;
    dueOnly?: boolean;
    missingOnly?: boolean;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      const rail = opts?.rail ?? railFilter;
      const query = opts?.q ?? q;
      const due = opts?.dueOnly ?? dueOnly;
      const missing = opts?.missingOnly ?? missingOnly;
      if (rail && rail !== "all") params.set("rail", rail);
      if (query.trim()) params.set("q", query.trim());
      if (due) params.set("due_only", "1");
      if (missing) params.set("missing_details", "1");
      const res = await axiosAuth.get<{
        data: { rows: SpecialistPayoutRow[]; summary: Summary };
      }>(`/api/v1/stats/payments/specialist-payouts?${params.toString()}`);
      setRows(res.data.data?.rows ?? []);
      setSummary(res.data.data?.summary ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("payments.payouts.errLoad"));
    } finally {
      setLoading(false);
    }
  };

  const downloadCsv = async () => {
    setCsvBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (railFilter !== "all") params.set("rail", railFilter);
      if (q.trim()) params.set("q", q.trim());
      if (dueOnly) params.set("due_only", "1");
      if (missingOnly) params.set("missing_details", "1");
      const res = await axiosAuth.get(
        `/api/v1/stats/payments/specialist-payouts/export.csv?${params.toString()}`,
        { responseType: "blob" },
      );
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `specialist-payouts-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("payments.payouts.errCsv"));
    } finally {
      setCsvBusy(false);
    }
  };

  const loadDetail = async (id: string) => {
    setDetailLoading(true);
    setSelectedId(id);
    setSelectedBookingIds([]);
    try {
      const [detailRes, histRes] = await Promise.all([
        axiosAuth.get<{
          data: {
            specialist: SpecialistPayoutRow & {
              railOverride?: string;
              payoutMethod?: string;
              payoutDetails?: PayoutDetails;
            };
            pendingBookings: PendingBooking[];
            clearance: { clearedBookingCents: number };
          };
        }>(`/api/v1/stats/payments/specialist-payouts/${id}`),
        axiosAuth.get<{ data: HistoryRow[] }>(
          `/api/v1/stats/payments/specialist-payouts/history?specialist_id=${id}&limit=20`,
        ),
      ]);
      const d = detailRes.data.data;
      setPendingBookings(d?.pendingBookings ?? []);
      setHistory(histRes.data.data ?? []);
      const sp = d?.specialist;
      if (sp) {
        setEditRail((sp.railOverride as typeof editRail) || "auto");
        setEditMethod((sp.payoutMethod as typeof editMethod) || "none");
        setEditDetails(sp.payoutDetails ?? {});
        const clearedCents = d.clearance?.clearedBookingCents ?? 0;
        setPayAmount(clearedCents > 0 ? (clearedCents / 100).toFixed(2) : "");
        setPayMethod(
          sp.payoutMethod && sp.payoutMethod !== "none"
            ? (sp.payoutMethod as typeof payMethod)
            : "wise",
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("payments.payouts.errDetail"));
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveProfile = async () => {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    try {
      await axiosAuth.patch(`/api/v1/stats/payments/specialist-payouts/${selectedId}`, {
        payout_rail_override: editRail,
        payout_method: editMethod,
        payout_details: editDetails,
      });
      await load();
      await loadDetail(selectedId);
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("payments.payouts.errSave"));
    } finally {
      setBusy(false);
    }
  };

  const requestPayout = () => {
    const cents = Math.round(Number(payAmount) * 100);
    if (!Number.isFinite(cents) || cents <= 0) {
      setError(t("payments.payouts.errAmount"));
      return;
    }
    setError(null);
    setConfirmPayOpen(true);
  };

  const recordPayout = async () => {
    if (!selectedId) return;
    const cents = Math.round(Number(payAmount) * 100);
    if (!Number.isFinite(cents) || cents <= 0) {
      setError(t("payments.payouts.errAmount"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await axiosAuth.post(`/api/v1/stats/payments/specialist-payouts/${selectedId}/pay`, {
        amount_cents: cents,
        booking_ids: selectedBookingIds.length ? selectedBookingIds : undefined,
        method: payMethod,
        external_reference: payRef || undefined,
        notes: payNotes || undefined,
        mark_paid: true,
      });
      setPayRef("");
      setPayNotes("");
      await load();
      await loadDetail(selectedId);
      onChanged?.();
    } catch (e: unknown) {
      const msg =
        (e as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ||
        (e instanceof Error ? e.message : t("payments.payouts.errPay"));
      setError(msg);
    } finally {
      setBusy(false);
      setConfirmPayOpen(false);
    }
  };

  const toggleBooking = (id: string) => {
    setSelectedBookingIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  useEffect(() => {
    if (!selectedBookingIds.length) return;
    const sum = pendingBookings
      .filter((b) => selectedBookingIds.includes(b._id))
      .reduce((s, b) => s + (b.payout_amount_cents ?? 0), 0);
    if (sum > 0) setPayAmount((sum / 100).toFixed(2));
  }, [selectedBookingIds, pendingBookings]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <MetricCard
          label={t("payments.payouts.metric.portal")}
          value={String(summary?.totalSpecialists ?? 0)}
          variant="primary"
        />
        <MetricCard
          label={t("payments.payouts.metric.connect")}
          value={String(summary?.connectRail ?? 0)}
          variant="accent"
        />
        <MetricCard
          label={t("payments.payouts.metric.platform")}
          value={String(summary?.platformRail ?? 0)}
          variant="warning"
        />
        <MetricCard
          label={t("payments.payouts.metric.available")}
          value={eur(summary?.totalAvailableCents ?? 0)}
          variant="primary"
        />
        <MetricCard
          label={t("payments.payouts.metric.cleared")}
          value={eur(summary?.totalClearedPendingCents ?? 0)}
          variant="accent"
        />
        <MetricCard
          label={t("payments.payouts.metric.missingDetails")}
          value={String(summary?.missingPayoutDetails ?? 0)}
          variant="warning"
        />
        <MetricCard
          label={t("payments.payouts.metric.dueCount")}
          value={String(summary?.dueCount ?? 0)}
          variant="warning"
        />
      </div>

      <GlassCard contentClassName="space-y-5">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "all", labelKey: "payments.payouts.filter.allRails" },
                { id: "platform", labelKey: "payments.payouts.filter.platform" },
                { id: "connect", labelKey: "payments.payouts.filter.connect" },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setRailFilter(r.id);
                  void load({ rail: r.id });
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                  railFilter === r.id
                    ? "border-admin-primary bg-admin-primary/15 text-admin-primary"
                    : "border-admin-border text-admin-text-dim hover:text-admin-text"
                }`}
              >
                {t(r.labelKey)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                const next = !dueOnly;
                setDueOnly(next);
                void load({ dueOnly: next });
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                dueOnly
                  ? "border-admin-warning bg-admin-warning/15 text-admin-warning"
                  : "border-admin-border text-admin-text-dim hover:text-admin-text"
              }`}
            >
              {t("payments.payouts.filter.due")}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !missingOnly;
                setMissingOnly(next);
                void load({ missingOnly: next });
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                missingOnly
                  ? "border-admin-warning bg-admin-warning/15 text-admin-warning"
                  : "border-admin-border text-admin-text-dim hover:text-admin-text"
              }`}
            >
              {t("payments.payouts.filter.missing")}
            </button>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="admin-select rounded-lg border border-admin-border bg-admin-panel px-3 py-1.5 text-sm text-admin-text min-w-[160px]"
            >
              <option value="">{t("payments.payouts.filter.allCountries")}</option>
              {countriesInList.map((c) => (
                <option key={c.code} value={c.code}>
                  {countryToFlag(c.code)} {getCountryName(c.code)} ({c.count})
                </option>
              ))}
            </select>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void load();
              }}
              placeholder={t("payments.payouts.searchPlaceholder")}
              className="rounded-lg border border-admin-border bg-admin-panel px-3 py-1.5 text-sm text-admin-text min-w-[200px]"
            />
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold border border-admin-border text-admin-text hover:border-admin-primary/50"
            >
              {t("payments.payouts.search")}
            </button>
            <button
              type="button"
              onClick={() => void downloadCsv()}
              disabled={csvBusy}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold border border-admin-primary/40 text-admin-primary hover:bg-admin-primary/10 disabled:opacity-50"
            >
              {csvBusy ? t("earlyAccess.preparing") : t("payments.payouts.exportCsv")}
            </button>
          </div>
        </div>

        <p className="text-xs text-admin-text-dim leading-relaxed">
          {t("payments.payouts.blurb")}
        </p>

        {countriesInList.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {countriesInList.slice(0, 24).map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() =>
                  setCountryFilter((prev) => (prev === c.code ? "" : c.code))
                }
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border ${
                  countryFilter === c.code
                    ? "border-admin-primary bg-admin-primary/15 text-admin-primary"
                    : "border-admin-border/70 text-admin-text-dim hover:text-admin-text"
                }`}
                title={getCountryName(c.code)}
              >
                {countryToFlag(c.code)} {c.code} · {c.count}
              </button>
            ))}
            {countriesInList.length > 24 ? (
              <span className="text-[11px] text-admin-text-muted self-center">
                {t("payments.payouts.moreCountries", {
                  count: countriesInList.length - 24,
                })}
              </span>
            ) : null}
          </div>
        ) : null}

        {error ? <p className="text-sm text-red-400">{error}</p> : null}
        {loading ? (
          <p className="text-sm text-admin-text-dim py-6 text-center">
            {t("common.loading")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-admin-text-dim border-b border-admin-border">
                  <th className="py-2.5 pr-3 font-medium">
                    {t("payments.payouts.col.specialist")}
                  </th>
                  <th className="py-2.5 pr-3 font-medium">
                    {t("payments.payouts.col.country")}
                  </th>
                  <th className="py-2.5 pr-3 font-medium">
                    {t("payments.payouts.col.rail")}
                  </th>
                  <th className="py-2.5 pr-3 font-medium">
                    {t("payments.payouts.col.method")}
                  </th>
                  <th className="py-2.5 pr-3 font-medium">
                    {t("payments.payouts.col.available")}
                  </th>
                  <th className="py-2.5 pr-3 font-medium">
                    {t("payments.payouts.col.cleared")}
                  </th>
                  <th className="py-2.5 font-medium">
                    {t("payments.payouts.col.action")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-admin-text-dim">
                      {t("payments.payouts.empty")}
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => (
                    <tr
                      key={row.specialistId}
                      className={`border-b border-admin-border/40 ${
                        selectedId === row.specialistId ? "bg-admin-primary/5" : ""
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-admin-text">{row.name}</div>
                        <div className="text-xs text-admin-text-dim">{row.email || "—"}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        {row.country ? (
                          <div className="leading-tight">
                            <div className="text-admin-text">
                              {countryToFlag(row.country)} {getCountryName(row.country)}
                            </div>
                            <div className="text-[11px] font-mono text-admin-text-muted">
                              {row.country}
                            </div>
                          </div>
                        ) : (
                          <span className="text-amber-400 text-xs">
                            {t("payments.payouts.noCountry")}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                            row.rail === "platform"
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-emerald-500/15 text-emerald-300"
                          }`}
                        >
                          {row.rail === "platform"
                            ? t("payments.payouts.rail.platform")
                            : t("payments.payouts.rail.connect")}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-xs">
                        {t(
                          `payments.payouts.method.${row.payoutMethod}` as keyof AdminMessages,
                        )}
                        {row.rail === "platform" && row.payoutMethod === "none" ? (
                          <span className="ml-1 text-amber-400">!</span>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">
                        {eur(row.wallet?.availableCents ?? 0)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">
                        {eur(row.clearedBookingCents)}
                        {row.clearedBookings > 0 ? (
                          <span className="text-xs text-admin-text-dim">
                            {" "}
                            ({row.clearedBookings})
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={() => void loadDetail(row.specialistId)}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold border border-admin-border text-admin-primary hover:border-admin-primary/50"
                        >
                          {t("payments.payouts.manage")}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      {selectedId && selected ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <GlassCard contentClassName="space-y-6">
            <h3 className="text-base font-bold text-admin-text tracking-tight">
              {t("payments.payouts.profileTitle", { name: selected.name })}
            </h3>
            {detailLoading ? (
              <p className="text-sm text-admin-text-dim">
                {t("payments.payouts.loadingDetail")}
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-6 text-sm">
                  <AdminSelect
                    label={t("payments.payouts.railOverride")}
                    value={editRail}
                    onChange={(e) =>
                      setEditRail(e.target.value as typeof editRail)
                    }
                  >
                    <option value="auto">{t("payments.payouts.railAuto")}</option>
                    <option value="platform">
                      {t("payments.payouts.railForcePlatform")}
                    </option>
                    <option value="connect">
                      {t("payments.payouts.railForceConnect")}
                    </option>
                  </AdminSelect>
                  <AdminSelect
                    label={t("payments.payouts.payoutMethod")}
                    value={editMethod}
                    onChange={(e) =>
                      setEditMethod(e.target.value as typeof editMethod)
                    }
                  >
                    <option value="none">{t("payments.payouts.method.none")}</option>
                    <option value="bank">{t("payments.payouts.method.bank")}</option>
                    <option value="wise">{t("payments.payouts.method.wise")}</option>
                    <option value="payoneer">
                      {t("payments.payouts.method.payoneer")}
                    </option>
                    <option value="other">{t("payments.payouts.method.other")}</option>
                  </AdminSelect>
                  <AdminInput
                    wrapClassName="sm:col-span-2"
                    label={t("payments.payouts.accountHolder")}
                    value={editDetails.account_holder ?? ""}
                    onChange={(e) =>
                      setEditDetails((d) => ({
                        ...d,
                        account_holder: e.target.value,
                      }))
                    }
                  />
                  <AdminInput
                    label={t("payments.payouts.iban")}
                    value={editDetails.iban ?? ""}
                    onChange={(e) =>
                      setEditDetails((d) => ({ ...d, iban: e.target.value }))
                    }
                    className="font-mono"
                  />
                  <AdminInput
                    label={t("payments.payouts.bankName")}
                    value={editDetails.bank_name ?? ""}
                    onChange={(e) =>
                      setEditDetails((d) => ({
                        ...d,
                        bank_name: e.target.value,
                      }))
                    }
                  />
                  <AdminInput
                    label="Routing (US)"
                    value={editDetails.routing_number ?? ""}
                    onChange={(e) =>
                      setEditDetails((d) => ({
                        ...d,
                        routing_number: e.target.value.replace(/\D/g, "").slice(0, 9),
                      }))
                    }
                    className="font-mono"
                  />
                  <AdminInput
                    label="Account # (US)"
                    value={editDetails.account_number ?? ""}
                    onChange={(e) =>
                      setEditDetails((d) => ({
                        ...d,
                        account_number: e.target.value.replace(/\s+/g, ""),
                      }))
                    }
                    className="font-mono"
                  />
                  <AdminInput
                    wrapClassName="sm:col-span-2"
                    label={t("payments.payouts.wiseEmail")}
                    value={editDetails.wise_email ?? ""}
                    onChange={(e) =>
                      setEditDetails((d) => ({
                        ...d,
                        wise_email: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void saveProfile()}
                    className="rounded-xl px-4 py-2.5 text-sm font-semibold bg-admin-primary/20 text-admin-primary border border-admin-primary/40 disabled:opacity-50"
                  >
                    {t("payments.payouts.saveProfile")}
                  </button>
                </div>
              </>
            )}
          </GlassCard>

          <GlassCard contentClassName="space-y-6">
            <div className="space-y-2">
              <h3 className="text-base font-bold text-admin-text tracking-tight">
                {t("payments.payouts.recordTitle")}
              </h3>
              <p className="text-xs text-admin-text-dim leading-relaxed">
                {t("payments.payouts.recordHint")}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-6 text-sm">
              <AdminInput
                label={t("payments.payouts.amountEur")}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="font-mono"
              />
              <AdminSelect
                label={t("payments.payouts.methodUsed")}
                value={payMethod}
                onChange={(e) =>
                  setPayMethod(e.target.value as typeof payMethod)
                }
              >
                <option value="wise">{t("payments.payouts.method.wise")}</option>
                <option value="bank">{t("payments.payouts.method.bank")}</option>
                <option value="payoneer">
                  {t("payments.payouts.method.payoneer")}
                </option>
                <option value="other">{t("payments.payouts.method.other")}</option>
              </AdminSelect>
              <AdminInput
                wrapClassName="sm:col-span-2"
                label={t("payments.payouts.externalRef")}
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
              <AdminInput
                wrapClassName="sm:col-span-2"
                label={t("payments.payouts.internalNotes")}
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
              />
            </div>

            <div className="rounded-xl border border-admin-border/60 max-h-52 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-admin-text-dim border-b border-admin-border/40">
                    <th className="py-2.5 px-3">{t("payments.payouts.payCol")}</th>
                    <th className="py-2.5 px-3">
                      {t("payments.payouts.serviceCol")}
                    </th>
                    <th className="py-2.5 px-3">
                      {t("payments.payouts.clearanceCol")}
                    </th>
                    <th className="py-2.5 px-3">
                      {t("payments.payouts.amountCol")}
                    </th>
                    <th className="py-2.5 px-3">
                      {t("payments.payouts.statusCol")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pendingBookings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-5 text-center text-admin-text-dim">
                        {t("payments.payouts.noPendingBookings")}
                      </td>
                    </tr>
                  ) : (
                    pendingBookings.map((b) => {
                      const cleared =
                        b.payout_clearance_at &&
                        new Date(b.payout_clearance_at).getTime() <= Date.now();
                      return (
                        <tr key={b._id} className="border-b border-admin-border/30">
                          <td className="py-2 px-3">
                            <input
                              type="checkbox"
                              disabled={!cleared}
                              checked={selectedBookingIds.includes(b._id)}
                              onChange={() => toggleBooking(b._id)}
                            />
                          </td>
                          <td className="py-2 px-3">
                            {b.service_snapshot?.title ||
                              t("payments.payouts.consultation")}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {b.payout_clearance_at
                              ? format(new Date(b.payout_clearance_at), "yyyy-MM-dd")
                              : "—"}
                            {cleared ? (
                              <span className="ml-1 text-emerald-400">
                                {t("payments.payouts.due")}
                              </span>
                            ) : (
                              <span className="ml-1 text-admin-text-dim">
                                {t("payments.payouts.hold")}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono">
                            {eur(b.payout_amount_cents ?? 0)}
                          </td>
                          <td className="py-2 px-3">{b.payout_status}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              disabled={busy || selected.rail !== "platform"}
              onClick={requestPayout}
              className="rounded-xl px-4 py-2.5 text-sm font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 disabled:opacity-50"
            >
              {selected.rail !== "platform"
                ? t("payments.payouts.connectOnly")
                : busy
                  ? t("payments.payouts.recording")
                  : t("payments.payouts.markPaid")}
            </button>

            <div className="space-y-3 border-t border-admin-border/40 pt-5">
              <h4 className="text-xs font-bold uppercase tracking-wide text-admin-text-dim">
                {t("payments.payouts.recent")}
              </h4>
              <ul className="space-y-2 text-xs">
                {history.length === 0 ? (
                  <li className="text-admin-text-dim">{t("payments.payouts.noneYet")}</li>
                ) : (
                  history.map((h) => (
                    <li
                      key={h._id}
                      className="flex justify-between gap-2 border-b border-admin-border/30 py-2"
                    >
                      <span>
                        {h.created_at
                          ? format(new Date(h.created_at), "yyyy-MM-dd HH:mm")
                          : "—"}{" "}
                        · {h.method} · {h.status}
                        {h.external_reference ? ` · ${h.external_reference}` : ""}
                      </span>
                      <span className="font-mono">{eur(h.amount_cents)}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </GlassCard>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmPayOpen && selected !== null}
        title={t("payments.payouts.confirmTitle")}
        message={t("payments.payouts.confirmDesc", {
          amount: eur(Math.round(Number(payAmount) * 100) || 0),
          name: selected?.name ?? "—",
          method: t(`payments.payouts.method.${payMethod}` as keyof AdminMessages),
          bookings: selectedBookingIds.length
            ? String(selectedBookingIds.length)
            : t("payments.payouts.confirmAllCleared"),
          reference: payRef.trim() || "—",
        })}
        confirmLabel={t("payments.payouts.markPaid")}
        variant="success"
        loading={busy}
        onCancel={() => setConfirmPayOpen(false)}
        onConfirm={() => void recordPayout()}
      />
    </div>
  );
}
