import { redirect } from "react-router";
import { axiosPublic } from "../../helper/axios";
import useUserStore from "../../store/user/user";
import axios from "axios";
import type { UserDataType } from "../../types/user/user";
import {
  markAdminVerified,
  writeStoredToken,
} from "./auth.storage";
import { isStaffRole, MODERATOR_HOME } from "./role-access";

function parseSignInResponse(data: unknown): { token: string; user: UserDataType } | null {
  if (!data || typeof data !== "object") return null;
  const body = data as Record<string, unknown>;
  const token = typeof body.token === "string" ? body.token : null;
  const user = body.user;
  if (!token || !user || typeof user !== "object") return null;
  return { token, user: user as UserDataType };
}

export const loginAction = async ({ request }: { request: Request }) => {
  const formData = await request.formData();
  const login = formData.get("login");
  const password = formData.get("password");

  try {
    const res = await axiosPublic.post("/api/v1/auth/signin", {
      login,
      password,
    });

    const parsed = parseSignInResponse(res.data);
    if (!parsed) {
      return { error: "Unexpected server response. Please try again." };
    }

    const { token, user } = parsed;

    if (!isStaffRole(user.role)) {
      return { error: "Access denied. Admin or moderator privileges required." };
    }

    writeStoredToken(token);
    markAdminVerified();
    useUserStore.setState({ user, token });

    return redirect(user.role === "moderator" ? MODERATOR_HOME : "/");
  } catch (err) {
    if (axios.isAxiosError(err)) {
      return {
        error: err.response?.data?.message || "Invalid login or password",
      };
    }

    return { error: "Server connection failed. Please try again later." };
  }
};
