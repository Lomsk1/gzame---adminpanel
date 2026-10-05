import type { LoaderFunctionArgs } from "react-router";
import axiosAuth from "../../helper/axios";
import type { StatsUserTypes } from "../../types/stats/user";
import type { UsersDataType } from "../../types/user/user";

export const USERS_PAGE_SIZE = 50;

export type UserDirectoryFilters = {
  email: string;
  signupIp: string;
  status: string;
  role: string;
  psychotype: string;
  subscription: string;
  sort: string;
  page: number;
};

export function readUserDirectoryFilters(url: URL): UserDirectoryFilters {
  const p = url.searchParams;
  return {
    email: p.get("email") || "",
    signupIp: p.get("signup_ip") || "",
    status: p.get("status") || "",
    role: p.get("role") || "user",
    psychotype: p.get("psychotype") || "",
    subscription: p.get("subscription") || "",
    sort: p.get("sort") || "newest",
    page: Math.max(1, Number.parseInt(p.get("page") || "1", 10) || 1),
  };
}

/** Query params shared by the list request and the CSV export. */
export function userDirectoryParams(f: UserDirectoryFilters): Record<string, string | number | undefined> {
  return {
    q: f.email || undefined,
    signup_ip: f.signupIp || undefined,
    status: f.status || undefined,
    role: f.role === "all" ? undefined : f.role,
    psychotype: f.psychotype || undefined,
    subscription: f.subscription || undefined,
    sort: f.sort,
  };
}

export const userStatsLoader = async ({ request }: LoaderFunctionArgs) => {
  const filters = readUserDirectoryFilters(new URL(request.url));
  // Return promises directly for independent streaming
  return {
    /* Stats */
    userStatsData: axiosAuth
      .get<StatsUserTypes>("/api/v1/stats/users")
      .then((res) => res.data.data),

    /* Users */
    usersData: axiosAuth
      .get<UsersDataType>(`/api/v1/auth/users/get-all`, {
        params: { ...userDirectoryParams(filters), page: filters.page, limit: USERS_PAGE_SIZE },
      })
      .then((res) => res.data),
    filters,
    initialEmail: filters.email,
    initialSignupIp: filters.signupIp,
  };
};
