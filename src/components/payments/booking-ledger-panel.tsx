import { useState } from "react";
import axiosAuth from "../../helper/axios";
import { format } from "date-fns";
import { useAdminT } from "../../store/locale/locale";
import { adminErrorMessage } from "../../helper/admin-error";

type LedgerRow = {
  _id: string;
  account: string;
  direction: "debit" | "credit";
  amount_cents: number;
  currency?: string;
  ref_type?: string;
  ref_id?: string;
  owner_id?: string;
  created_at?: string;
};

function eur(cents: number) {
  return `€${(cents / 100).toFixed(2)}`;
}

type Props = {
  bookingId: string;
};

export function BookingLedgerPanel({ bookingId }: Props) {
  const { t } = useAdminT();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<LedgerRow[]>([]);

  const load = async () => {
    if (rows.length > 0) {
      setOpen((v) => !v);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await axiosAuth.get<{ data: LedgerRow[] }>(
        `/api/v1/stats/payments/bookings/${bookingId}/ledger`,
      );
      setRows(res.data.data ?? []);
      setOpen(true);
    } catch (e) {
      setError(adminErrorMessage(e, t("payments.ledger.failed")));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={load}
        disabled={loading}
        className="rounded-lg border border-admin-border px-2.5 py-1.5 text-xs font-semibold text-admin-text-dim hover:text-admin-text disabled:opacity-50"
      >
        {loading
          ? t("payments.ledger.loading")
          : open
            ? t("payments.ledger.hide")
            : t("payments.ledger.view")}
      </button>
      {error ? <p className="mt-1 text-xs text-red-400">{error}</p> : null}
      {open && rows.length > 0 ? (
        <div className="mt-2 overflow-x-auto rounded-lg border border-admin-border/60">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-admin-border/40 text-left text-admin-text-dim">
                <th className="px-2 py-1.5">{t("payments.ledger.time")}</th>
                <th className="px-2 py-1.5">{t("payments.ledger.account")}</th>
                <th className="px-2 py-1.5">{t("payments.ledger.dir")}</th>
                <th className="px-2 py-1.5">{t("payments.ledger.amount")}</th>
                <th className="px-2 py-1.5">{t("payments.ledger.ref")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row._id} className="border-b border-admin-border/30">
                  <td className="whitespace-nowrap px-2 py-1.5">
                    {row.created_at ? format(new Date(row.created_at), "MM-dd HH:mm") : "—"}
                  </td>
                  <td className="px-2 py-1.5">{row.account}</td>
                  <td className="px-2 py-1.5">{row.direction}</td>
                  <td className="px-2 py-1.5 font-mono">{eur(row.amount_cents)}</td>
                  <td className="px-2 py-1.5 font-mono text-[10px] opacity-70">
                    {row.ref_type}/{row.ref_id?.slice(-6)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
