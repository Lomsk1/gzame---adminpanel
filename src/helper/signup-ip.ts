/**
 * Display signup IP *cluster id* (hash prefix) — never a raw IP.
 * Accepts legacy sentinel garbage and hex cluster/hash values.
 */
const INVALID = new Set(["", "unknown", "undefined", "null", "::", "0.0.0.0"]);

export function isUsableSignupIp(ip?: string | null): ip is string {
  if (ip == null) return false;
  const trimmed = ip.trim();
  if (!trimmed) return false;
  if (INVALID.has(trimmed.toLowerCase())) return false;
  return true;
}

/** Prefer cluster id; fall back to legacy `signup_ip` field (now also a cluster id from API). */
export function displaySignupIp(
  ipOrCluster?: string | null,
  cluster?: string | null,
): string | null {
  if (isUsableSignupIp(cluster)) return cluster.trim();
  return isUsableSignupIp(ipOrCluster) ? ipOrCluster.trim() : null;
}
