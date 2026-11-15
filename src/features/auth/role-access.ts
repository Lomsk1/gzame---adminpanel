import { redirect, type LoaderFunction, type LoaderFunctionArgs } from "react-router";
import useUserStore from "../../store/user/user";
import { requireAdmin } from "./auth.utils";

export type StaffRole = "admin" | "moderator";

export const MODERATOR_HOME = "/moderation";

/** Pages a moderator may open: reading users plus community moderation. No money, AI or system pages. */
const MODERATOR_PATHS = ["/moderation", "/support", "/rooms", "/users", "/users/ip-intel", "/risk"];

export function isStaffRole(role: unknown): role is StaffRole {
  return role === "admin" || role === "moderator";
}

export function canOpenPath(role: unknown, pathname: string): boolean {
  if (role === "admin") return true;
  if (role !== "moderator") return false;
  return MODERATOR_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function useStaffRole(): StaffRole | null {
  const role = useUserStore((s) => s.user?.role);
  return isStaffRole(role) ? role : null;
}

/**
 * Child loaders run in parallel with the root guard, so admin-only loaders confirm the role
 * themselves and send moderators to their home page instead of firing requests that would 403.
 */
export function adminOnlyLoader(loader: LoaderFunction): LoaderFunction {
  return async (args: LoaderFunctionArgs) => {
    const user = await requireAdmin();
    if (user?.role === "moderator") throw redirect(MODERATOR_HOME);
    return loader(args);
  };
}
