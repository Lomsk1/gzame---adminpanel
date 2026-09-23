import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Link,
  useLoaderData,
  useNavigate,
  useSearchParams,
} from "react-router";
import useSWR from "swr";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Flag,
  Network,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  AdminBadge,
  AdminCard,
  AdminPageHeader,
  AdminPageShell,
  AdminTable,
  AdminTableBody,
  AdminTableHead,
  AdminTd,
  AdminTh,
  AdminToolbar,
  AdminTr,
} from "../../components/admin";
import { MetricCard } from "../../components/ui/psychotypeBadge";
import { PsychotypeBadge } from "../../components/ui/psychotypeBadge";
import axiosAuth from "../../helper/axios";
import { useAdminT } from "../../store/locale/locale";
import type { AdminMessages } from "../../i18n/translations";
import type {
  SignupIpCluster,
  SignupIpClustersResponse,
  SignupIpFlag,
  SignupIpPeersResponse,
} from "../../types/user/signup-ip";
import type { Psychotype } from "../../types/user/user";

const FLAG_OPTIONS: Array<SignupIpFlag | ""> = [
  "",
  "MULTI_ACCOUNT",
  "HIGH_VOLUME",
  "ALL_PENDING",
  "LOW_VERIFICATION",
  "FRESH_BURST",
];

const FLAG_TONE: Record<SignupIpFlag, "warning" | "error" | "default" | "success"> = {
  MULTI_ACCOUNT: "warning",
  HIGH_VOLUME: "error",
  ALL_PENDING: "warning",
  LOW_VERIFICATION: "warning",
  FRESH_BURST: "error",
};

const fetcher = (url: string) => axiosAuth.get(url).then((res) => res.data);

function formatWhen(value?: string) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function flagLabelKey(flag: SignupIpFlag): keyof AdminMessages {
  const map: Record<SignupIpFlag, keyof AdminMessages> = {
    MULTI_ACCOUNT: "ipIntel.flag.multiAccount",
    HIGH_VOLUME: "ipIntel.flag.highVolume",
    ALL_PENDING: "ipIntel.flag.allPending",
    LOW_VERIFICATION: "ipIntel.flag.lowVerification",
    FRESH_BURST: "ipIntel.flag.freshBurst",
  };
  return map[flag];
}

export default function SignupIpIntelPage() {
  const { t } = useAdminT();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    clusters: initialClusters,
    initialSearch,
    initialMinCount,
    initialFlag,
    initialIp,
  } = useLoaderData() as {
    clusters: SignupIpClustersResponse;
    initialSearch: string;
    initialMinCount: string;
    initialFlag: string;
    initialIp: string;
  };

  const [searchInput, setSearchInput] = useState(initialSearch);
  const [minCount, setMinCount] = useState(initialMinCount || "2");
  const [flag, setFlag] = useState(initialFlag);
  const [selectedIp, setSelectedIp] = useState(initialIp);

  useEffect(() => {
    setSearchInput(initialSearch);
    setMinCount(initialMinCount || "2");
    setFlag(initialFlag);
    setSelectedIp(initialIp);
  }, [initialSearch, initialMinCount, initialFlag, initialIp]);

  const data = initialClusters?.data ?? [];
  const summary = initialClusters?.summary;
  const total = initialClusters?.total ?? 0;
  const page = initialClusters?.page ?? 1;
  const limit = initialClusters?.limit ?? 25;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const selectedCluster = useMemo(
    () => data.find((row) => row.ip === selectedIp) ?? null,
    [data, selectedIp],
  );

  const { data: peersResponse, isLoading: peersLoading } =
    useSWR<SignupIpPeersResponse>(
      selectedIp
        ? `/api/v1/auth/users/by-signup-ip?ip=${encodeURIComponent(selectedIp)}`
        : null,
      fetcher,
      { revalidateOnFocus: false, dedupingInterval: 30_000 },
    );

  const peers = peersResponse?.data ?? [];
  const peerFlags = peersResponse?.flags ?? selectedCluster?.flags ?? [];

  const detailCounts = useMemo(() => {
    if (selectedCluster) {
      return {
        accounts: selectedCluster.count,
        active: selectedCluster.activeCount,
        pending: selectedCluster.pendingPsychotypeCount,
        unverified: selectedCluster.unverifiedEmailCount,
        earliest: selectedCluster.earliestSignup,
        latest: selectedCluster.latestSignup,
      };
    }
    if (!peers.length) {
      return {
        accounts: peersResponse?.result ?? 0,
        active: 0,
        pending: 0,
        unverified: 0,
        earliest: undefined as string | undefined,
        latest: undefined as string | undefined,
      };
    }
    const sorted = [...peers].sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
    return {
      accounts: peers.length,
      active: peers.filter((u) => u.status === "active").length,
      pending: peers.filter(
        (u) => !u.psychotype || u.psychotype === "PENDING",
      ).length,
      unverified: peers.filter((u) => !u.email_activation).length,
      earliest: sorted[0]?.created_at,
      latest: sorted[sorted.length - 1]?.created_at,
    };
  }, [selectedCluster, peers, peersResponse?.result]);

  const applyFilters = useCallback(
    (overrides?: {
      page?: number;
      search?: string;
      minCount?: string;
      flag?: string;
      ip?: string | null;
    }) => {
      const params = new URLSearchParams();
      const nextSearch = overrides?.search ?? searchInput.trim();
      const nextMin = overrides?.minCount ?? minCount;
      const nextFlag = overrides?.flag ?? flag;
      const nextPage = String(overrides?.page ?? 1);
      const nextIp =
        overrides && "ip" in overrides ? overrides.ip : selectedIp || null;

      if (nextSearch) params.set("search", nextSearch);
      if (nextMin && nextMin !== "2") params.set("minCount", nextMin);
      if (nextFlag) params.set("flag", nextFlag);
      if (Number(nextPage) > 1) params.set("page", nextPage);
      if (nextIp) params.set("ip", nextIp);
      setSearchParams(params);
    },
    [searchInput, minCount, flag, selectedIp, setSearchParams],
  );

  const selectIp = (ip: string) => {
    setSelectedIp(ip);
    applyFilters({ ip, page });
  };

  const clearSelection = () => {
    setSelectedIp("");
    applyFilters({ ip: null, page });
  };

  const copyIp = async (ip: string) => {
    try {
      await navigator.clipboard.writeText(ip);
      toast.success(t("ipIntel.copied"));
    } catch {
      toast.error(t("ipIntel.copyFailed"));
    }
  };

  const openInUsers = (ip: string) => {
    navigate(`/users?signup_ip=${encodeURIComponent(ip)}`);
  };

  return (
    <AdminPageShell className="space-y-6">
      <AdminPageHeader
        title={t("ipIntel.title")}
        description={t("ipIntel.subtitle")}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={t("ipIntel.stats.groups")}
          value={summary?.totalGroups ?? 0}
          variant="primary"
        />
        <MetricCard
          label={t("ipIntel.stats.shared")}
          value={summary?.sharedIpGroups ?? 0}
          variant="warning"
        />
        <MetricCard
          label={t("ipIntel.stats.highVolume")}
          value={summary?.highVolumeGroups ?? 0}
          variant="error"
        />
        <MetricCard
          label={t("ipIntel.stats.maxOnIp")}
          value={summary?.maxAccountsOnIp ?? 0}
          variant="accent"
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <AdminCard padding="none" className="overflow-hidden">
            <AdminToolbar
              className="rounded-none border-x-0 border-t-0"
              left={
                <div className="flex items-center gap-2">
                  <Network className="h-4 w-4 text-admin-primary" />
                  <h2 className="text-sm font-semibold text-admin-text">
                    {t("ipIntel.groupsTitle")}
                  </h2>
                </div>
              }
              right={
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    applyFilters({ page: 1 });
                  }}
                >
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-admin-text-muted" />
                    <input
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder={t("ipIntel.searchPlaceholder")}
                      className="w-44 rounded-lg border border-admin-border bg-admin-elevated py-2 pl-8 pr-3 text-[11px] text-admin-text outline-none placeholder:text-admin-text-muted focus:border-admin-primary focus:ring-2 focus:ring-admin-primary/20"
                    />
                  </div>
                  <select
                    value={minCount}
                    onChange={(e) => {
                      setMinCount(e.target.value);
                      applyFilters({ minCount: e.target.value, page: 1 });
                    }}
                    className="rounded-lg border border-admin-border bg-admin-elevated px-2 py-2 text-[11px] text-admin-text outline-none focus:border-admin-primary"
                  >
                    <option value="1">{t("ipIntel.minCount1")}</option>
                    <option value="2">{t("ipIntel.minCount2")}</option>
                    <option value="3">{t("ipIntel.minCount3")}</option>
                    <option value="5">{t("ipIntel.minCount5")}</option>
                  </select>
                  <select
                    value={flag}
                    onChange={(e) => {
                      setFlag(e.target.value);
                      applyFilters({ flag: e.target.value, page: 1 });
                    }}
                    className="rounded-lg border border-admin-border bg-admin-elevated px-2 py-2 text-[11px] text-admin-text outline-none focus:border-admin-primary"
                  >
                    {FLAG_OPTIONS.map((value) => (
                      <option key={value || "all"} value={value}>
                        {value
                          ? t(flagLabelKey(value))
                          : t("ipIntel.allFlags")}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="rounded-lg bg-admin-primary/15 px-3 py-2 text-[11px] font-semibold text-admin-primary hover:bg-admin-primary/25"
                  >
                    {t("common.apply")}
                  </button>
                </form>
              }
            >
              {null}
            </AdminToolbar>

            <div className="flex flex-wrap gap-1.5 border-b border-admin-border/40 px-4 py-2">
              {FLAG_OPTIONS.filter(Boolean).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    const next = flag === value ? "" : value;
                    setFlag(next);
                    applyFilters({ flag: next, page: 1 });
                  }}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                    flag === value
                      ? "border-admin-warning/40 bg-admin-warning/15 text-admin-warning"
                      : "border-admin-border/50 text-admin-text-dim hover:border-admin-border hover:text-admin-text"
                  }`}
                >
                  <Flag className="h-3 w-3" />
                  {t(flagLabelKey(value as SignupIpFlag))}
                </button>
              ))}
            </div>

            <AdminTable className="max-h-[32rem] rounded-none border-x-0 border-b-0">
              <AdminTableHead>
                <tr>
                  <AdminTh>{t("ipIntel.col.ip")}</AdminTh>
                  <AdminTh>{t("ipIntel.col.accounts")}</AdminTh>
                  <AdminTh>{t("ipIntel.col.flags")}</AdminTh>
                  <AdminTh>{t("ipIntel.col.latest")}</AdminTh>
                  <AdminTh className="text-right">{t("ipIntel.col.actions")}</AdminTh>
                </tr>
              </AdminTableHead>
              <AdminTableBody>
                {data.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-16 text-center text-sm text-admin-text-dim"
                    >
                      {t("ipIntel.empty")}
                    </td>
                  </tr>
                ) : (
                  data.map((row) => (
                    <ClusterRow
                      key={row.ip}
                      row={row}
                      selected={selectedIp === row.ip}
                      onSelect={() => selectIp(row.ip)}
                      onCopy={() => copyIp(row.ip)}
                      onOpenUsers={() => openInUsers(row.ip)}
                    />
                  ))
                )}
              </AdminTableBody>
            </AdminTable>

            {totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-admin-border/40 px-4 py-3">
                <p className="text-[11px] text-admin-text-dim">
                  {t("ipIntel.pagination", {
                    page,
                    totalPages,
                    total,
                  })}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => applyFilters({ page: page - 1 })}
                    className="inline-flex items-center gap-1 rounded-lg border border-admin-border px-2.5 py-1.5 text-[11px] text-admin-text disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    {t("common.previous")}
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => applyFilters({ page: page + 1 })}
                    className="inline-flex items-center gap-1 rounded-lg border border-admin-border px-2.5 py-1.5 text-[11px] text-admin-text disabled:opacity-40"
                  >
                    {t("common.next")}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : null}
          </AdminCard>
        </div>

        <div className="space-y-4 xl:col-span-5">
          <AdminCard padding="md" className="space-y-4">
            {!selectedIp ? (
              <div className="flex min-h-72 flex-col items-center justify-center gap-2 text-center">
                <Network className="h-8 w-8 text-admin-text-muted" />
                <p className="text-sm font-semibold text-admin-text">
                  {t("ipIntel.detailEmptyTitle")}
                </p>
                <p className="max-w-xs text-[12px] text-admin-text-dim">
                  {t("ipIntel.detailEmptyHint")}
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-admin-text-muted">
                      {t("ipIntel.detailTitle")}
                    </p>
                    <p className="truncate font-mono text-sm text-admin-text">
                      {selectedIp}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="rounded-lg p-1.5 text-admin-text-dim hover:bg-admin-elevated hover:text-admin-text"
                    aria-label={t("common.close")}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {peerFlags.length === 0 ? (
                    <AdminBadge tone="default">{t("ipIntel.noFlags")}</AdminBadge>
                  ) : (
                    peerFlags.map((f) => (
                      <AdminBadge key={f} tone={FLAG_TONE[f] ?? "default"}>
                        {t(flagLabelKey(f))}
                      </AdminBadge>
                    ))
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <MiniStat
                    label={t("ipIntel.col.accounts")}
                    value={String(detailCounts.accounts || "—")}
                  />
                  <MiniStat
                    label={t("ipIntel.detail.active")}
                    value={String(detailCounts.active)}
                  />
                  <MiniStat
                    label={t("ipIntel.detail.pending")}
                    value={String(detailCounts.pending)}
                  />
                  <MiniStat
                    label={t("ipIntel.detail.unverified")}
                    value={String(detailCounts.unverified)}
                  />
                </div>

                <div className="space-y-1 text-[11px] font-mono text-admin-text-dim">
                  <p>
                    {t("ipIntel.detail.first")}:{" "}
                    <span className="text-admin-text">
                      {formatWhen(detailCounts.earliest)}
                    </span>
                  </p>
                  <p>
                    {t("ipIntel.detail.latest")}:{" "}
                    <span className="text-admin-text">
                      {formatWhen(detailCounts.latest)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyIp(selectedIp)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-admin-border px-3 py-2 text-[11px] font-semibold text-admin-text hover:bg-admin-elevated"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {t("ipIntel.copyIp")}
                  </button>
                  <button
                    type="button"
                    onClick={() => openInUsers(selectedIp)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-admin-primary/30 bg-admin-primary/10 px-3 py-2 text-[11px] font-semibold text-admin-primary hover:bg-admin-primary/20"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {t("ipIntel.openInUsers")}
                  </button>
                </div>

                <div className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-admin-text-muted">
                    {t("ipIntel.accountsOnIp")}
                  </p>
                  {peersLoading ? (
                    <div className="space-y-2">
                      {[...Array(4)].map((_, i) => (
                        <div
                          key={i}
                          className="h-14 animate-pulse rounded-lg border border-admin-border/20 bg-admin-panel/10"
                        />
                      ))}
                    </div>
                  ) : peers.length === 0 ? (
                    <p className="py-6 text-center text-[12px] text-admin-text-dim">
                      {t("ipIntel.noPeers")}
                    </p>
                  ) : (
                    <ul className="max-h-[28rem] space-y-2 overflow-y-auto custom-scrollbar pr-1">
                      {peers.map((user) => (
                        <li
                          key={user._id}
                          className="rounded-lg border border-admin-border/40 bg-admin-bg/30 px-3 py-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-[13px] font-semibold text-admin-text">
                                  {user.nickname}
                                </span>
                                <span className="shrink-0 rounded border border-admin-primary/20 bg-admin-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-admin-primary">
                                  L{user.currentLevel}
                                </span>
                              </div>
                              <p className="truncate font-mono text-[10px] text-admin-text-dim">
                                {user.email}
                              </p>
                            </div>
                            <StatusChip status={user.status} />
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <PsychotypeBadge
                              type={(user.psychotype as Psychotype) || "PENDING"}
                            />
                            <span
                              className={`text-[10px] font-semibold ${
                                user.email_activation
                                  ? "text-admin-success"
                                  : "text-admin-error"
                              }`}
                            >
                              {user.email_activation
                                ? t("ipIntel.emailVerified")
                                : t("ipIntel.emailUnverified")}
                            </span>
                            <span className="font-mono text-[10px] text-admin-text-dim">
                              {formatWhen(user.created_at)}
                            </span>
                            <span className="font-mono text-[10px] text-admin-warning">
                              {user.currentStreakDays}d
                            </span>
                          </div>
                          <div className="mt-2">
                            <Link
                              to="/users"
                              state={{ openUserId: user._id }}
                              className="text-[11px] font-semibold text-admin-primary hover:underline"
                            >
                              {t("ipIntel.openDossier")} →
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </AdminCard>
        </div>
      </div>
    </AdminPageShell>
  );
}

function ClusterRow({
  row,
  selected,
  onSelect,
  onCopy,
  onOpenUsers,
}: {
  row: SignupIpCluster;
  selected: boolean;
  onSelect: () => void;
  onCopy: () => void;
  onOpenUsers: () => void;
}) {
  const { t } = useAdminT();
  return (
    <AdminTr
      onClick={onSelect}
      className={`group cursor-pointer ${
        selected ? "bg-admin-primary/8" : ""
      }`}
    >
      <AdminTd>
        <div className="space-y-1">
          <p className="font-mono text-[11px] text-admin-text">{row.ip}</p>
          <p className="truncate text-[10px] text-admin-text-dim">
            {row.nicknames.slice(0, 3).join(", ")}
            {row.count > 3 ? ` +${row.count - 3}` : ""}
          </p>
        </div>
      </AdminTd>
      <AdminTd>
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-admin-text">{row.count}</p>
          <p className="text-[10px] text-admin-text-dim">
            {row.activeCount}A · {row.inactiveCount}I · {row.blockedCount}B
          </p>
        </div>
      </AdminTd>
      <AdminTd>
        <div className="flex max-w-[14rem] flex-wrap gap-1">
          {row.flags.length === 0 ? (
            <span className="text-[10px] text-admin-text-dim">—</span>
          ) : (
            row.flags.map((f) => (
              <AdminBadge key={f} tone={FLAG_TONE[f] ?? "default"}>
                {t(flagLabelKey(f))}
              </AdminBadge>
            ))
          )}
        </div>
      </AdminTd>
      <AdminTd>
        <span className="font-mono text-[10px] text-admin-text-dim">
          {formatWhen(row.latestSignup)}
        </span>
      </AdminTd>
      <AdminTd className="text-right">
        <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCopy();
            }}
            className="rounded p-1.5 text-admin-text-dim hover:bg-admin-elevated hover:text-admin-text"
            title={t("ipIntel.copyIp")}
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenUsers();
            }}
            className="rounded p-1.5 text-admin-text-dim hover:bg-admin-elevated hover:text-admin-primary"
            title={t("ipIntel.openInUsers")}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </AdminTd>
    </AdminTr>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-admin-border/40 bg-admin-bg/30 px-3 py-2">
      <p className="text-[9px] font-semibold uppercase tracking-wider text-admin-text-muted">
        {label}
      </p>
      <p className="mt-0.5 text-sm font-semibold text-admin-text">{value}</p>
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const { t } = useAdminT();
  const tones: Record<string, "success" | "error" | "default"> = {
    active: "success",
    blocked: "error",
    inactive: "default",
  };
  const labelKey =
    `common.status.${status}` as
      | "common.status.active"
      | "common.status.blocked"
      | "common.status.inactive";
  const label = ["active", "blocked", "inactive"].includes(status)
    ? t(labelKey)
    : status;
  return <AdminBadge tone={tones[status] || "default"}>{label}</AdminBadge>;
}
