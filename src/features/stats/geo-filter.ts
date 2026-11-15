export type GeoFilterMode = "declared" | "ip";

/** Mutates URLSearchParams for directory country / IP-country filters. */
export function applyGeoCountryFilter(
  params: URLSearchParams,
  mode: GeoFilterMode,
  code: string,
): URLSearchParams {
  const normalized = code.trim().toUpperCase();
  params.delete("page");
  if (!normalized) {
    params.delete("country");
    params.delete("signup_ip_country");
    return params;
  }
  // Mutual exclusivity: only one geo facet at a time.
  if (mode === "ip") {
    params.set("signup_ip_country", normalized);
    params.delete("country");
  } else {
    params.set("country", normalized);
    params.delete("signup_ip_country");
  }
  return params;
}

export function usersGeoFilterHref(
  mode: GeoFilterMode,
  code: string,
): string {
  const params = applyGeoCountryFilter(new URLSearchParams(), mode, code);
  const qs = params.toString();
  return qs ? `/users?${qs}` : "/users";
}
