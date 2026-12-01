import type { LoaderFunctionArgs } from "react-router";
import axiosAuth from "../../helper/axios";

export type LegalTermsKind = "consumer_policy" | "specialist_terms";

export type LegalLocaleCode = "en" | "ka" | "ru" | "ja";

export type LegalLocaleContent = {
  title: string;
  body: string;
};

export type LegalTermsSummary = {
  kind: LegalTermsKind;
  currentVersion: string | null;
  publishedAt: string | null;
  changelog: string | null;
  updatedAt: string | null;
  title: string | null;
};

export type LegalTermsHistoryEntry = {
  version: string;
  publishedAt: string;
  changelog: string | null;
  publishedBy: string | null;
  locales?: Partial<Record<LegalLocaleCode, LegalLocaleContent>>;
};

export type LegalTermsAdminDoc = {
  kind: LegalTermsKind;
  currentVersion: string;
  publishedAt: string;
  changelog: string | null;
  updatedAt: string;
  updatedBy: string | null;
  locales: Partial<Record<LegalLocaleCode, LegalLocaleContent>>;
  history: LegalTermsHistoryEntry[];
  acceptanceCountCurrentVersion: number;
};

export type LegalAcceptanceRow = {
  id: string;
  principal: "user" | "specialist";
  subjectId: string;
  kind: LegalTermsKind;
  version: string;
  acceptedAt: string;
  locale: string | null;
  source: string | null;
};

const EMPTY_LOCALES: Record<LegalLocaleCode, LegalLocaleContent> = {
  en: { title: "", body: "" },
  ka: { title: "", body: "" },
  ru: { title: "", body: "" },
  ja: { title: "", body: "" },
};

export function emptyLocales(): Record<LegalLocaleCode, LegalLocaleContent> {
  return {
    en: { ...EMPTY_LOCALES.en },
    ka: { ...EMPTY_LOCALES.ka },
    ru: { ...EMPTY_LOCALES.ru },
    ja: { ...EMPTY_LOCALES.ja },
  };
}

export const legalTermsPageLoader = async (_args: LoaderFunctionArgs) => {
  const listRes = await axiosAuth
    .get<{ status?: string; data?: LegalTermsSummary[] }>(
      "/api/v1/legal/admin/documents",
    )
    .then((r) => r.data)
    .catch(() => ({ data: null as LegalTermsSummary[] | null }));

  const summaries = listRes.data ?? [];
  const preferred =
    summaries.find((s) => s.kind === "consumer_policy")?.kind ??
    summaries[0]?.kind ??
    ("consumer_policy" as LegalTermsKind);

  const docRes = await axiosAuth
    .get<{ status?: string; data?: LegalTermsAdminDoc }>(
      `/api/v1/legal/admin/documents/${preferred}`,
    )
    .then((r) => r.data)
    .catch(() => ({ data: null as LegalTermsAdminDoc | null }));

  return {
    summaries,
    document: docRes.data,
    loadFailed: !listRes.data || !docRes.data,
    initialKind: preferred,
  };
};
