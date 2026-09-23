import type { LoaderFunctionArgs } from "react-router";
import axiosAuth from "../../helper/axios";
import type { SignupIpClustersResponse } from "../../types/user/signup-ip";

export async function signupIpIntelLoader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const page = url.searchParams.get("page") || "1";
  const search = url.searchParams.get("search") || "";
  const minCount = url.searchParams.get("minCount") || "2";
  const flag = url.searchParams.get("flag") || "";
  const ip = url.searchParams.get("ip") || "";

  const clusters = await axiosAuth
    .get<SignupIpClustersResponse>("/api/v1/auth/users/signup-ip-clusters", {
      params: {
        page,
        limit: 25,
        minCount,
        search: search || undefined,
        flag: flag || undefined,
      },
    })
    .then((res) => res.data);

  return {
    clusters,
    initialSearch: search,
    initialMinCount: minCount,
    initialFlag: flag,
    initialIp: ip,
  };
}
