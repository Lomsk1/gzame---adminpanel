import Cookies from "js-cookie";

export const AUTH_TOKEN_COOKIE = "auth_token";
/** Legacy location; read once for migration, never written. */
const LEGACY_TOKEN_SESSION = "auth_token";
const LEGACY_BOOTSTRAP_KEY = "admin_auth_bootstrap";

/** Server-verified admin session is trusted in memory for this long before re-checking. */
const VERIFY_TTL_MS = 5 * 60 * 1000;
let adminVerifiedAt = 0;

export function readStoredToken(): string | null {
  const cookie = Cookies.get(AUTH_TOKEN_COOKIE);
  if (cookie) return cookie;

  const legacy = sessionStorage.getItem(LEGACY_TOKEN_SESSION);
  if (legacy) {
    sessionStorage.removeItem(LEGACY_TOKEN_SESSION);
    writeStoredToken(legacy);
    return legacy;
  }
  return null;
}

export function writeStoredToken(token: string): void {
  Cookies.set(AUTH_TOKEN_COOKIE, token, {
    secure: window.location.protocol === "https:",
    sameSite: "strict",
    expires: 7,
  });
}

export function clearStoredToken(): void {
  Cookies.remove(AUTH_TOKEN_COOKIE);
  sessionStorage.removeItem(LEGACY_TOKEN_SESSION);
  sessionStorage.removeItem(LEGACY_BOOTSTRAP_KEY);
  adminVerifiedAt = 0;
}

/** Call only with a role the server just returned (sign-in or /auth/check). */
export function markAdminVerified(): void {
  adminVerifiedAt = Date.now();
}

export function isAdminVerificationFresh(): boolean {
  return adminVerifiedAt > 0 && Date.now() - adminVerifiedAt < VERIFY_TTL_MS;
}

export function isRouterRedirect(err: unknown): err is Response {
  return (
    err instanceof Response &&
    err.status >= 300 &&
    err.status < 400 &&
    err.headers.has("Location")
  );
}
