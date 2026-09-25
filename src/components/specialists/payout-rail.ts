/**
 * Mirrors server payoutRail.service — Connect GA countries vs platform (manual) rail.
 * Keep in sync with gzame-server/src/services/payments/payoutRail.service.ts
 */

export type PayoutRail = "connect" | "platform";

const STRIPE_CONNECT_GA = new Set(
  [
    "AE", "AG", "AL", "AM", "AR", "AT", "AU", "BA", "BE", "BG", "BH", "BJ", "BN",
    "BO", "BS", "BW", "CA", "CH", "CI", "CL", "CO", "CR", "CY", "CZ", "DE", "DK",
    "DO", "EC", "EE", "EG", "ES", "ET", "FI", "FR", "GB", "GH", "GM", "GR", "GT",
    "GY", "HK", "HU", "IE", "IL", "IS", "IT", "JM", "JO", "JP", "KE", "KH", "KR",
    "KW", "LC", "LK", "LT", "LU", "LV", "MA", "MC", "MD", "MG", "MK", "MN", "MO",
    "MT", "MU", "MX", "NA", "NG", "NL", "NO", "NZ", "OM", "PA", "PE", "PH", "PK",
    "PL", "PT", "PY", "QA", "RO", "RS", "RW", "SA", "SE", "SG", "SI", "SK", "SN",
    "SV", "TH", "TN", "TR", "TT", "TW", "TZ", "US", "UY", "UZ", "VN", "ZA",
  ].map((c) => c.toUpperCase()),
);

function normalizeCountry(code?: string | null): string | undefined {
  if (!code) return undefined;
  const c = String(code).trim().toUpperCase().slice(0, 2);
  return /^[A-Z]{2}$/.test(c) ? c : undefined;
}

export type SpecialistPayoutContext = {
  countries?: string[] | null;
  ambassador_country_code?: string | null;
  address_country?: string | null;
  tax_country?: string | null;
  payout_rail_override?: "auto" | "connect" | "platform" | null;
};

export function resolveSpecialistPayoutCountry(
  specialist: SpecialistPayoutContext,
): string | undefined {
  return (
    normalizeCountry(specialist.ambassador_country_code) ||
    normalizeCountry(
      Array.isArray(specialist.countries) ? specialist.countries[0] : undefined,
    ) ||
    normalizeCountry(specialist.address_country) ||
    normalizeCountry(specialist.tax_country)
  );
}

export function resolvePayoutRail(specialist: SpecialistPayoutContext): PayoutRail {
  const override = specialist.payout_rail_override;
  if (override === "connect" || override === "platform") return override;
  const country = resolveSpecialistPayoutCountry(specialist);
  if (!country) return "platform";
  return STRIPE_CONNECT_GA.has(country) ? "connect" : "platform";
}
