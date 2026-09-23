import { Link } from "react-router";
import useSWR from "swr";
import { ArrowRight, Network } from "lucide-react";
import axiosAuth from "../../helper/axios";
import { AdminCard } from "../admin";
import { useAdminT } from "../../store/locale/locale";

type SignupIpCluster = {
  ip: string;
  count: number;
  latestSignup: string;
  nicknames: string[];
  flags?: string[];
};

type SignupIpClustersResponse = {
  status: string;
  result: number;
  total?: number;
  data: SignupIpCluster[];
  summary?: {
    sharedIpGroups: number;
    highVolumeGroups: number;
  };
};

const fetcher = (url: string) => axiosAuth.get(url).then((res) => res.data);

export function SignupIpClustersCard() {
  const { t } = useAdminT();
  const { data, isLoading } = useSWR<SignupIpClustersResponse>(
    "/api/v1/auth/users/signup-ip-clusters?minCount=2&limit=5",
    fetcher,
    {
      revalidateOnFocus: false,
      dedupingInterval: 60_000,
    },
  );

  const clusters = data?.data ?? [];
  const shared = data?.summary?.sharedIpGroups ?? data?.total ?? clusters.length;

  return (
    <AdminCard padding="md" className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Network className="h-4 w-4 text-admin-warning" />
            <h3 className="text-sm font-semibold text-admin-text">
              {t("pages.users.ipClustersTitle")}
            </h3>
          </div>
          <p className="text-[11px] text-admin-text-dim">
            {t("pages.users.ipClustersHint")}
          </p>
        </div>
        <Link
          to="/users/ip-intel"
          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-admin-primary hover:underline"
        >
          {t("pages.users.ipClustersOpen")}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-lg border border-admin-border/20 bg-admin-panel/10"
            />
          ))}
        </div>
      ) : clusters.length === 0 ? (
        <p className="py-4 text-center text-[11px] italic text-admin-text-dim">
          {t("pages.users.ipClustersEmpty")}
        </p>
      ) : (
        <>
          <p className="text-[11px] text-admin-text-dim">
            {t("pages.users.ipClustersSummary", { count: shared })}
          </p>
          <ul className="space-y-2">
            {clusters.slice(0, 5).map((cluster) => (
              <li key={cluster.ip}>
                <Link
                  to={`/users/ip-intel?ip=${encodeURIComponent(cluster.ip)}`}
                  className="block w-full rounded-lg border border-admin-border/40 bg-admin-bg/30 px-3 py-2 text-left transition-colors hover:border-admin-warning/40 hover:bg-admin-warning/5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[11px] text-admin-text">
                      {cluster.ip}
                    </span>
                    <span className="shrink-0 rounded border border-admin-warning/30 bg-admin-warning/10 px-1.5 py-0.5 text-[10px] font-semibold text-admin-warning">
                      {t("pages.users.ipClusterCount", { count: cluster.count })}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[10px] text-admin-text-dim">
                    {cluster.nicknames.join(", ")}
                    {cluster.count > cluster.nicknames.length ? "…" : ""}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </AdminCard>
  );
}
