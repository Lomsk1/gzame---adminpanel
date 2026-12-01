import { COUNTRIES, getCountryName as lookupCountryName } from "../../lib/countries";
import {
  LANGUAGES,
  getLanguageName as lookupLanguageName,
  getLanguageShort as lookupLanguageShort,
} from "../../lib/languages";

export const DEFAULT_AVATAR = "https://api.dicebear.com/7.x/identicon/svg?seed=spec";

/** Baltic states — shown first in admin picker. */
const BALTIC_CODES = ["EE", "LV", "LT"] as const;

/** EU member states (ISO 3166-1 alpha-2). */
const EU_CODES = [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU",
  "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
] as const;

/** Other priority markets for GzaMe reach. */
const KEY_MARKET_CODES = [
  "GE", "US", "GB", "CH", "NO", "IS", "UA", "TR", "AE", "IL", "IN", "JP", "KR",
  "AU", "CA", "BR", "MX", "SG", "HK", "NZ", "KZ", "AZ", "AM", "MD", "RS", "ME",
  "MK", "AL", "BA", "BY", "RU",
] as const;

function buildCountryOptions() {
  const pinnedOrder = [
    ...BALTIC_CODES,
    ...EU_CODES.filter((c) => !BALTIC_CODES.includes(c as (typeof BALTIC_CODES)[number])),
    ...KEY_MARKET_CODES.filter(
      (c) =>
        !BALTIC_CODES.includes(c as (typeof BALTIC_CODES)[number]) &&
        !EU_CODES.includes(c as (typeof EU_CODES)[number]),
    ),
  ];
  const pinnedSet = new Set<string>(pinnedOrder);
  const nameByCode = new Map(COUNTRIES.map((c) => [c.code, c.name]));

  const pinned = pinnedOrder
    .filter((code) => nameByCode.has(code))
    .map((code) => ({ code, name: nameByCode.get(code)! }));

  const rest = COUNTRIES.filter((c) => !pinnedSet.has(c.code)).map((c) => ({
    code: c.code,
    name: c.name,
  }));

  return [...pinned, ...rest];
}

export const COUNTRY_OPTIONS = buildCountryOptions();

/** App UI locales — shown first in the specialist language picker. */
const APP_LANGUAGE_CODES = ["en", "ka", "ru", "ja"] as const;

/** Baltic official languages. */
const BALTIC_LANGUAGE_CODES = ["et", "lv", "lt"] as const;

/** EU official languages (ISO 639-1). */
const EU_LANGUAGE_CODES = [
  "bg", "hr", "cs", "da", "nl", "en", "et", "fi", "fr", "de", "el", "hu",
  "ga", "it", "lv", "lt", "mt", "pl", "pt", "ro", "sk", "sl", "es", "sv",
] as const;

/** Other priority languages matching GzaMe key markets. */
const KEY_MARKET_LANGUAGE_CODES = [
  "uk", "tr", "ar", "he", "hi", "ko", "zh", "no", "is", "pt", "es", "ms",
  "kk", "az", "hy", "sr", "mk", "sq", "bs", "be",
] as const;

function buildLanguageOptions() {
  const pinnedOrder = [
    ...APP_LANGUAGE_CODES,
    ...BALTIC_LANGUAGE_CODES.filter(
      (c) => !APP_LANGUAGE_CODES.includes(c as (typeof APP_LANGUAGE_CODES)[number]),
    ),
    ...EU_LANGUAGE_CODES.filter(
      (c) =>
        !APP_LANGUAGE_CODES.includes(c as (typeof APP_LANGUAGE_CODES)[number]) &&
        !BALTIC_LANGUAGE_CODES.includes(c as (typeof BALTIC_LANGUAGE_CODES)[number]),
    ),
    ...KEY_MARKET_LANGUAGE_CODES.filter(
      (c) =>
        !APP_LANGUAGE_CODES.includes(c as (typeof APP_LANGUAGE_CODES)[number]) &&
        !BALTIC_LANGUAGE_CODES.includes(c as (typeof BALTIC_LANGUAGE_CODES)[number]) &&
        !EU_LANGUAGE_CODES.includes(c as (typeof EU_LANGUAGE_CODES)[number]),
    ),
  ];
  const pinnedSet = new Set<string>(pinnedOrder);
  const byCode = new Map(LANGUAGES.map((l) => [l.code, l]));

  const pinned = pinnedOrder
    .filter((code) => byCode.has(code))
    .map((code) => byCode.get(code)!);

  const rest = LANGUAGES.filter((l) => !pinnedSet.has(l.code)).sort((a, b) =>
    a.label.localeCompare(b.label),
  );

  return [...pinned, ...rest];
}

export const LANGUAGE_OPTIONS = buildLanguageOptions();

export function getLanguageName(code: string): string {
  return lookupLanguageName(code);
}

export function getLanguageShort(code: string): string {
  return lookupLanguageShort(code);
}

export const LIFE_SPHERES = [
  { id: "finance", label: "Finance" },
  { id: "relationships", label: "Relationships" },
  { id: "energy", label: "Energy" },
  { id: "health", label: "Health" },
  { id: "self_realization", label: "Self-realization" },
  { id: "environment", label: "Environment" },
  { id: "skills", label: "Skills" },
] as const;

export const TRUST_TIER_OPTIONS = [
  {
    value: "T0",
    label: "T0 — New",
    reservePct: 10,
    clearanceDays: 5,
    hint: "10% rolling reserve · 5-day bank payout clearance",
  },
  {
    value: "T1",
    label: "T1 — Established",
    reservePct: 5,
    clearanceDays: 1,
    hint: "5% rolling reserve · 1-day clearance",
  },
  {
    value: "T2",
    label: "T2 — Trusted",
    reservePct: 2,
    clearanceDays: 0,
    hint: "2% rolling reserve · same-day clearance",
  },
] as const;

export type TrustTierValue = (typeof TRUST_TIER_OPTIONS)[number]["value"];

export function trustTierLabel(tier?: string): string {
  return TRUST_TIER_OPTIONS.find((t) => t.value === tier)?.label ?? tier ?? "T0";
}

export const KYC_OPTIONS = [
  { value: "none", label: "None", tone: "muted" },
  { value: "pending", label: "Pending", tone: "warning" },
  { value: "verified", label: "Verified", tone: "success" },
  { value: "rejected", label: "Rejected", tone: "error" },
] as const;

export const CURRENCY_OPTIONS = [
  { code: "eur", label: "EUR", symbol: "€" },
  { code: "usd", label: "USD", symbol: "$" },
  { code: "gbp", label: "GBP", symbol: "£" },
  { code: "gel", label: "GEL", symbol: "₾" },
  { code: "jpy", label: "JPY", symbol: "¥" },
  { code: "chf", label: "CHF", symbol: "CHF" },
] as const;

export function countryToFlag(code: string): string {
  if (!code || code.length !== 2) return "";
  return code
    .toUpperCase()
    .split("")
    .map((c) => String.fromCodePoint(0x1f1e6 - 65 + c.charCodeAt(0)))
    .join("");
}

export function getCountryName(code: string): string {
  return lookupCountryName(code);
}

export function formatPrice(cents?: number, currency = "EUR"): string {
  if (cents == null) return "";
  return new Intl.NumberFormat("en", { style: "currency", currency: currency.toUpperCase() }).format(
    cents / 100,
  );
}

export function formatServicePrice(service?: {
  price_cents?: number;
  currency?: string;
}): string {
  if (service?.price_cents == null) return "";
  return formatPrice(service.price_cents, service.currency ?? "EUR");
}

export type SpecialistServiceDraft = {
  key: string;
  title: string;
  duration_minutes: number;
  price: number | string;
  currency: string;
  description?: string;
  featured?: boolean;
};

export function emptySpecialistServiceDraft(
  overrides?: Partial<SpecialistServiceDraft>,
): SpecialistServiceDraft {
  return {
    key: `svc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: "",
    duration_minutes: 60,
    price: "",
    currency: "eur",
    description: "",
    featured: false,
    ...overrides,
  };
}

export function draftsFromSpecialistServices(
  services?: Array<{
    title?: string;
    duration_minutes?: number;
    price_cents?: number;
    currency?: string;
    description?: string;
    featured?: boolean;
  }>,
): SpecialistServiceDraft[] {
  if (!services?.length) {
    return [emptySpecialistServiceDraft()];
  }
  return services.map((s, i) =>
    emptySpecialistServiceDraft({
      key: `existing-${i}-${String(s.title ?? "svc").slice(0, 12)}`,
      title: s.title ?? "",
      duration_minutes: s.duration_minutes ?? 60,
      price: s.price_cents != null ? s.price_cents / 100 : "",
      currency: (s.currency ?? "eur").toLowerCase(),
      description: s.description ?? "",
      featured: s.featured === true,
    }),
  );
}

/** Build API `services[]` from admin drafts. Skips blank titles. Ensures at most one featured. */
export function buildSpecialistServices(
  drafts: SpecialistServiceDraft[] | {
    serviceTitle?: string;
    serviceDuration?: number;
    servicePrice?: number | string;
    serviceCurrency?: string;
  },
) {
  // Legacy single-service shape (compat).
  if (!Array.isArray(drafts)) {
    const title = drafts.serviceTitle?.trim();
    if (!title) return [];
    const service: {
      title: string;
      duration_minutes: number;
      price_cents?: number;
      currency?: string;
    } = {
      title,
      duration_minutes: Math.max(5, drafts.serviceDuration ?? 60),
    };
    const priceRaw = drafts.servicePrice;
    const hasPrice =
      priceRaw !== undefined &&
      priceRaw !== null &&
      String(priceRaw).trim() !== "" &&
      !Number.isNaN(Number(priceRaw)) &&
      Number(priceRaw) >= 0;
    if (hasPrice) {
      service.price_cents = Math.round(Number(priceRaw) * 100);
      service.currency = (drafts.serviceCurrency ?? "eur").toLowerCase();
    }
    return [service];
  }

  const built = drafts
    .map((d) => {
      const title = d.title.trim();
      if (!title) return null;
      const service: {
        title: string;
        duration_minutes: number;
        price_cents?: number;
        currency?: string;
        description?: string;
        featured?: boolean;
      } = {
        title,
        duration_minutes: Math.max(5, Number(d.duration_minutes) || 60),
      };
      const priceRaw = d.price;
      const hasPrice =
        priceRaw !== undefined &&
        priceRaw !== null &&
        String(priceRaw).trim() !== "" &&
        !Number.isNaN(Number(priceRaw)) &&
        Number(priceRaw) >= 0;
      if (hasPrice) {
        service.price_cents = Math.round(Number(priceRaw) * 100);
        service.currency = (d.currency || "eur").toLowerCase();
      }
      const desc = d.description?.trim();
      if (desc) service.description = desc;
      if (d.featured) service.featured = true;
      return service;
    })
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  // At most one featured.
  let seenFeatured = false;
  for (const s of built) {
    if (s.featured) {
      if (seenFeatured) s.featured = false;
      else seenFeatured = true;
    }
  }
  return built;
}
