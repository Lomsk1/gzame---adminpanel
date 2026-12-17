import { useState, useEffect, useMemo, useCallback } from "react";
import {
  useLoaderData,
  useFetcher,
  useRevalidator,
  Link,
  useNavigate,
  useSearchParams,
} from "react-router";
import { CalendarClock, Plus, Stethoscope } from "lucide-react";
import { CategoryEditorDrawer } from "../../components/drawers/category-editor-drawer";
import { SpecialistDetailDrawer } from "../../components/drawers/specialist-detail-drawer";
import { ButtonComponent } from "../../components/form/button";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import {
  CategoryRow,
  SpecialistActiveFilters,
  SpecialistCard,
  SpecialistEmptyState,
  SpecialistListItem,
  SpecialistListSkeleton,
  SpecialistTableRow,
  SpecialistToolbar,
  type SpecialistStatusFilter,
  type SpecialistViewMode,
} from "../../components/specialists";
import { SpecialistsOverviewPanel } from "../../components/specialists/specialists-overview-panel";
import { toast } from "sonner";
import axiosAuth from "../../helper/axios";
import type { SpecialistCategory, Specialist } from "../../types/specialist/specialist";
import type {
  SpecialistCategoryListResponse,
  SpecialistListResponse,
} from "../../types/specialist/specialist";
import type { MarketplaceAnalyticsData } from "../../types/specialist/marketplace-analytics";
import type { MarketplaceSuggestion } from "../../types/specialist/marketplace-analytics";
import type { SpecialistsPageActionResponse } from "../../features/specialists/specialists-page.actions";
import {
  AdminCard,
  AdminPageHeader,
  AdminPageShell,
  AdminSection,
  AdminTable,
  AdminTableBody,
  AdminTableHead,
  AdminTh,
} from "../../components/admin";
import { useAdminT } from "../../store/locale/locale";

type PageTab = "overview" | "directory" | "categories";

const VIEW_MODE_KEY = "gzame-admin-specialists-view";

function specialistCategoryIds(spec: Specialist): string[] {
  return (spec.categories || []).map((c) => (typeof c === "string" ? c : c._id));
}

function readStoredViewMode(): SpecialistViewMode {
  if (typeof window === "undefined") return "table";
  const stored = localStorage.getItem(VIEW_MODE_KEY);
  if (stored === "list" || stored === "grid" || stored === "table") return stored;
  return "table";
}

function parseTab(raw: string | null): PageTab {
  if (raw === "directory" || raw === "categories" || raw === "overview") return raw;
  return "overview";
}

export default function SpecialistsPage() {
  const { t } = useAdminT();
  const { categoriesData, specialistsData, analytics } = useLoaderData() as {
    categoriesData: SpecialistCategoryListResponse;
    specialistsData: SpecialistListResponse;
    analytics: MarketplaceAnalyticsData | null;
  };
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const fetcher = useFetcher<SpecialistsPageActionResponse>();
  const revalidator = useRevalidator();

  const categories = categoriesData?.data ?? [];
  const specialists = specialistsData?.data ?? [];
  const activeTab = parseTab(searchParams.get("tab"));

  const setActiveTab = useCallback(
    (tab: PageTab) => {
      const next = new URLSearchParams(searchParams);
      if (tab === "overview") next.delete("tab");
      else next.set("tab", tab);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<SpecialistStatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [viewMode, setViewMode] = useState<SpecialistViewMode>(readStoredViewMode);
  const [reachFilter, setReachFilter] = useState(false);
  const [issueFilter, setIssueFilter] = useState<string | null>(null);

  const [categoryDrawerOpen, setCategoryDrawerOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<SpecialistCategory | null>(null);
  const [inspectingSpecialist, setInspectingSpecialist] = useState<Specialist | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Specialist | null>(null);

  const readinessById = useMemo(() => {
    const map = new Map<string, string[]>();
    if (analytics?.issueIndex) {
      for (const [id, issues] of Object.entries(analytics.issueIndex)) {
        map.set(id, issues);
      }
    } else {
      for (const row of analytics?.leaderboard ?? []) {
        map.set(row.specialistId, row.issues);
      }
    }
    return map;
  }, [analytics]);

  useEffect(() => {
    localStorage.setItem(VIEW_MODE_KEY, viewMode);
  }, [viewMode]);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data) {
      const d = fetcher.data;
      if (d.success) {
        toast.success(d.message);
        revalidator.revalidate();
      } else {
        toast.error(d.error || t("common.actionFailed"));
      }
      fetcher.reset();
    }
  }, [fetcher.state, fetcher.data, revalidator, fetcher, t]);

  const stats = useMemo(() => {
    const total = specialists.length;
    const active = specialists.filter((s) => s.isActive !== false).length;
    const portal = specialists.filter((s) => s.portal_enabled).length;
    const withCountries = specialists.filter((s) => (s.countries?.length ?? 0) > 0).length;
    return { total, active, portal, withCountries, categories: categories.length };
  }, [specialists, categories.length]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const spec of specialists) {
      for (const id of specialistCategoryIds(spec)) {
        map.set(id, (map.get(id) ?? 0) + 1);
      }
    }
    return map;
  }, [specialists]);

  const categoryFilterOptions = useMemo(
    () =>
      categories.map((cat) => ({
        _id: cat._id,
        label: cat.title?.en || cat.title?.ka || cat._id,
        count: categoryCounts.get(cat._id) ?? 0,
      })),
    [categories, categoryCounts],
  );

  const selectedCategoryLabel = categoryFilterOptions.find((c) => c._id === categoryFilter)?.label;

  const filteredSpecialists = useMemo(() => {
    let list = [...specialists].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const q = search.trim().toLowerCase();

    if (q) {
      list = list.filter((s) => {
        const haystack = [
          s.name,
          s.specialty,
          s.bio,
          ...(s.tags ?? []),
          ...(s.countries ?? []),
          ...(s.languages ?? []),
          s.portal_user_email,
          s.invite_code,
          s.referral_code,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      });
    }

    if (statusFilter === "active") list = list.filter((s) => s.isActive !== false);
    if (statusFilter === "inactive") list = list.filter((s) => s.isActive === false);
    if (statusFilter === "portal") list = list.filter((s) => s.portal_enabled);
    if (reachFilter) list = list.filter((s) => (s.countries?.length ?? 0) > 0);

    if (categoryFilter) {
      list = list.filter((s) => specialistCategoryIds(s).includes(categoryFilter));
    }

    if (issueFilter === "missing_profile") {
      list = list.filter((s) => {
        const noBio = !s.bio?.trim();
        const noCats = specialistCategoryIds(s).length === 0;
        const noService = !(s.services ?? []).some(
          (svc) => Boolean(svc.title?.trim()) && typeof svc.duration_minutes === "number" && svc.duration_minutes > 0,
        );
        return noBio || noCats || noService;
      });
    } else if (issueFilter === "no_priced_service" || issueFilter === "no_timed_service") {
      list = list.filter(
        (s) =>
          !(s.services ?? []).some(
            (svc) => Boolean(svc.title?.trim()) && typeof svc.duration_minutes === "number" && svc.duration_minutes > 0,
          ),
      );
    } else if (issueFilter === "invite_failed") {
      list = list.filter((s) => s.invite_delivery_status === "failed");
    } else if (issueFilter === "invite_deferred") {
      list = list.filter((s) => s.invite_delivery_status === "deferred");
    } else if (issueFilter === "must_change_password") {
      list = list.filter((s) => s.must_change_password);
    } else if (issueFilter === "trial_not_started") {
      list = list.filter((s) => s.portal_enabled && !s.trialStartedAt);
    } else if (issueFilter === "trial_ending") {
      const now = Date.now();
      const week = 7 * 86400000;
      list = list.filter((s) => {
        if (!s.trialEndsAt) return false;
        const end = new Date(s.trialEndsAt).getTime();
        return s.specialistSubscriptionStatus === "trialing" && end >= now && end - now <= week;
      });
    } else if (issueFilter === "trial_expired") {
      list = list.filter((s) => (readinessById.get(s._id) ?? []).includes("trial_expired"));
    } else if (issueFilter?.startsWith("saas:")) {
      const status = issueFilter.slice(5);
      list = list.filter((s) => (s.specialistSubscriptionStatus ?? "none") === status);
    } else if (issueFilter) {
      list = list.filter((s) => (readinessById.get(s._id) ?? []).includes(issueFilter));
    }

    return list;
  }, [
    specialists,
    search,
    statusFilter,
    categoryFilter,
    reachFilter,
    issueFilter,
    readinessById,
  ]);

  const clearAllFilters = useCallback(() => {
    setSearch("");
    setStatusFilter("all");
    setCategoryFilter("");
    setReachFilter(false);
    setIssueFilter(null);
  }, []);

  const applySuggestion = useCallback(
    (suggestion?: MarketplaceSuggestion) => {
      setActiveTab("directory");
      if (!suggestion) return;
      if (suggestion.code === "missing_profile" || suggestion.code === "no_priced_service") {
        setIssueFilter(suggestion.code);
        setStatusFilter("all");
        return;
      }
      if (suggestion.code === "no_stripe") {
        setStatusFilter("portal");
        setIssueFilter("no_stripe");
        return;
      }
      setIssueFilter(suggestion.code);
    },
    [setActiveTab],
  );

  const handleSaveCategory = (payload: {
    title: { en: string; ka: string; ru?: string; ja?: string };
  }) => {
    fetcher.submit(
      {
        type: "category",
        intent: editingCategory ? "update" : "create",
        id: editingCategory?._id ?? "",
        payload: JSON.stringify(payload),
      },
      { method: "post" },
    );
    setCategoryDrawerOpen(false);
    setEditingCategory(null);
  };

  const handleDeleteCategory = (id: string) => {
    fetcher.submit({ type: "category", intent: "delete", id }, { method: "post" });
  };

  const requestDeleteSpecialist = (spec: Specialist) => {
    setPendingDelete(spec);
  };

  const confirmDeleteSpecialist = () => {
    if (!pendingDelete) return;
    fetcher.submit(
      { type: "specialist", intent: "delete", id: pendingDelete._id },
      { method: "post" },
    );
    setPendingDelete(null);
  };

  const openInspectSpecialist = (spec: Specialist) => {
    setInspectingSpecialist(spec);
    void axiosAuth
      .get<{ data?: Specialist } | Specialist>(`/api/v1/specialists/${spec._id}`)
      .then((res) => {
        const raw = res.data;
        const detail =
          raw && typeof raw === "object" && "data" in raw && raw.data
            ? raw.data
            : (raw as Specialist);
        if (detail?._id) setInspectingSpecialist(detail);
      })
      .catch(() => undefined);
  };

  const openInspectById = (id: string) => {
    const spec = specialists.find((s) => s._id === id);
    if (spec) openInspectSpecialist(spec);
  };

  const openEditSpecialist = (spec: Specialist) => {
    navigate(`/specialists/${spec._id}/edit`);
  };

  const isSubmitting = fetcher.state !== "idle";
  const isRefreshing = revalidator.state === "loading";
  const readinessSummary = analytics?.summary?.readiness;

  const hubTabs: Array<{ id: PageTab; label: string; count?: number }> = [
    { id: "overview", label: t("specialists.tab.overview") },
    { id: "directory", label: t("specialists.tab.directory"), count: stats.total },
    { id: "categories", label: t("specialists.tab.categories"), count: stats.categories },
  ];

  return (
    <AdminPageShell className="space-y-6">
      <AdminPageHeader
        icon={<Stethoscope className="h-5 w-5" />}
        title={t("pages.specialists.title")}
        description={t("pages.specialists.desc")}
        badge={
          readinessSummary && readinessSummary.unhealthy > 0 ? (
            <span className="mb-2 inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">
              {t("specialists.hub.attentionBadge", { n: readinessSummary.unhealthy })}
            </span>
          ) : null
        }
        actions={
          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
            <Link
              to="/specialists/booking"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-100 transition-colors hover:border-amber-400/60 hover:bg-amber-500/15"
            >
              <CalendarClock className="h-4 w-4 shrink-0" />
              {t("nav.bookingHealth")}
              {readinessSummary && readinessSummary.unhealthy > 0 ? (
                <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px]">
                  {readinessSummary.unhealthy}
                </span>
              ) : null}
            </Link>
            <Link
              to="/specialists/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-admin-primary px-4 py-2.5 text-sm font-bold text-admin-bg shadow-sm transition-all hover:brightness-110"
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.5} />
              {t("specialists.newSpecialist")}
            </Link>
          </div>
        }
      />

      <div className="space-y-4 sm:space-y-6 admin-fade-up" style={{ animationDelay: "80ms" }}>
        <div className="flex gap-1 rounded-xl border border-admin-border/50 bg-admin-panel/30 p-1">
          {hubTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors sm:flex-none sm:px-5 ${
                activeTab === tab.id
                  ? "bg-admin-primary text-admin-bg shadow-sm"
                  : "text-admin-text-dim hover:bg-admin-bg/50 hover:text-admin-text"
              }`}
            >
              {tab.label}
              {tab.count != null ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-mono ${
                    activeTab === tab.id
                      ? "bg-white/20 text-white"
                      : "bg-admin-bg text-admin-text-muted"
                  }`}
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {activeTab === "overview" ? (
          <SpecialistsOverviewPanel
            analytics={analytics}
            onOpenSpecialist={openInspectById}
            onGoDirectory={(opts) => applySuggestion(opts?.suggestion)}
          />
        ) : null}

        {activeTab === "directory" ? (
          <AdminCard padding="none" className="overflow-hidden">
            <div className="border-b border-admin-border bg-admin-panel/60 p-4 sm:p-5">
              <SpecialistToolbar
                search={search}
                onSearchChange={setSearch}
                statusFilter={statusFilter}
                onStatusFilterChange={(v) => {
                  setStatusFilter(v);
                  setReachFilter(false);
                }}
                categoryFilter={categoryFilter}
                onCategoryFilterChange={setCategoryFilter}
                categories={categoryFilterOptions}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                resultCount={filteredSpecialists.length}
                totalCount={specialists.length}
                onClearFilters={clearAllFilters}
                reachFilter={reachFilter}
                onReachFilterChange={setReachFilter}
              />
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              <SpecialistActiveFilters
                search={search}
                statusFilter={statusFilter}
                categoryFilter={categoryFilter}
                categoryLabel={selectedCategoryLabel}
                onClearSearch={() => setSearch("")}
                onClearStatus={() => setStatusFilter("all")}
                onClearCategory={() => setCategoryFilter("")}
                onClearAll={clearAllFilters}
              />
              <div className="flex flex-wrap gap-2">
                {[
                  ["invite_failed", "specialists.filter.inviteFailed"],
                  ["invite_deferred", "specialists.filter.inviteDeferred"],
                  ["must_change_password", "specialists.filter.mustChangePassword"],
                  ["trial_not_started", "specialists.filter.trialNotStarted"],
                  ["trial_ending", "specialists.filter.trialEnding"],
                  ["trial_expired", "specialists.filter.trialExpired"],
                  ["saas:trialing", "specialists.filter.saasTrialing"],
                  ["saas:active", "specialists.filter.saasActive"],
                  ["saas:past_due", "specialists.filter.saasPastDue"],
                  ["saas:cancelled", "specialists.filter.saasCancelled"],
                  ["saas:expired", "specialists.filter.saasExpired"],
                  ["saas:none", "specialists.filter.saasNone"],
                ].map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setIssueFilter(issueFilter === code ? null : code)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      issueFilter === code
                        ? "border-admin-primary bg-admin-primary/15 text-admin-primary"
                        : "border-admin-border text-admin-text-dim"
                    }`}
                  >
                    {label.includes(".") ? t(label as "specialists.filter.inviteFailed") : label}
                  </button>
                ))}
              </div>
              {reachFilter || issueFilter ? (
                <div className="flex flex-wrap items-center gap-2">
                  {reachFilter ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-admin-warning/30 bg-admin-warning/10 px-2.5 py-1 text-[11px] font-medium text-admin-warning">
                      {t("specialists.filter.withCountries")}
                      <button
                        type="button"
                        onClick={() => setReachFilter(false)}
                        aria-label={t("specialists.filter.remove")}
                      >
                        ×
                      </button>
                    </span>
                  ) : null}
                  {issueFilter ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-admin-error/30 bg-admin-error/10 px-2.5 py-1 text-[11px] font-medium text-admin-error">
                      {issueFilter}
                      <button
                        type="button"
                        onClick={() => setIssueFilter(null)}
                        aria-label={t("specialists.filter.remove")}
                      >
                        ×
                      </button>
                    </span>
                  ) : null}
                </div>
              ) : null}

              {isRefreshing ? (
                <SpecialistListSkeleton count={viewMode === "grid" ? 4 : 6} />
              ) : filteredSpecialists.length === 0 ? (
                <SpecialistEmptyState
                  title={
                    specialists.length === 0
                      ? t("specialists.empty.noSpecialists")
                      : t("specialists.empty.noMatches")
                  }
                  description={
                    specialists.length === 0
                      ? t("specialists.empty.noSpecialistsDesc")
                      : t("specialists.empty.noMatchesDesc")
                  }
                  actionLabel={
                    specialists.length === 0
                      ? t("specialists.empty.addSpecialist")
                      : t("specialists.empty.clearFilters")
                  }
                  icon={specialists.length === 0 ? "👤" : "🔍"}
                  onAction={() => {
                    if (specialists.length === 0) navigate("/specialists/new");
                    else clearAllFilters();
                  }}
                />
              ) : viewMode === "table" ? (
                <AdminTable className="border-x-0 border-b-0 rounded-none">
                  <AdminTableHead>
                    <tr>
                      <AdminTh>{t("specialists.table.specialist")}</AdminTh>
                      <AdminTh className="hidden md:table-cell">
                        {t("specialists.table.categories")}
                      </AdminTh>
                      <AdminTh className="hidden lg:table-cell">{t("specialists.table.bio")}</AdminTh>
                      <AdminTh className="hidden sm:table-cell">{t("specialists.table.reach")}</AdminTh>
                      <AdminTh>{t("common.status")}</AdminTh>
                      <AdminTh className="text-right">{t("specialists.table.ops")}</AdminTh>
                    </tr>
                  </AdminTableHead>
                  <AdminTableBody>
                    {filteredSpecialists.map((spec) => (
                      <SpecialistTableRow
                        key={spec._id}
                        specialist={spec}
                        readinessIssues={readinessById.get(spec._id)}
                        onInspect={() => openInspectSpecialist(spec)}
                        onEdit={() => openEditSpecialist(spec)}
                        onDelete={() => requestDeleteSpecialist(spec)}
                      />
                    ))}
                  </AdminTableBody>
                </AdminTable>
              ) : viewMode === "list" ? (
                <div className="space-y-2 sm:space-y-3">
                  {filteredSpecialists.map((spec) => (
                    <SpecialistListItem
                      key={spec._id}
                      specialist={spec}
                      readinessIssues={readinessById.get(spec._id)}
                      onInspect={() => openInspectSpecialist(spec)}
                      onEdit={() => openEditSpecialist(spec)}
                      onDelete={() => requestDeleteSpecialist(spec)}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {filteredSpecialists.map((spec) => (
                    <SpecialistCard
                      key={spec._id}
                      specialist={spec}
                      readinessIssues={readinessById.get(spec._id)}
                      onInspect={() => openInspectSpecialist(spec)}
                      onEdit={() => openEditSpecialist(spec)}
                      onDelete={() => requestDeleteSpecialist(spec)}
                    />
                  ))}
                </div>
              )}
            </div>
          </AdminCard>
        ) : null}

        {activeTab === "categories" ? (
          <AdminSection
            title={t("specialists.categories.title")}
            description={t("specialists.categories.desc")}
            headerRight={
              <ButtonComponent
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditingCategory(null);
                  setCategoryDrawerOpen(true);
                }}
                className="w-full sm:w-auto"
              >
                {t("specialists.categories.add")}
              </ButtonComponent>
            }
          >
            {categories.length === 0 ? (
              <SpecialistEmptyState
                title={t("specialists.categories.empty")}
                description={t("specialists.categories.emptyDesc")}
                actionLabel={t("specialists.categories.create")}
                icon="🏷"
                onAction={() => {
                  setEditingCategory(null);
                  setCategoryDrawerOpen(true);
                }}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {categories.map((cat) => (
                  <CategoryRow
                    key={cat._id}
                    category={cat}
                    specialistCount={categoryCounts.get(cat._id) ?? 0}
                    onEdit={() => {
                      setEditingCategory(cat);
                      setCategoryDrawerOpen(true);
                    }}
                    onDelete={() => handleDeleteCategory(cat._id)}
                  />
                ))}
              </div>
            )}
          </AdminSection>
        ) : null}
      </div>

      {categoryDrawerOpen ? (
        <CategoryEditorDrawer
          category={editingCategory}
          onClose={() => {
            setCategoryDrawerOpen(false);
            setEditingCategory(null);
          }}
          onSave={handleSaveCategory}
          isSubmitting={isSubmitting}
        />
      ) : null}

      {inspectingSpecialist ? (
        <SpecialistDetailDrawer
          specialist={inspectingSpecialist}
          onClose={() => setInspectingSpecialist(null)}
          onEdit={() => {
            openEditSpecialist(inspectingSpecialist);
            setInspectingSpecialist(null);
          }}
          onDeleted={() => {
            setInspectingSpecialist(null);
            revalidator.revalidate();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete specialist?"
        message={
          pendingDelete
            ? `Remove ${pendingDelete.name} from the directory and portal. Profile, client notes, and login are deleted. Bookings/payouts stay for accounting; a redacted admin archive is kept (tax/ops — legal obligation & dispute defense).`
            : undefined
        }
        confirmLabel="Delete permanently"
        variant="danger"
        loading={isSubmitting}
        onCancel={() => {
          if (!isSubmitting) setPendingDelete(null);
        }}
        onConfirm={confirmDeleteSpecialist}
      />
    </AdminPageShell>
  );
}
