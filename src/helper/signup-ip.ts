/** Treat missing / sentinel / garbage signup_ip values as unknown for UI. */
const INVALID = new Set(["", "unknown", "undefined", "null", "::", "0.0.0.0"]);

export function isUsableSignupIp(ip?: string | null): ip is string {
  if (ip == null) return false;
  const trimmed = ip.trim();
  if (!trimmed) return false;
  if (INVALID.has(trimmed.toLowerCase())) return false;
  return true;
}

export function displaySignupIp(ip?: string | null): string | null {
  return isUsableSignupIp(ip) ? ip.trim() : null;
}
