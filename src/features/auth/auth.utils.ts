import { redirect } from "react-router";
import axiosAuth from "../../helper/axios";
import useUserStore from "../../store/user/user";
import type { UserTypes } from "../../types/user/user";
import {
  clearStoredToken,
  isAdminVerificationFresh,
  isRouterRedirect,
  markAdminVerified,
  readStoredToken,
  writeStoredToken,
} from "./auth.storage";
import { isStaffRole } from "./role-access";

/**
 * Route guard. The cached profile in localStorage is never trusted on its own:
 * the role is confirmed with the server and the result is kept only in memory.
 */
export const requireAdmin = async () => {
  const token = readStoredToken() || useUserStore.getState().token;
  if (!token) throw redirect("/login");

  const storeUser = useUserStore.getState().user;
  if (isAdminVerificationFresh() && isStaffRole(storeUser?.role)) {
    return storeUser;
  }

  try {
    const res = await axiosAuth.get("/api/v1/auth/check");
    const payload = res.data as UserTypes & { token?: string };

    if (payload.status !== "success" || !isStaffRole(payload.data?.role)) {
      clearStoredToken();
      useUserStore.setState({ user: null, token: null });
      throw redirect("/login");
    }

    const nextToken = payload.token ?? token;
    writeStoredToken(nextToken);
    markAdminVerified();
    useUserStore.setState({ user: payload.data, token: nextToken });
    return payload.data;
  } catch (err) {
    if (isRouterRedirect(err)) throw err;
    console.error("Auth Loader Error:", err);
    clearStoredToken();
    useUserStore.setState({ user: null, token: null });
    throw redirect("/login");
  }
};
