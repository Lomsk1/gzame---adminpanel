import { useCallback, useEffect, useState } from "react";
import { Flag, RefreshCw } from "lucide-react";
import {
  AdminButton,
  AdminCard,
  AdminPageHeader,
  AdminPageShell,
} from "../../components/admin";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { countryToFlag, getCountryName } from "../../lib/countries";
import { useAdminT } from "../../store/locale/locale";
import { toast } from "sonner";

type RequestRow = {
  _id: string;
  from_country?: string;
  to_country: string;
  reason: string;
  user_note?: string;
  status: string;
  created_at: string;
  user_id?: {
    _id: string;
    nickname?: string;
    email?: string;
    signup_ip_country?: string;
  };
  profile?: { country?: string } | null;
};

export default function CountryChangesPage() {
  const { t } = useAdminT();
  const [status, setStatus] = useState<"pending" | "approved" | "rejected" | "all">(
    "pending",
  );
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axiosAuth.get<{ data: RequestRow[] }>(
        "/api/v1/auth/country-change-requests",
        { params: { status, limit: 50 } },
      );
      setRows(res.data.data ?? []);
    } catch (err) {
      setError(adminErrorMessage(err, "Failed to load requests"));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function review(id: string, decision: "approved" | "rejected") {
    const admin_note = (notes[id] ?? "").trim();
    if (!admin_note) {
      toast.error(t("pages.countryChanges.adminNote"));
      return;
    }
    setBusyId(id);
    try {
      await axiosAuth.patch(`/api/v1/auth/country-change-requests/${id}`, {
        decision,
        admin_note,
      });
      toast.success(decision === "approved" ? "Approved" : "Rejected");
      await load();
    } catch (err) {
      toast.error(adminErrorMessage(err, "Review failed"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AdminPageShell maxWidthClass="max-w-5xl" className="space-y-5">
      <AdminPageHeader
        title={t("pages.countryChanges.title")}
        description={t("pages.countryChanges.subtitle")}
        icon={<Flag className="h-5 w-5" />}
        actions={
          <AdminButton size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </AdminButton>
        }
      />

      <div className="flex gap-1 rounded-lg border border-admin-border p-0.5 w-fit">
        {(["pending", "approved", "rejected", "all"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={`rounded-md px-3 py-1.5 text-[10px] font-bold uppercase ${
              status === s
                ? "bg-admin-primary/20 text-admin-primary"
                : "text-admin-text-dim hover:text-admin-text"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {error ? (
        <AdminCard className="border-admin-error/40 text-sm text-admin-error">{error}</AdminCard>
      ) : null}

      {loading ? (
        <p className="text-sm text-admin-text-dim">Loading…</p>
      ) : rows.length === 0 ? (
        <AdminCard className="text-sm text-admin-text-dim">
          {t("pages.countryChanges.empty")}
        </AdminCard>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const user =
              typeof row.user_id === "object" && row.user_id ? row.user_id : null;
            return (
              <AdminCard key={row._id} className="space-y-3 !p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-admin-text">
                      {user?.nickname ?? "User"}{" "}
                      <span className="text-admin-text-dim font-normal">
                        {user?.email ?? ""}
                      </span>
                    </p>
                    <p className="text-[10px] text-admin-text-dim mt-0.5">
                      {new Date(row.created_at).toLocaleString()} · {row.status}
                    </p>
                  </div>
                  <div className="text-xs font-mono text-admin-text">
                    {row.from_country
                      ? `${countryToFlag(row.from_country)} ${row.from_country}`
                      : "—"}{" "}
                    → {countryToFlag(row.to_country)} {row.to_country}
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-3 text-xs">
                  <div>
                    <p className="text-[10px] uppercase text-admin-text-dim">
                      {t("pages.countryChanges.reason")}
                    </p>
                    <p className="text-admin-text">{row.reason}</p>
                    {row.user_note ? (
                      <p className="text-admin-text-dim mt-1 italic">{row.user_note}</p>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-admin-text-dim">
                      {t("pages.countryChanges.declared")}
                    </p>
                    <p className="text-admin-text">
                      {row.profile?.country
                        ? `${countryToFlag(row.profile.country)} ${getCountryName(row.profile.country)}`
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-admin-text-dim">
                      {t("pages.countryChanges.signupIpCountry")}
                    </p>
                    <p className="text-admin-text">
                      {user?.signup_ip_country
                        ? `${countryToFlag(user.signup_ip_country)} ${getCountryName(user.signup_ip_country)}`
                        : "—"}
                    </p>
                  </div>
                </div>

                {row.status === "pending" ? (
                  <div className="space-y-2 border-t border-admin-border/50 pt-3">
                    <label className="block text-[10px] font-bold uppercase text-admin-text-dim">
                      {t("pages.countryChanges.adminNote")}
                    </label>
                    <textarea
                      value={notes[row._id] ?? ""}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [row._id]: e.target.value }))
                      }
                      rows={2}
                      className="w-full rounded-lg border border-admin-border bg-admin-bg px-3 py-2 text-sm text-admin-text"
                    />
                    <div className="flex gap-2">
                      <AdminButton
                        size="sm"
                        disabled={busyId === row._id}
                        onClick={() => void review(row._id, "approved")}
                      >
                        {t("pages.countryChanges.approve")}
                      </AdminButton>
                      <AdminButton
                        size="sm"
                        variant="secondary"
                        disabled={busyId === row._id}
                        onClick={() => void review(row._id, "rejected")}
                      >
                        {t("pages.countryChanges.reject")}
                      </AdminButton>
                    </div>
                  </div>
                ) : null}
              </AdminCard>
            );
          })}
        </div>
      )}
    </AdminPageShell>
  );
}
