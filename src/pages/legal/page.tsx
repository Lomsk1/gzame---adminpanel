import axios from "axios";
import { format, formatDistanceToNow } from "date-fns";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  GitBranch,
  History,
  Languages,
  Pencil,
  Save,
  Tag,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import { toast } from "sonner";
import { GlassCard } from "../../components/cards/card-glass";
import {
  AdminEmptyState,
  AdminInput,
  AdminPageHeader,
  AdminPageShell,
  AdminTextarea,
} from "../../components/admin";
import { ButtonComponent } from "../../components/form/button";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import axiosAuth from "../../helper/axios";
import {
  emptyLocales,
  type LegalAcceptanceRow,
  type LegalLocaleCode,
  type LegalLocaleContent,
  type LegalTermsAdminDoc,
  type LegalTermsHistoryEntry,
  type LegalTermsKind,
  type LegalTermsSummary,
} from "../../features/legal/legal-terms.loaders";
import { useAdminT } from "../../store/locale/locale";

const LOCALES: LegalLocaleCode[] = ["en", "ka", "ru", "ja"];
const LOCALE_LABEL: Record<LegalLocaleCode, string> = {
  en: "English",
  ka: "ქართული",
  ru: "Русский",
  ja: "日本語",
};

/** Soft prefill only — admin types whatever version string they want. */
function nextVersionPrefill(current: string): string {
  const trimmed = current.trim();
  if (/^\d+(\.\d+){1,3}$/.test(trimmed)) {
    const parts = trimmed.split(".").map((p) => Number.parseInt(p, 10) || 0);
    parts[parts.length - 1] += 1;
    return parts.join(".");
  }
  return "";
}

function localeFilled(content?: LegalLocaleContent | null): boolean {
  return Boolean(content?.title?.trim() && content?.body?.trim());
}

function bodyPreviewBlocks(body: string): string[] {
  return body
    .split(/\n\n+/)
    .map((b) => b.trim())
    .filter(Boolean);
}

export default function LegalTermsPage() {
  const { t } = useAdminT();
  const { summaries, document, loadFailed, initialKind } = useLoaderData() as {
    summaries: LegalTermsSummary[];
    document: LegalTermsAdminDoc | null;
    loadFailed?: boolean;
    initialKind: LegalTermsKind;
  };
  const revalidator = useRevalidator();

  const [kind, setKind] = useState<LegalTermsKind>(initialKind);
  const [doc, setDoc] = useState<LegalTermsAdminDoc | null>(document);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [version, setVersion] = useState(document?.currentVersion ?? "");
  const [changelog, setChangelog] = useState("");
  const [localeTab, setLocaleTab] = useState<LegalLocaleCode>("en");
  const [preview, setPreview] = useState(false);
  const [locales, setLocales] = useState<Record<LegalLocaleCode, LegalLocaleContent>>(
    () => {
      const base = emptyLocales();
      if (document?.locales) {
        for (const loc of LOCALES) {
          if (document.locales[loc]) base[loc] = { ...document.locales[loc]! };
        }
      }
      return base;
    },
  );
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [acceptances, setAcceptances] = useState<LegalAcceptanceRow[]>([]);
  const [acceptTotal, setAcceptTotal] = useState(0);
  const [acceptPage, setAcceptPage] = useState(1);
  const [acceptLoading, setAcceptLoading] = useState(false);

  const syncFromDoc = useCallback((next: LegalTermsAdminDoc) => {
    setDoc(next);
    setVersion(nextVersionPrefill(next.currentVersion));
    setChangelog("");
    setPreview(false);
    setLocaleTab("en");
    const base = emptyLocales();
    for (const loc of LOCALES) {
      if (next.locales[loc]) base[loc] = { ...next.locales[loc]! };
      else if (next.locales.en) base[loc] = { ...next.locales.en };
    }
    setLocales(base);
  }, []);

  const loadKind = useCallback(
    async (nextKind: LegalTermsKind) => {
      if (nextKind === kind && doc) return;
      setLoadingDoc(true);
      try {
        const res = await axiosAuth.get<{ status: string; data: LegalTermsAdminDoc }>(
          `/api/v1/legal/admin/documents/${nextKind}`,
        );
        syncFromDoc(res.data.data);
        setKind(nextKind);
        setAcceptPage(1);
      } catch (err: unknown) {
        const description =
          axios.isAxiosError(err) && err.response?.data?.message
            ? String((err.response.data as { message?: string }).message)
            : t("legal.loadFailed");
        toast.error(t("legal.loadFailed"), { description });
      } finally {
        setLoadingDoc(false);
      }
    },
    [syncFromDoc, t, kind, doc],
  );

  useEffect(() => {
    if (document) syncFromDoc(document);
  }, [document, syncFromDoc]);

  const loadAcceptances = useCallback(async () => {
    if (!doc) return;
    setAcceptLoading(true);
    try {
      const res = await axiosAuth.get<{
        status: string;
        data: {
          pagination: { total: number };
          acceptances: LegalAcceptanceRow[];
        };
      }>("/api/v1/legal/admin/acceptances", {
        params: {
          kind: doc.kind,
          version: doc.currentVersion,
          page: acceptPage,
          limit: 20,
        },
      });
      setAcceptances(res.data.data.acceptances);
      setAcceptTotal(res.data.data.pagination.total);
    } catch {
      setAcceptances([]);
      setAcceptTotal(0);
    } finally {
      setAcceptLoading(false);
    }
  }, [doc, acceptPage]);

  useEffect(() => {
    void loadAcceptances();
  }, [loadAcceptances]);

  const summaryByKind = useMemo(() => {
    const map = new Map<LegalTermsKind, LegalTermsSummary>();
    for (const s of summaries) map.set(s.kind, s);
    return map;
  }, [summaries]);

  const versionTrimmed = version.trim();
  const enReady = localeFilled(locales.en);
  const versionReady =
    versionTrimmed.length >= 1 &&
    versionTrimmed.length <= 40 &&
    Boolean(doc) &&
    versionTrimmed !== doc?.currentVersion;
  const canPublish = Boolean(doc) && !loadFailed && !loadingDoc && enReady && versionReady;

  const localeStatus = useMemo(() => {
    return LOCALES.map((loc) => {
      const filled = localeFilled(locales[loc]);
      const sameAsEn =
        loc !== "en" &&
        locales[loc].title.trim() === locales.en.title.trim() &&
        locales[loc].body.trim() === locales.en.body.trim();
      return { loc, filled, sameAsEn: filled && sameAsEn };
    });
  }, [locales]);

  const translatedCount = localeStatus.filter((s) => s.filled && !s.sameAsEn).length;
  const activeLocale = locales[localeTab];
  const publishBlockers = useMemo(() => {
    const blockers: string[] = [];
    if (!enReady) blockers.push(t("legal.enRequired"));
    if (!versionTrimmed) blockers.push(t("legal.invalidVersion"));
    else if (versionTrimmed.length > 40) blockers.push(t("legal.invalidVersion"));
    else if (doc && versionTrimmed === doc.currentVersion) blockers.push(t("legal.versionUnchanged"));
    return blockers;
  }, [enReady, versionTrimmed, doc, t]);

  const requestPublish = () => {
    if (loadFailed || !doc) {
      toast.error(t("legal.loadFailedBlocked"));
      return;
    }
    if (publishBlockers.length) {
      toast.error(publishBlockers[0]);
      return;
    }
    setConfirmOpen(true);
  };

  const handlePublish = async () => {
    if (!doc) return;
    setSaving(true);
    const toastId = toast.loading(t("legal.publishing"));
    try {
      const res = await axiosAuth.post<{ status: string; data: LegalTermsAdminDoc }>(
        `/api/v1/legal/admin/documents/${doc.kind}/publish`,
        {
          version: versionTrimmed,
          changelog: changelog.trim() || undefined,
          locales,
        },
      );
      toast.success(t("legal.published"), { id: toastId });
      syncFromDoc(res.data.data);
      setConfirmOpen(false);
      await revalidator.revalidate();
      setAcceptPage(1);
    } catch (err: unknown) {
      const description =
        axios.isAxiosError(err) && err.response?.data?.message
          ? String((err.response.data as { message?: string }).message)
          : t("legal.publishFailed");
      toast.error(t("legal.publishFailed"), { id: toastId, description });
    } finally {
      setSaving(false);
    }
  };

  const copyEnToLocale = () => {
    if (localeTab === "en") return;
    setLocales((prev) => ({
      ...prev,
      [localeTab]: { title: prev.en.title, body: prev.en.body },
    }));
    toast.success(t("legal.copiedFromEn", { locale: localeTab.toUpperCase() }));
  };

  const loadHistoryIntoEditor = (entry: LegalTermsHistoryEntry) => {
    if (!entry.locales || !Object.keys(entry.locales).length) {
      toast.error(t("legal.historyNoContent"));
      return;
    }
    const base = emptyLocales();
    for (const loc of LOCALES) {
      if (entry.locales[loc]) base[loc] = { ...entry.locales[loc]! };
      else if (entry.locales.en) base[loc] = { ...entry.locales.en };
    }
    setLocales(base);
    setChangelog(entry.changelog ?? "");
    setVersion(nextVersionPrefill(doc?.currentVersion ?? entry.version));
    setLocaleTab("en");
    setPreview(false);
    toast.success(t("legal.historyLoaded", { version: entry.version }));
  };

  const kindHint =
    kind === "specialist_terms" ? t("legal.kindHint.specialist_terms") : t("legal.kindHint.consumer_policy");

  return (
    <AdminPageShell className="space-y-6">
      <AdminPageHeader
        title={t("pages.legal.title")}
        icon={<FileText className="h-5 w-5 text-admin-primary" />}
      />

      {loadFailed ? (
        <div className="rounded-xl border border-admin-error/40 bg-admin-error/10 px-4 py-3 text-sm text-admin-error">
          {t("legal.loadFailedBlocked")}
        </div>
      ) : null}

      {/* Document picker */}
      <div className="grid gap-3 sm:grid-cols-2">
        {(["consumer_policy", "specialist_terms"] as LegalTermsKind[]).map((k) => {
          const s = summaryByKind.get(k);
          const active = kind === k;
          return (
            <button
              key={k}
              type="button"
              disabled={loadingDoc}
              onClick={() => void loadKind(k)}
              className={`rounded-2xl border px-5 py-4 text-left transition ${
                active
                  ? "border-admin-primary/55 bg-admin-primary/12 shadow-[0_0_0_1px_rgba(var(--admin-primary-rgb),0.15)]"
                  : "border-admin-border/70 bg-admin-panel/50 hover:border-admin-primary/35 hover:bg-admin-panel/80"
              } ${loadingDoc ? "opacity-60" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-admin-text">
                    {t(`legal.kind.${k}` as "legal.kind.consumer_policy")}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-admin-text-dim">
                    {k === "specialist_terms"
                      ? t("legal.kindHint.specialist_terms")
                      : t("legal.kindHint.consumer_policy")}
                  </p>
                </div>
                {active ? (
                  <span className="shrink-0 rounded-full bg-admin-primary/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-admin-primary">
                    {t("legal.editing")}
                  </span>
                ) : null}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-admin-text-dim">
                <span>
                  {t("legal.currentVersion")}:{" "}
                  <span className="text-admin-text">{s?.currentVersion ?? "—"}</span>
                </span>
                {s?.publishedAt ? (
                  <span>
                    {formatDistanceToNow(new Date(s.publishedAt), { addSuffix: true })}
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Live status strip */}
      {doc ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative overflow-hidden rounded-2xl border border-admin-primary/25 bg-gradient-to-br from-admin-primary/15 via-admin-card to-admin-card px-4 py-3.5">
            <div className="absolute -right-3 -top-3 h-16 w-16 rounded-full bg-admin-primary/10" aria-hidden />
            <p className="text-[10px] font-black uppercase tracking-wider text-admin-primary/80">
              {t("legal.currentVersion")}
            </p>
            <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-admin-primary/30 bg-admin-bg/40 px-3 py-1.5">
              <Tag className="h-3.5 w-3.5 text-admin-primary" aria-hidden />
              <span className="font-mono text-base font-bold tracking-wide text-admin-text">
                v{doc.currentVersion}
              </span>
            </div>
          </div>
          <div className="rounded-2xl border border-admin-border/70 bg-admin-card/80 px-4 py-3.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-admin-text-dim">
              {t("legal.publishedAt")}
            </p>
            <p className="mt-1.5 text-sm font-semibold text-admin-text">
              {format(new Date(doc.publishedAt), "dd MMM yyyy · HH:mm")}
            </p>
            <p className="mt-0.5 text-[11px] text-admin-text-dim">
              {formatDistanceToNow(new Date(doc.publishedAt), { addSuffix: true })}
            </p>
          </div>
          <div className="rounded-2xl border border-admin-border/70 bg-admin-card/80 px-4 py-3.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-admin-text-dim">
              {t("legal.acceptancesCurrent")}
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <Users className="h-4 w-4 text-admin-accent" aria-hidden />
              <p className="font-mono text-base font-semibold text-admin-text">
                {doc.acceptanceCountCurrentVersion}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div
        className="grid gap-5 lg:grid-cols-12 lg:items-start admin-fade-up"
        style={{ animationDelay: "60ms" }}
      >
        <GlassCard
          className="border-admin-border/50 lg:col-span-8"
          noContentPadding
          contentClassName="space-y-6 p-5 md:p-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-xl">
              <h2 className="text-lg font-bold text-admin-text">{t("legal.editorTitle")}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-admin-text-dim">
                {t("legal.editorDesc")}
              </p>
              <p className="mt-2 text-xs text-admin-text-muted">{kindHint}</p>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold ${
                canPublish
                  ? "bg-admin-success/15 text-admin-success"
                  : "bg-admin-warning/15 text-admin-warning"
              }`}
            >
              {canPublish ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
              )}
              {canPublish ? t("legal.ready") : t("legal.notReady")}
            </div>
          </div>

          {doc?.changelog ? (
            <div className="rounded-xl border border-admin-border/50 bg-admin-bg/35 px-4 py-3 text-sm text-admin-text-dim">
              <span className="font-semibold text-admin-text">{t("legal.liveChangelog")}: </span>
              {doc.changelog}
            </div>
          ) : null}

          {/* Version release rail */}
          <div className="space-y-4 rounded-2xl border border-admin-border/55 bg-gradient-to-b from-admin-bg/40 to-admin-bg/15 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-admin-accent" aria-hidden />
                <span className="text-sm font-semibold text-admin-text">{t("legal.versionRail")}</span>
              </div>
              <p className="text-[11px] text-admin-text-dim">{t("legal.versionHint")}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <div className="min-w-[9rem] flex-1 rounded-2xl border border-admin-border/60 bg-admin-panel/50 px-4 py-3">
                <p className="text-[10px] font-black uppercase tracking-wider text-admin-text-dim">
                  {t("legal.versionFrom")}
                </p>
                <p className="mt-2 font-mono text-lg font-bold tracking-wide text-admin-text-dim">
                  v{doc?.currentVersion ?? "—"}
                </p>
              </div>

              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-admin-primary/30 bg-admin-primary/10 text-admin-primary">
                <ArrowRight className="h-4 w-4" aria-hidden />
              </div>

              <div
                className={`min-w-[11rem] flex-[1.2] rounded-2xl border px-4 py-3 ${
                  versionReady
                    ? "border-admin-primary/45 bg-admin-primary/10 shadow-[0_0_24px_rgba(var(--admin-primary-rgb),0.12)]"
                    : "border-admin-warning/35 bg-admin-warning/10"
                }`}
              >
                <p
                  className={`text-[10px] font-black uppercase tracking-wider ${
                    versionReady ? "text-admin-primary" : "text-admin-warning"
                  }`}
                >
                  {t("legal.versionTo")}
                </p>
                <p className="mt-2 font-mono text-lg font-bold tracking-wide text-admin-text">
                  v{versionTrimmed || "—"}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <AdminInput
                id="legal-version"
                label={t("legal.versionCustom")}
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="1.2.0"
                autoComplete="off"
                maxLength={40}
                className="font-mono tracking-wide"
                hint={t("legal.versionHint")}
              />
              <AdminInput
                id="legal-changelog"
                label={t("legal.changelog")}
                value={changelog}
                onChange={(e) => setChangelog(e.target.value)}
                placeholder={t("legal.changelogPlaceholder")}
                autoComplete="off"
                hint={t("legal.changelogHint")}
              />
            </div>
          </div>

          {/* Locale toolbar */}
          <div className="space-y-3 rounded-2xl border border-admin-border/55 bg-admin-bg/25 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-admin-text">
                <Languages className="h-4 w-4 text-admin-accent" aria-hidden />
                <span className="text-sm font-semibold">{t("legal.localesTitle")}</span>
                <span className="text-[11px] text-admin-text-dim">
                  {t("legal.localesProgress", {
                    count: translatedCount + (enReady ? 1 : 0),
                    total: LOCALES.length,
                  })}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {localeTab !== "en" ? (
                  <button
                    type="button"
                    onClick={copyEnToLocale}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-admin-border/70 px-2.5 py-1.5 text-[11px] font-semibold text-admin-text-dim hover:border-admin-primary/40 hover:text-admin-text"
                  >
                    <Copy className="h-3 w-3" aria-hidden />
                    {t("legal.copyEn")}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setPreview((p) => !p)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                    preview
                      ? "border-admin-primary/40 bg-admin-primary/10 text-admin-primary"
                      : "border-admin-border/70 text-admin-text-dim hover:border-admin-primary/40 hover:text-admin-text"
                  }`}
                >
                  {preview ? (
                    <Pencil className="h-3 w-3" aria-hidden />
                  ) : (
                    <Eye className="h-3 w-3" aria-hidden />
                  )}
                  {preview ? t("legal.editMode") : t("legal.previewMode")}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {localeStatus.map(({ loc, filled, sameAsEn }) => {
                const active = localeTab === loc;
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocaleTab(loc)}
                    className={`inline-flex min-w-[4.5rem] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold uppercase tracking-wide transition ${
                      active
                        ? "bg-admin-primary/20 text-admin-primary ring-1 ring-admin-primary/35"
                        : "bg-admin-panel/70 text-admin-text-dim hover:bg-admin-panel hover:text-admin-text"
                    }`}
                    title={LOCALE_LABEL[loc]}
                  >
                    {loc}
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        filled
                          ? sameAsEn
                            ? "bg-admin-warning"
                            : "bg-admin-success"
                          : "bg-admin-text-muted"
                      }`}
                      aria-hidden
                    />
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-admin-text-dim">
              {t("legal.localeLegend")}
            </p>
          </div>

          {preview ? (
            <div className="rounded-2xl border border-admin-border/55 bg-admin-bg/30 px-5 py-5">
              <p className="text-[10px] font-black uppercase tracking-wider text-admin-text-dim">
                {t("legal.previewMode")} · {localeTab.toUpperCase()}
              </p>
              <h3 className="mt-3 text-xl font-bold text-admin-text">
                {activeLocale.title.trim() || t("legal.previewEmptyTitle")}
              </h3>
              <div className="mt-4 space-y-3">
                {bodyPreviewBlocks(activeLocale.body).length === 0 ? (
                  <p className="text-sm text-admin-text-dim">{t("legal.previewEmptyBody")}</p>
                ) : (
                  bodyPreviewBlocks(activeLocale.body).map((block, i) => {
                    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
                    const bullets = lines.length > 0 && lines.every((l) => l.startsWith("- "));
                    if (bullets) {
                      return (
                        <ul key={i} className="list-disc space-y-1 pl-5 text-sm text-admin-text-dim">
                          {lines.map((line, j) => (
                            <li key={j}>{line.slice(2)}</li>
                          ))}
                        </ul>
                      );
                    }
                    return (
                      <p key={i} className="whitespace-pre-wrap text-sm leading-relaxed text-admin-text-dim">
                        {block}
                      </p>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <AdminInput
                id="legal-title"
                label={`${t("legal.titleField")} (${localeTab.toUpperCase()})`}
                value={activeLocale.title}
                onChange={(e) =>
                  setLocales((prev) => ({
                    ...prev,
                    [localeTab]: { ...prev[localeTab], title: e.target.value },
                  }))
                }
                autoComplete="off"
              />
              <AdminTextarea
                id="legal-body"
                label={`${t("legal.bodyField")} (${localeTab.toUpperCase()})`}
                value={activeLocale.body}
                onChange={(e) =>
                  setLocales((prev) => ({
                    ...prev,
                    [localeTab]: { ...prev[localeTab], body: e.target.value },
                  }))
                }
                hint={t("legal.bodyHint")}
                className="min-h-[320px] leading-relaxed"
              />
            </div>
          )}

          {/* Sticky-feel publish footer */}
          <div className="flex flex-col gap-3 rounded-2xl border border-admin-border/60 bg-admin-panel/40 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              {publishBlockers.length ? (
                <p className="text-xs leading-relaxed text-admin-warning">{publishBlockers[0]}</p>
              ) : (
                <p className="text-xs leading-relaxed text-admin-text-dim">
                  {t("legal.publishImpact", { version: versionTrimmed })}
                </p>
              )}
            </div>
            <div className="w-full shrink-0 sm:w-auto sm:min-w-[200px]">
              <ButtonComponent
                type="button"
                onClick={requestPublish}
                disabled={!canPublish || saving}
                isLoading={saving}
              >
                <Save className="h-4 w-4" aria-hidden />
                {t("legal.publish")}
              </ButtonComponent>
            </div>
          </div>
        </GlassCard>

        <div className="lg:col-span-4 space-y-5">
          <GlassCard
            className="border-admin-border/50"
            noContentPadding
            contentClassName="space-y-4 p-5"
          >
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-admin-accent" />
              <h2 className="text-base font-bold text-admin-text">{t("legal.historyTitle")}</h2>
            </div>
            {(doc?.history?.length ?? 0) === 0 ? (
              <AdminEmptyState
                className="py-8"
                message={`${t("legal.historyEmpty")} ${t("legal.historyEmptyHint")}`}
              />
            ) : (
              <ul className="space-y-2.5">
                {doc!.history.map((h) => (
                  <li
                    key={`${h.version}-${h.publishedAt}`}
                    className="rounded-xl border border-admin-border/50 bg-admin-bg/35 px-3.5 py-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-admin-border/60 bg-admin-panel/70 px-2 py-1 font-mono text-xs font-bold tracking-wide text-admin-text">
                        <Tag className="h-3 w-3 text-admin-accent" aria-hidden />
                        v{h.version}
                      </span>
                      <span className="shrink-0 text-[11px] text-admin-text-dim">
                        {format(new Date(h.publishedAt), "dd MMM yyyy")}
                      </span>
                    </div>
                    {h.changelog ? (
                      <p className="mt-1.5 text-xs leading-relaxed text-admin-text-dim">
                        {h.changelog}
                      </p>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => loadHistoryIntoEditor(h)}
                      className="mt-2.5 text-[11px] font-semibold text-admin-primary hover:underline"
                    >
                      {t("legal.loadIntoEditor")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>

          <GlassCard
            className="border-admin-border/50"
            noContentPadding
            contentClassName="space-y-4 p-5"
          >
            <h2 className="text-base font-bold text-admin-text">{t("legal.acceptancesTitle")}</h2>
            <p className="text-xs leading-relaxed text-admin-text-dim">
              {t("legal.acceptancesDesc", {
                version: doc?.currentVersion ?? "—",
                count: acceptTotal,
              })}
            </p>
            {acceptLoading ? (
              <p className="text-sm text-admin-text-dim">{t("legal.loading")}</p>
            ) : acceptances.length === 0 ? (
              <AdminEmptyState
                className="py-8"
                message={`${t("legal.acceptancesEmpty")} ${t("legal.acceptancesEmptyHint")}`}
              />
            ) : (
              <ul className="max-h-80 space-y-2 overflow-y-auto pr-1 custom-scrollbar">
                {acceptances.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-xl border border-admin-border/40 bg-admin-bg/30 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex justify-between gap-2 text-admin-text">
                      <span className="font-mono">{a.subjectId.slice(-8)}</span>
                      <span className="rounded-md bg-admin-bg/60 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-admin-text-dim">
                        {a.principal}
                      </span>
                    </div>
                    <div className="mt-1 text-admin-text-dim">
                      {format(new Date(a.acceptedAt), "dd MMM yyyy · HH:mm")}
                      {a.source ? ` · ${a.source}` : ""}
                      {a.locale ? ` · ${a.locale}` : ""}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {acceptTotal > 20 ? (
              <div className="flex items-center justify-between gap-2 border-t border-admin-border/40 pt-3">
                <button
                  type="button"
                  className="text-xs font-semibold text-admin-primary disabled:opacity-40"
                  disabled={acceptPage <= 1}
                  onClick={() => setAcceptPage((p) => Math.max(1, p - 1))}
                >
                  {t("legal.prev")}
                </button>
                <span className="text-[11px] text-admin-text-dim">
                  {acceptPage} / {Math.max(1, Math.ceil(acceptTotal / 20))}
                </span>
                <button
                  type="button"
                  className="text-xs font-semibold text-admin-primary disabled:opacity-40"
                  disabled={acceptPage >= Math.ceil(acceptTotal / 20)}
                  onClick={() => setAcceptPage((p) => p + 1)}
                >
                  {t("legal.next")}
                </button>
              </div>
            ) : null}
          </GlassCard>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={t("legal.confirmTitle")}
        message={t("legal.confirmMessage", {
          kind: t(
            kind === "specialist_terms"
              ? "legal.kind.specialist_terms"
              : "legal.kind.consumer_policy",
          ),
          version: versionTrimmed,
        })}
        confirmLabel={t("legal.publish")}
        variant="danger"
        loading={saving}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handlePublish()}
      />
    </AdminPageShell>
  );
}
