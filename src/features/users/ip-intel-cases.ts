import type { SignupIpCluster } from "../../types/user/signup-ip";
import { downloadBlob } from "../../helper/admin-error";

const STORAGE_KEY = "gzame.ipIntel.cases.v1";

export type IpIntelCase = {
  ip: string;
  note: string;
  status: "open" | "watching" | "resolved";
  updatedAt: string;
};

export function loadIpCases(): Record<string, IpIntelCase> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, IpIntelCase>;
  } catch {
    return {};
  }
}

export function saveIpCase(entry: IpIntelCase): void {
  const all = loadIpCases();
  all[entry.ip] = entry;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

export function downloadIpClustersCsv(rows: SignupIpCluster[]): void {
  const header = [
    "cluster_id",
    "count",
    "active",
    "blocked",
    "inactive",
    "pending_psychotype",
    "unverified_email",
    "flags",
    "earliest",
    "latest",
    "nicknames",
    "emails",
  ];
  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [
        r.clusterId ?? r.ip,
        r.count,
        r.activeCount,
        r.blockedCount,
        r.inactiveCount,
        r.pendingPsychotypeCount,
        r.unverifiedEmailCount,
        r.flags.join("|"),
        r.earliestSignup,
        r.latestSignup,
        r.nicknames.join("|"),
        r.emails.join("|"),
      ]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(","),
    ),
  ];
  downloadBlob(
    new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" }),
    `gzame-ip-clusters-${new Date().toISOString().slice(0, 10)}.csv`,
  );
}

export function buildInvestigationPack(cluster: SignupIpCluster, note?: string): string {
  const clusterId = cluster.clusterId ?? cluster.ip;
  return [
    `Signup IP cluster investigation pack`,
    `Cluster: ${clusterId}`,
    `Accounts: ${cluster.count} (A${cluster.activeCount}/I${cluster.inactiveCount}/B${cluster.blockedCount})`,
    `Flags: ${cluster.flags.join(", ") || "none"}`,
    `Earliest: ${cluster.earliestSignup}`,
    `Latest: ${cluster.latestSignup}`,
    `Nicknames: ${cluster.nicknames.join(", ")}`,
    `Emails: ${cluster.emails.join(", ")}`,
    note ? `Note: ${note}` : "",
    `Users filter: /users?signup_ip=${encodeURIComponent(clusterId)}`,
    `Moderation: /moderation`,
  ]
    .filter(Boolean)
    .join("\n");
}
