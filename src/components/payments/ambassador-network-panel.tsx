import { useState } from "react";
import axiosAuth from "../../helper/axios";
import type { AdminMessages } from "../../i18n/translations";
import { GlassCard } from "../cards/card-glass";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { marketplacePaused } from "../../store/product/productFlags";

type NetworkRollup = {
  specialists?: number;
  active_clients?: number;
  paying_subscribers?: number;
  subscriber_acquisition_count?: number;
  marketplace_volume_cents?: number;
  marketplace_earnings_cents?: number;
};

type RecruitMetrics = {
  active_clients?: number;
  paying_subscribers?: number;
  booking_count?: number;
  booking_volume_cents?: number;
};

export type AmbassadorRow = {
  _id: string;
  name?: string;
  ambassador_referral_code?: string;
  referral_code?: string;
  ambassador_country_code?: string;
  network?: NetworkRollup;
};

export type RecruitRow = {
  _id: string;
  name?: string;
  kyc_status?: string;
  referred_by_specialist_id?: { name?: string } | string;
  metrics?: RecruitMetrics | null;
};

type AttributedClient = {
  _id: string;
  status: string;
  attributed_at: string | null;
  specialist: { id: string; name: string };
  user: {
    id: string;
    nickname: string | null;
    email: string | null;
    is_subscribed: boolean;
    subscription_status: string | null;
  };
};

type Props = {
  ambassadors: { ambassadors?: AmbassadorRow[]; recruits?: RecruitRow[] } | null;
  t: (key: keyof AdminMessages, params?: Record<string, string | number>) => string;
  eur: (cents: number) => string;
  onChanged: () => void;
};

export function AmbassadorNetworkPanel({ ambassadors, t, eur, onChanged }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [clients, setClients] = useState<AttributedClient[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [clearingId, setClearingId] = useState<string | null>(null);
  const [pendingClear, setPendingClear] = useState<AttributedClient | null>(null);

  const selected = (ambassadors?.ambassadors ?? []).find((a) => String(a._id) === selectedId);
  const paused = marketplacePaused();

  const loadClients = async (ambassadorId: string) => {
    if (selectedId === ambassadorId) {
      setSelectedId(null);
      setClients([]);
      return;
    }
    setSelectedId(ambassadorId);
    setLoadingClients(true);
    try {
      const res = await axiosAuth.get<{
        data: { clients: AttributedClient[] };
      }>(`/api/v1/stats/payments/ambassadors/${ambassadorId}/attributed-clients?limit=50`);
      setClients(res.data.data.clients ?? []);
    } catch {
      setClients([]);
    } finally {
      setLoadingClients(false);
    }
  };

  const clearAttribution = async (linkId: string) => {
    setClearingId(linkId);
    try {
      await axiosAuth.patch(`/api/v1/stats/payments/attributed-links/${linkId}`, {
        action: "clear",
      });
      setClients((prev) => prev.filter((c) => c._id !== linkId));
      onChanged();
    } finally {
      setClearingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <GlassCard className="p-4">
          <h2 className="font-bold text-admin-text mb-2">
            {t("payments.ambassadors.title", {
              count: ambassadors?.ambassadors?.length ?? 0,
            })}
          </h2>
          <p className="text-xs text-admin-text-dim mb-3">{t("payments.ambassadors.desc")}</p>
          <ul className="space-y-3 text-sm">
            {(ambassadors?.ambassadors ?? []).length === 0 ? (
              <li className="py-6 text-center text-sm text-admin-text-dim">
                {t("common.noResults")}
              </li>
            ) : (
              (ambassadors?.ambassadors ?? []).map((a) => {
                const network = a.network ?? {};
                const isOpen = selectedId === String(a._id);
                return (
                  <li
                    key={String(a._id)}
                    className="border-b border-admin-border/40 py-2 space-y-1"
                  >
                    <div className="flex justify-between gap-3">
                      <span className="font-medium">{String(a.name)}</span>
                      <span className="text-admin-text-dim font-mono text-xs text-right">
                        {String(a.referral_code ?? a.ambassador_referral_code ?? "—")}
                        {a.ambassador_country_code
                          ? ` · ${String(a.ambassador_country_code)}`
                          : ""}
                      </span>
                    </div>
                    <div className="text-xs text-admin-text-dim">
                      {t("payments.ambassadors.network", {
                        specialists: network.specialists ?? 0,
                        clients: network.active_clients ?? 0,
                        subs: network.paying_subscribers ?? 0,
                        acq: network.subscriber_acquisition_count ?? 0,
                      })}
                    </div>
                    {paused ? null : (
                    <div className="text-xs text-admin-text-dim">
                      {t("payments.ambassadors.volume", {
                        volume: eur(network.marketplace_volume_cents ?? 0),
                        earnings: eur(network.marketplace_earnings_cents ?? 0),
                      })}
                    </div>
                    )}
                    <button
                      type="button"
                      className="text-xs text-admin-primary font-semibold"
                      onClick={() => void loadClients(String(a._id))}
                    >
                      {isOpen
                        ? t("payments.ambassadors.hideClients")
                        : t("payments.ambassadors.viewClients")}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </GlassCard>

        <GlassCard className="p-4">
          <h2 className="font-bold text-admin-text mb-2">
            {t("payments.recruits.title", {
              count: ambassadors?.recruits?.length ?? 0,
            })}
          </h2>
          <ul className="space-y-2 text-sm">
            {(ambassadors?.recruits ?? []).length === 0 ? (
              <li className="py-6 text-center text-sm text-admin-text-dim">
                {t("common.noResults")}
              </li>
            ) : (
              (ambassadors?.recruits ?? []).map((r) => {
                const ref = r.referred_by_specialist_id as { name?: string } | undefined;
                const m = r.metrics;
                return (
                  <li key={String(r._id)} className="border-b border-admin-border/40 py-2">
                    <div className="font-medium">{String(r.name)}</div>
                    <div className="text-xs text-admin-text-dim">
                      {t("payments.recruits.referredBy", {
                        name: ref?.name ?? "—",
                        kyc: String(r.kyc_status ?? "none"),
                      })}
                    </div>
                    {m ? (
                      <div className="text-xs text-admin-text-dim mt-1">
                        {t("payments.recruits.metrics", {
                          clients: m.active_clients ?? 0,
                          subs: m.paying_subscribers ?? 0,
                          bookings: m.booking_count ?? 0,
                          volume: eur(m.booking_volume_cents ?? 0),
                        })}
                      </div>
                    ) : null}
                  </li>
                );
              })
            )}
          </ul>
        </GlassCard>
      </div>

      {selectedId ? (
        <GlassCard className="p-4 overflow-x-auto">
          <h2 className="font-bold text-admin-text mb-3">
            {t("payments.ambassadors.clientsTitle", {
              name: String(selected?.name ?? ""),
            })}
          </h2>
          {loadingClients ? (
            <p className="text-sm text-admin-text-dim">{t("common.loading")}</p>
          ) : clients.length === 0 ? (
            <p className="text-sm text-admin-text-dim">
              {t("payments.ambassadors.clientsEmpty")}
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-admin-text-dim border-b border-admin-border">
                  <th className="py-2 pr-3">{t("payments.ambassadors.clientCols.user")}</th>
                  <th className="py-2 pr-3">
                    {t("payments.ambassadors.clientCols.specialist")}
                  </th>
                  <th className="py-2 pr-3">{t("payments.ambassadors.clientCols.status")}</th>
                  <th className="py-2 pr-3">{t("payments.ambassadors.clientCols.sub")}</th>
                  <th className="py-2 pr-3">
                    {t("payments.ambassadors.clientCols.attributed")}
                  </th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c._id} className="border-b border-admin-border/40">
                    <td className="py-2 pr-3">
                      <div>{c.user.nickname || c.user.email || c.user.id}</div>
                      {c.user.email && c.user.nickname ? (
                        <div className="text-xs text-admin-text-dim">{c.user.email}</div>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3">{c.specialist.name}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{c.status}</td>
                    <td className="py-2 pr-3">
                      {c.user.is_subscribed
                        ? t("payments.ambassadors.subscribed")
                        : t("payments.ambassadors.notSubscribed")}
                      {c.user.subscription_status
                        ? ` · ${c.user.subscription_status}`
                        : ""}
                    </td>
                    <td className="py-2 pr-3 text-xs">
                      {c.attributed_at
                        ? new Date(c.attributed_at).toLocaleDateString()
                        : "—"}
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        className="text-xs text-red-400 font-semibold disabled:opacity-50"
                        disabled={clearingId === c._id}
                        onClick={() => setPendingClear(c)}
                      >
                        {t("payments.ambassadors.clearAttr")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </GlassCard>
      ) : null}

      <ConfirmDialog
        open={pendingClear !== null}
        title={t("payments.ambassadors.clearTitle")}
        message={t("payments.ambassadors.clearDesc", {
          client: pendingClear?.user.nickname ?? pendingClear?.user.email ?? "—",
          specialist: pendingClear?.specialist.name ?? "—",
        })}
        confirmLabel={t("payments.ambassadors.clearAttr")}
        variant="danger"
        loading={clearingId !== null}
        onCancel={() => setPendingClear(null)}
        onConfirm={() => {
          if (!pendingClear) return;
          void clearAttribution(pendingClear._id)
            .catch(() => undefined)
            .finally(() => setPendingClear(null));
        }}
      />
    </div>
  );
}
