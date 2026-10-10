import type { Locale } from "date-fns";
import { enUS, ka, ru } from "date-fns/locale";
import type { AdminLocale } from "./config";
import { useAdminLocaleStore } from "../store/locale/locale";

const DATE_LOCALES: Record<AdminLocale, Locale> = { en: enUS, ru, ka };

/** BCP-47 tag for Intl number / currency formatting. */
const INTL_TAGS: Record<AdminLocale, string> = { en: "en-US", ru: "ru-RU", ka: "ka-GE" };

export function getDateLocale(locale: AdminLocale): Locale {
  return DATE_LOCALES[locale] ?? enUS;
}

/** date-fns locale + Intl tag for the current admin language. */
export function useAdminDateLocale(): { dateLocale: Locale; intlTag: string } {
  const locale = useAdminLocaleStore((s) => s.locale);
  return { dateLocale: getDateLocale(locale), intlTag: INTL_TAGS[locale] ?? "en-US" };
}
