import { useState, Suspense, useEffect, useMemo, useRef, type ReactNode, type Dispatch, type SetStateAction } from "react";
import { Ban, Download, ShieldOff, Users } from "lucide-react";
import { toast } from "sonner";
import { useLoaderData, Await, Form, useSubmit, useNavigation, useLocation, useNavigate } from "react-router";
import { UserDetailDrawer } from "../../components/drawers/user-detail-drawer";
import { PsychotypeBadge } from "../../components/ui/psychotypeBadge";
import { NeuralDistributionCard } from "../../components/cards/psychotipe";
import { TopOperatorsCard } from "../../components/cards/top-operator";
import { SignupIpClustersCard } from "../../components/cards/signup-ip-clusters";
import type { StatsUserTypes } from "../../types/stats/user";
import type { UsersDataType } from "../../types/user/user";
import { useDebounceCallback } from "usehooks-ts";
import axiosAuth from "../../helper/axios";
import {
    AdminBadge,
    AdminCard,
    AdminPageHeader,
    AdminPageShell,
    AdminTable,
    AdminTableBody,
    AdminTableHead,
    AdminTd,
    AdminTh,
    AdminToolbar,
    AdminTr,
} from "../../components/admin";
import { useAdminT } from "../../store/locale/locale";
import { displaySignupIp } from "../../helper/signup-ip";
import { adminErrorMessage, downloadBlob } from "../../helper/admin-error";
import { useStaffRole } from "../../features/auth/role-access";
import {
    userDirectoryHasActiveFilters,
    userDirectoryParams,
    type UserDirectoryFilters,
} from "../../features/stats/user.loaders";
import { countryToFlag, getCountryName } from "../../lib/countries";
import { KpiSparkStrip } from "../../components/charts/kpi-spark-strip";
import { SignupSeriesChart } from "../../components/charts/signup-series-chart";
import { MixBarChart } from "../../components/charts/mix-bar-chart";
import { GeoDirectoryFilter } from "../../components/geo/GeoDirectoryFilter";
import { applyGeoCountryFilter } from "../../features/stats/geo-filter";
import { MetricGlossary } from "../../components/admin/metric-glossary";
import { PsychotypeByCountryCard } from "../../components/users/psychotype-by-country-card";
import { PainThemesByCountryCard } from "../../components/users/pain-themes-by-country-card";
import { formatDeltaPct, seriesDeltaPct } from "../../lib/kpi-delta";

const SAVED_VIEWS: Array<{ id: string; params: Record<string, string> }> = [
    { id: "unverified", params: { verified: "0", role: "user" } },
    { id: "blocked", params: { status: "blocked", role: "user" } },
    { id: "subscribers", params: { subscription: "subscribed", role: "user" } },
    { id: "trial", params: { subscription: "trial", role: "user" } },
    { id: "trialExpired", params: { subscription: "trial_expired", role: "user" } },
    { id: "grace", params: { subscription: "grace", role: "user" } },
    { id: "expiring", params: { subscription: "expiring", role: "user" } },
    { id: "pending", params: { psychotype: "PENDING", role: "user" } },
];

function membershipCell(
    user: UsersDataType["data"][0],
    t: ReturnType<typeof useAdminT>["t"],
): string {
    if (user.isSubscribed) {
        return `${user.subscriptionProvider ?? "sub"} · ${user.subscriptionStatus ?? "active"}`;
    }
    if (user.subscriptionStatus === "grace_period" || user.subscriptionStatus === "billing_retry") {
        return user.subscriptionStatus;
    }
    if (user.app_trial_ends_at && new Date(user.app_trial_ends_at).getTime() > Date.now()) {
        return t("pages.users.filter.trial");
    }
    if (user.app_trial_ends_at && new Date(user.app_trial_ends_at).getTime() <= Date.now()) {
        return t("pages.users.filter.trialExpired");
    }
    return t("pages.users.filter.free");
}

const PSYCHOTYPES = ["STALKER", "WARRIOR", "SHAMAN", "ARCHITECT", "SPARK", "ANOMALY", "PENDING"];

function FilterSelect({ name, value, label, children }: { name: string; value: string; label: string; children: ReactNode }) {
    return (
        <select
            key={`${name}:${value}`}
            name={name}
            defaultValue={value}
            aria-label={label}
            title={label}
            className="rounded-lg border border-admin-border bg-admin-elevated px-2.5 py-2 text-[11px] text-admin-text outline-none transition-colors focus:border-admin-primary"
        >
            {children}
        </select>
    );
}

function formatCreatedAt(value: string | Date | undefined): string {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    const now = new Date();
    const sameDay =
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate();
    if (sameDay) {
        return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    }
    return date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
}

export default function UsersPage() {
    const { t } = useAdminT();
    const { userStatsData, usersData, initialEmail, initialSignupIp, filters } = useLoaderData() as {
        userStatsData: Promise<StatsUserTypes['data']>,
        usersData: Promise<UsersDataType>,
        initialEmail: string,
        initialSignupIp: string,
        filters: UserDirectoryFilters,
    };
    const [exporting, setExporting] = useState(false);
    const [bulkBusy, setBulkBusy] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [visibleRows, setVisibleRows] = useState<UsersDataType["data"]>([]);
    const [emailInput, setEmailInput] = useState(initialEmail);
    const searchInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (document.activeElement !== searchInputRef.current) {
            setEmailInput(initialEmail);
        }
    }, [initialEmail]);
    const staffRole = useStaffRole();
    const location = useLocation();
    const navigate = useNavigate();
    const [selectedUser, setSelectedUser] = useState<UsersDataType['data'][0] | null>(null);

    const submit = useSubmit();
    const navigation = useNavigation();

    useEffect(() => {
        const openUserId = (location.state as { openUserId?: string })?.openUserId;
        if (!openUserId) return;
        axiosAuth.get<{ data: UsersDataType["data"][0] }>(`/api/v1/auth/users/${openUserId}`)
            .then((res) => {
                setSelectedUser(res.data.data);
                navigate(location.pathname, { replace: true, state: {} });
            })
            .catch(() => {});
    }, [location.state, location.pathname, navigate]);

    useEffect(() => {
        setSelectedIds(new Set());
    }, [location.search]);

    const debouncedSubmit = useDebounceCallback((target: HTMLFormElement) => {
        const isFirstSearch = initialEmail === "" && !initialSignupIp;
        submit(target, { replace: !isFirstSearch });
    }, 500);

    const isSearching = navigation.state === "loading" && navigation.location?.pathname === location.pathname;

    const withParams = (mutate: (params: URLSearchParams) => void) => {
        const params = new URLSearchParams(location.search);
        mutate(params);
        navigate({ pathname: location.pathname, search: params.toString() });
    };

    const filterByIp = (ip: string) => withParams((p) => {
        p.set("signup_ip", ip);
        p.delete("page");
    });

    const clearIpFilter = () => withParams((p) => {
        p.delete("signup_ip");
        p.delete("page");
    });

    const filterByCountry = (country: string) => withParams((p) => {
        applyGeoCountryFilter(p, "declared", country);
    });

    const clearCountryFilter = () => withParams((p) => {
        p.delete("country");
        p.delete("page");
    });

    const filterByIpCountry = (country: string) => withParams((p) => {
        applyGeoCountryFilter(p, "ip", country);
    });

    const clearIpCountryFilter = () => withParams((p) => {
        p.delete("signup_ip_country");
        p.delete("page");
    });

    const drillPsychoCountry = (opts: {
        mode: "declared" | "ip";
        country: string;
        psychotype?: string;
    }) =>
        withParams((p) => {
            applyGeoCountryFilter(p, opts.mode, opts.country);
            if (opts.psychotype) p.set("psychotype", opts.psychotype);
            else p.delete("psychotype");
            p.delete("page");
        });

    const goToPage = (next: number) => withParams((p) => p.set("page", String(next)));

    const exportCsv = async () => {
        setExporting(true);
        try {
            const res = await axiosAuth.get<Blob>("/api/v1/auth/users/export.csv", {
                params: userDirectoryParams(filters),
                responseType: "blob",
            });
            downloadBlob(res.data, `gzame-users-${new Date().toISOString().slice(0, 10)}.csv`);
        } catch (err) {
            toast.error(adminErrorMessage(err, t("pages.users.exportFailed")));
        } finally {
            setExporting(false);
        }
    };

    const exportSelected = () => {
        const rows = visibleRows.filter((u) => selectedIds.has(u._id));
        if (rows.length === 0) return;
        const header = [
            "id",
            "email",
            "nickname",
            "status",
            "role",
            "psychotype",
            "email_verified",
            "subscribed",
            "provider",
            "country",
            "signup_ip_country",
            "signup_ip",
            "streak",
            "level",
        ];
        const lines = [
            header.join(","),
            ...rows.map((u) =>
                [
                    u._id,
                    u.email,
                    u.nickname,
                    u.status,
                    u.role ?? "",
                    u.psychotype,
                    u.email_activation ? "1" : "0",
                    u.isSubscribed ? "1" : "0",
                    u.subscriptionProvider ?? "",
                    u.profile?.country ?? "",
                    u.signup_ip_country ?? "",
                    displaySignupIp(u.signup_ip) ?? "",
                    u.currentStreakDays ?? "",
                    u.currentLevel ?? "",
                ]
                    .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
                    .join(","),
            ),
        ];
        downloadBlob(
            new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }),
            `gzame-users-selected-${new Date().toISOString().slice(0, 10)}.csv`,
        );
    };

    const bulkStatus = async (action: "ban" | "unban") => {
        if (staffRole !== "admin" || selectedIds.size === 0) return;
        const reason =
            action === "ban"
                ? window.prompt(t("pages.users.bulk.banReason")) ?? ""
                : t("pages.users.bulk.unbanReason");
        if (action === "ban" && !reason.trim()) {
            toast.error(t("pages.users.bulk.reasonRequired"));
            return;
        }
        setBulkBusy(true);
        try {
            const res = await axiosAuth.patch<{
                data?: { ok?: number; failed?: number };
            }>("/api/v1/auth/users/bulk-status", {
                ids: [...selectedIds],
                action,
                reason: reason.trim() || undefined,
            });
            const ok = res.data?.data?.ok ?? selectedIds.size;
            const failed = res.data?.data?.failed ?? 0;
            toast.success(
                t("pages.users.bulk.done", { ok, failed }),
            );
            setSelectedIds(new Set());
            navigate({ pathname: location.pathname, search: location.search }, { replace: true });
        } catch (err) {
            toast.error(adminErrorMessage(err, t("pages.users.bulk.failed")));
        } finally {
            setBulkBusy(false);
        }
    };

    const allVisibleSelected = useMemo(
        () => visibleRows.length > 0 && visibleRows.every((u) => selectedIds.has(u._id)),
        [visibleRows, selectedIds],
    );

    const toggleAllVisible = () => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (allVisibleSelected) {
                for (const u of visibleRows) next.delete(u._id);
            } else {
                for (const u of visibleRows) next.add(u._id);
            }
            return next;
        });
    };

    const toggleOne = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    return (
        <AdminPageShell className="space-y-6">
            <AdminPageHeader
                title={t("pages.users.directory")}
                icon={<Users className="h-5 w-5" />}
                actions={<MetricGlossary />}
            />

            <Suspense fallback={<StatsLoadingSkeleton />}>
                <Await resolve={userStatsData}>
                    {(resolvedData) => {
                        const stats = resolvedData?.stats;
                        const totals = stats?.totals ?? {
                            totalUsers: 0,
                            activeUsers: 0,
                            blockedUsers: 0,
                            subscribers: 0,
                            avgLevel: 0,
                            avgStreak: 0,
                            totalSubPsichotypeUsers: 0,
                        };
                        const growth = stats?.growth ?? { newToday: 0, newThisWeek: 0 };
                        const spark = (stats?.signupSeries ?? []).map((s) => s.signups);
                        const filtersActive = userDirectoryHasActiveFilters(filters);
                        return (
                            <div className="space-y-5">
                                {filtersActive ? (
                                    <p className="rounded-lg border border-admin-warning/30 bg-admin-warning/5 px-3 py-2 text-[11px] text-admin-warning">
                                        {t("pages.users.statsGlobalNote")}
                                    </p>
                                ) : null}
                                <KpiSparkStrip
                                    items={[
                                        {
                                            key: "pop",
                                            label: t("pages.users.population"),
                                            value: (totals.totalUsers ?? 0).toLocaleString(),
                                            hint: `+${growth.newThisWeek ?? 0}`,
                                            delta: formatDeltaPct(seriesDeltaPct(spark, 7)),
                                            spark,
                                            accent: "#1E6B59",
                                        },
                                        {
                                            key: "active",
                                            label: t("pages.users.active"),
                                            value: (totals.activeUsers ?? 0).toLocaleString(),
                                            accent: "#37A169",
                                        },
                                        {
                                            key: "blocked",
                                            label: t("pages.users.blocked"),
                                            value: (totals.blockedUsers ?? 0).toLocaleString(),
                                            accent: "#E53E3E",
                                        },
                                        {
                                            key: "intel",
                                            label: t("pages.users.avgIntel"),
                                            value: `L${totals.avgLevel ?? 0}`,
                                            hint: t("pages.users.avgStreakHint", {
                                                n: totals.avgStreak ?? 0,
                                            }),
                                            accent: "#805AD5",
                                        },
                                        {
                                            key: "onboarding",
                                            label: t("pages.users.onboarding"),
                                            value: `${stats?.onboardingCompletionRate ?? 0}%`,
                                            accent: "#D69E2E",
                                        },
                                        {
                                            key: "subs",
                                            label: t("pages.users.subscribers"),
                                            value: (totals.subscribers ?? 0).toLocaleString(),
                                            hint: `${stats?.subscriptionRate ?? 0}%`,
                                            accent: "#2B6CB0",
                                        },
                                        {
                                            key: "trial",
                                            label: t("pages.users.trialUsers"),
                                            value: (totals.trialUsers ?? 0).toLocaleString(),
                                            hint: t("pages.users.trialExpired") + `: ${totals.trialExpiredUnpaid ?? 0}`,
                                            accent: "#1E6B59",
                                        },
                                        {
                                            key: "grace",
                                            label: t("pages.users.graceUsers"),
                                            value: (totals.graceUsers ?? 0).toLocaleString(),
                                            accent: "#D69E2E",
                                        },
                                    ]}
                                />

                                <div className="relative z-0 grid grid-cols-12 items-start gap-4">
                                    <div className="col-span-12 min-w-0 space-y-4 lg:col-span-8">
                                        <SignupSeriesChart
                                            title={t("pages.users.charts.signups30d")}
                                            series={stats?.signupSeries ?? []}
                                            height={200}
                                        />
                                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                            <MixBarChart
                                                title={t("pages.users.charts.psychotype")}
                                                rows={(stats?.psychotypeDistribution ?? []).map((r) => ({
                                                    _id: String(r._id),
                                                    count: r.count,
                                                }))}
                                                height={160}
                                            />
                                            <MixBarChart
                                                title={t("pages.users.charts.providers")}
                                                rows={stats?.subscriptionProviderMix ?? []}
                                                height={160}
                                                labelMap={{
                                                    free: t("pages.users.filter.free"),
                                                    stripe: t("users.sub.provider.stripe"),
                                                    apple: t("users.sub.provider.apple"),
                                                    google: t("users.sub.provider.google"),
                                                    revenuecat: t("users.sub.provider.revenuecat"),
                                                    admin: t("users.sub.provider.admin"),
                                                    trial: t("users.sub.provider.trial"),
                                                    unknown: t("common.unknown"),
                                                }}
                                            />
                                        </div>
                                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                            <MixBarChart
                                                title={t("pages.users.charts.statusMix")}
                                                rows={stats?.statusMix ?? []}
                                                height={140}
                                            />
                                            <MixBarChart
                                                title={t("pages.users.charts.roleMix")}
                                                rows={stats?.roleMix ?? []}
                                                height={140}
                                            />
                                        </div>
                                        <PsychotypeByCountryCard onDrill={drillPsychoCountry} />
                                        <PainThemesByCountryCard />
                                    </div>
                                    <div className="col-span-12 min-w-0 lg:col-span-4">
                                        <GeoDirectoryFilter
                                            declared={stats?.countryDistribution ?? []}
                                            ip={stats?.ipCountryDistribution ?? []}
                                            totalUsers={totals.totalUsers ?? 0}
                                            activeCountry={filters.country}
                                            activeIpCountry={filters.signupIpCountry}
                                            onSelectCountry={filterByCountry}
                                            onSelectIpCountry={filterByIpCountry}
                                        />
                                    </div>
                                </div>
                            </div>
                        );
                    }}
                </Await>
            </Suspense>

            <div className="relative z-10 grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
                <div className="space-y-4 xl:col-span-8">
                    <AdminCard padding="none" className="relative z-10 overflow-hidden">
                        <AdminToolbar
                            className="rounded-none border-x-0 border-t-0"
                            left={
                                <h2 className="text-sm font-semibold text-admin-text">
                                    {t("pages.users.tableUsers")}
                                </h2>
                            }
                            right={
                                staffRole === "admin" ? (
                                    <button
                                        type="button"
                                        onClick={() => void exportCsv()}
                                        disabled={exporting}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-admin-border bg-admin-elevated px-3 py-2 text-[11px] font-semibold text-admin-text transition-colors hover:border-admin-primary hover:text-admin-primary disabled:opacity-50"
                                    >
                                        <Download className="h-3.5 w-3.5" />
                                        {exporting ? t("common.processing") : t("pages.users.exportCsv")}
                                    </button>
                                ) : null
                            }
                        >{null}</AdminToolbar>

                        {staffRole === "admin" && selectedIds.size > 0 ? (
                            <div className="flex flex-wrap items-center gap-2 border-b border-admin-border/60 bg-admin-elevated/40 px-4 py-2">
                                <span className="text-[11px] font-semibold text-admin-text">
                                    {t("pages.users.bulk.selected", { count: selectedIds.size })}
                                </span>
                                <button
                                    type="button"
                                    disabled={bulkBusy}
                                    onClick={() => void bulkStatus("ban")}
                                    className="inline-flex items-center gap-1 rounded-lg border border-admin-error/40 bg-admin-error/10 px-2.5 py-1.5 text-[11px] font-semibold text-admin-error disabled:opacity-50"
                                >
                                    <Ban className="h-3.5 w-3.5" />
                                    {t("pages.users.bulk.block")}
                                </button>
                                <button
                                    type="button"
                                    disabled={bulkBusy}
                                    onClick={() => void bulkStatus("unban")}
                                    className="inline-flex items-center gap-1 rounded-lg border border-admin-border px-2.5 py-1.5 text-[11px] font-semibold text-admin-text disabled:opacity-50"
                                >
                                    <ShieldOff className="h-3.5 w-3.5" />
                                    {t("pages.users.bulk.unblock")}
                                </button>
                                <button
                                    type="button"
                                    onClick={exportSelected}
                                    className="inline-flex items-center gap-1 rounded-lg border border-admin-border px-2.5 py-1.5 text-[11px] font-semibold text-admin-text"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    {t("pages.users.bulk.exportSelected")}
                                </button>
                            </div>
                        ) : null}

                        <div className="flex flex-wrap gap-1.5 border-b border-admin-border/40 px-4 py-2">
                            <span className="mr-1 self-center text-[10px] font-semibold uppercase tracking-wide text-admin-text-muted">
                                {t("pages.users.savedViews")}
                            </span>
                            {SAVED_VIEWS.map((view) => (
                                <button
                                    key={view.id}
                                    type="button"
                                    onClick={() =>
                                        navigate({
                                            pathname: location.pathname,
                                            search: new URLSearchParams(view.params).toString(),
                                        })
                                    }
                                    className="rounded-md border border-admin-border bg-admin-elevated px-2 py-1 text-[10px] font-semibold text-admin-text-dim transition hover:border-admin-primary/40 hover:text-admin-text"
                                >
                                    {t(`pages.users.view.${view.id}` as "pages.users.view.unverified")}
                                </button>
                            ))}
                        </div>
                        <Form
                            method="get"
                            onChange={(e) => debouncedSubmit(e.currentTarget)}
                            className="flex flex-wrap items-center gap-2 border-b border-admin-border/60 px-4 py-3"
                        >
                            {initialSignupIp ? (
                                <input type="hidden" name="signup_ip" value={initialSignupIp} />
                            ) : null}
                            {filters.country ? (
                                <input type="hidden" name="country" value={filters.country} />
                            ) : null}
                            {filters.signupIpCountry ? (
                                <input type="hidden" name="signup_ip_country" value={filters.signupIpCountry} />
                            ) : null}
                            <div className="relative">
                                <input
                                    ref={searchInputRef}
                                    type="search"
                                    name="email"
                                    value={emailInput}
                                    onChange={(e) => setEmailInput(e.target.value)}
                                    className="w-64 rounded-lg border border-admin-border bg-admin-elevated px-3 py-2 text-[11px] text-admin-text outline-none transition-colors placeholder:text-admin-text-muted focus:border-admin-primary focus:ring-2 focus:ring-admin-primary/20"
                                    placeholder={t("pages.users.searchPlaceholder")}
                                />
                                {isSearching && (
                                    <div className="absolute right-2 top-2.5">
                                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-admin-primary border-t-transparent" />
                                    </div>
                                )}
                            </div>
                            <FilterSelect name="status" value={filters.status} label={t("pages.users.filter.status")}>
                                <option value="">{t("pages.users.filter.anyStatus")}</option>
                                <option value="active">{t("common.status.active")}</option>
                                <option value="blocked">{t("common.status.blocked")}</option>
                                <option value="inactive">{t("common.status.inactive")}</option>
                            </FilterSelect>
                            <FilterSelect name="role" value={filters.role} label={t("pages.users.filter.role")}>
                                <option value="user">{t("pages.users.filter.roleUser")}</option>
                                <option value="specialist">{t("pages.users.filter.roleSpecialist")}</option>
                                <option value="moderator">{t("pages.users.filter.roleModerator")}</option>
                                <option value="admin">{t("pages.users.filter.roleAdmin")}</option>
                                <option value="all">{t("pages.users.filter.roleAll")}</option>
                            </FilterSelect>
                            <FilterSelect name="psychotype" value={filters.psychotype} label={t("pages.users.filter.psychotype")}>
                                <option value="">{t("pages.users.filter.anyPsychotype")}</option>
                                {PSYCHOTYPES.map((p) => (
                                    <option key={p} value={p}>{p}</option>
                                ))}
                            </FilterSelect>
                            <FilterSelect name="subscription" value={filters.subscription} label={t("pages.users.filter.subscription")}>
                                <option value="">{t("pages.users.filter.anyPlan")}</option>
                                <option value="subscribed">{t("pages.users.filter.subscribed")}</option>
                                <option value="free">{t("pages.users.filter.free")}</option>
                                <option value="trial">{t("pages.users.filter.trial")}</option>
                                <option value="trial_expired">{t("pages.users.filter.trialExpired")}</option>
                                <option value="grace">{t("pages.users.filter.grace")}</option>
                                <option value="billing_retry">{t("pages.users.filter.billingRetry")}</option>
                                <option value="expiring">{t("pages.users.filter.expiring")}</option>
                                <option value="admin">{t("users.sub.provider.admin")}</option>
                                <option value="stripe">{t("users.sub.provider.stripe")}</option>
                                <option value="apple">{t("users.sub.provider.apple")}</option>
                                <option value="google">{t("users.sub.provider.google")}</option>
                                <option value="revenuecat">{t("users.sub.provider.revenuecat")}</option>
                            </FilterSelect>
                            <FilterSelect name="verified" value={filters.verified} label={t("pages.users.filter.verified")}>
                                <option value="">{t("pages.users.filter.anyVerified")}</option>
                                <option value="1">{t("pages.users.filter.verifiedYes")}</option>
                                <option value="0">{t("pages.users.filter.verifiedNo")}</option>
                            </FilterSelect>
                            <FilterSelect name="sort" value={filters.sort} label={t("pages.users.filter.sort")}>
                                <option value="newest">{t("pages.users.sort.newest")}</option>
                                <option value="oldest">{t("pages.users.sort.oldest")}</option>
                                <option value="level">{t("pages.users.sort.level")}</option>
                                <option value="streak">{t("pages.users.sort.streak")}</option>
                            </FilterSelect>
                        </Form>

                        {initialSignupIp ? (
                            <div className="flex items-center justify-between gap-3 border-b border-admin-warning/20 bg-admin-warning/5 px-4 py-2">
                                <p className="font-mono text-[11px] text-admin-warning">
                                    {t("pages.users.ipFilterBanner", { ip: initialSignupIp })}
                                </p>
                                <button
                                    type="button"
                                    onClick={clearIpFilter}
                                    className="text-[11px] font-semibold text-admin-primary hover:underline"
                                >
                                    {t("pages.users.ipFilterClear")}
                                </button>
                            </div>
                        ) : null}
                        {filters.country ? (
                            <div className="flex items-center justify-between gap-3 border-b border-admin-primary/20 bg-admin-primary/5 px-4 py-2">
                                <p className="text-[11px] text-admin-primary">
                                    {t("pages.users.countryFilterBanner", {
                                        country: `${countryToFlag(filters.country)} ${getCountryName(filters.country)}`,
                                    })}
                                </p>
                                <button
                                    type="button"
                                    onClick={clearCountryFilter}
                                    className="text-[11px] font-semibold text-admin-primary hover:underline"
                                >
                                    {t("pages.users.countryFilterClear")}
                                </button>
                            </div>
                        ) : null}
                        {filters.signupIpCountry ? (
                            <div className="flex items-center justify-between gap-3 border-b border-admin-warning/20 bg-admin-warning/5 px-4 py-2">
                                <p className="text-[11px] text-admin-warning">
                                    {t("pages.users.ipCountryFilterBanner", {
                                        country: `${countryToFlag(filters.signupIpCountry)} ${getCountryName(filters.signupIpCountry)}`,
                                    })}
                                </p>
                                <button
                                    type="button"
                                    onClick={clearIpCountryFilter}
                                    className="text-[11px] font-semibold text-admin-primary hover:underline"
                                >
                                    {t("pages.users.ipCountryFilterClear")}
                                </button>
                            </div>
                        ) : null}

                        <Suspense fallback={<TableLoadingSkeleton />}>
                            <Await resolve={usersData} key={location.search}>
                                {(resolvedUsers) => {
                                    const rows = Array.isArray(resolvedUsers?.data) ? resolvedUsers.data : [];
                                    const total = resolvedUsers?.total ?? rows.length;
                                    const pages = resolvedUsers?.pages ?? 1;
                                    const page = resolvedUsers?.page ?? filters.page;
                                    const colSpan = staffRole === "admin" ? 12 : 11;
                                    const pageVerified = rows.filter((u) => u.email_activation).length;
                                    const pageSubs = rows.filter((u) => u.isSubscribed).length;
                                    return (
                                    <>
                                    <SyncVisibleRows rows={rows} setVisibleRows={setVisibleRows} />
                                    {userDirectoryHasActiveFilters(filters) ? (
                                        <div className="flex flex-wrap gap-3 border-b border-admin-border/50 bg-admin-elevated/30 px-4 py-2 text-[11px] text-admin-text-dim">
                                            <span>{t("pages.users.filteredSnapshot", { total: total.toLocaleString() })}</span>
                                            <span>{t("pages.users.pageVerified", { n: pageVerified, of: rows.length })}</span>
                                            <span>{t("pages.users.pageSubs", { n: pageSubs, of: rows.length })}</span>
                                        </div>
                                    ) : null}
                                    <AdminTable className="max-h-175 overflow-y-auto rounded-none border-x-0 border-b-0">
                                            <AdminTableHead>
                                                <tr>
                                                    {staffRole === "admin" ? (
                                                        <AdminTh className="w-10">
                                                            <input
                                                                type="checkbox"
                                                                aria-label={t("pages.users.bulk.selectAll")}
                                                                checked={allVisibleSelected}
                                                                onChange={toggleAllVisible}
                                                            />
                                                        </AdminTh>
                                                    ) : null}
                                                    <AdminTh>{t("pages.users.tableUsers")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tablePsychotype")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableStatus")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableVerified")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableSub")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableCreated")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableCountry")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableIpCountry")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableIp")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableStreak")}</AdminTh>
                                                    <AdminTh className="text-right">{t("pages.users.tableOps")}</AdminTh>
                                                </tr>
                                            </AdminTableHead>
                                            <AdminTableBody>
                                                {rows.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={colSpan} className="px-4 py-12 text-center text-sm text-admin-text-dim">
                                                            {t("common.noResults")}
                                                        </td>
                                                    </tr>
                                                ) : rows.map((user) => (
                                                    <AdminTr
                                                        key={user._id}
                                                        onClick={() => setSelectedUser(user)}
                                                        className="group cursor-pointer"
                                                    >
                                                        {staffRole === "admin" ? (
                                                            <AdminTd onClick={(e) => e.stopPropagation()}>
                                                                <input
                                                                    type="checkbox"
                                                                    aria-label={t("pages.users.bulk.selectRow")}
                                                                    checked={selectedIds.has(user._id)}
                                                                    onChange={() => toggleOne(user._id)}
                                                                />
                                                            </AdminTd>
                                                        ) : null}
                                                        <AdminTd>
                                                            <div className="flex items-center gap-3">
                                                                <span className="flex h-7 min-w-7 items-center justify-center rounded-md border border-admin-primary/25 bg-admin-primary/10 text-[13px] font-semibold text-admin-primary">
                                                                    {user.currentLevel}
                                                                </span>
                                                                <div className="flex flex-col">
                                                                    <span className="text-sm font-semibold text-admin-text">{user.nickname}</span>
                                                                    <span className="text-[12px] text-admin-text-dim font-mono">{user.email}</span>
                                                                </div>
                                                            </div>
                                                        </AdminTd>
                                                        <AdminTd><PsychotypeBadge type={user.psychotype} /></AdminTd>
                                                        <AdminTd><StatusBadge status={user.status} /></AdminTd>
                                                        <AdminTd>
                                                            <AdminBadge tone={user.email_activation ? "success" : "warning"}>
                                                                {user.email_activation
                                                                    ? t("pages.users.verifiedYes")
                                                                    : t("pages.users.verifiedNo")}
                                                            </AdminBadge>
                                                        </AdminTd>
                                                        <AdminTd>
                                                            <span className="text-[11px] text-admin-text-dim">
                                                                {membershipCell(user, t)}
                                                                {user.subscriptionExpiresAt
                                                                    ? ` · ${new Date(user.subscriptionExpiresAt).toLocaleDateString()}`
                                                                    : user.app_trial_ends_at
                                                                      ? ` · ${new Date(user.app_trial_ends_at).toLocaleDateString()}`
                                                                      : ""}
                                                            </span>
                                                        </AdminTd>
                                                        <AdminTd>
                                                            <span
                                                                className="font-mono text-[11px] text-admin-text-dim"
                                                                title={user.created_at ? new Date(user.created_at).toLocaleString() : undefined}
                                                            >
                                                                {formatCreatedAt(user.created_at)}
                                                            </span>
                                                        </AdminTd>
                                                        <AdminTd>
                                                            {(() => {
                                                                const code = user.profile?.country?.trim().toUpperCase();
                                                                if (!code || code.length !== 2) {
                                                                    return (
                                                                        <span className="text-[11px] text-admin-text-dim">
                                                                            {t("pages.users.countryUnknown")}
                                                                        </span>
                                                                    );
                                                                }
                                                                return (
                                                                    <button
                                                                        type="button"
                                                                        className="text-[11px] text-admin-primary hover:underline"
                                                                        title={getCountryName(code)}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            filterByCountry(code);
                                                                        }}
                                                                    >
                                                                        {countryToFlag(code)} {code}
                                                                    </button>
                                                                );
                                                            })()}
                                                        </AdminTd>
                                                        <AdminTd>
                                                            {(() => {
                                                                const code = user.signup_ip_country?.trim().toUpperCase();
                                                                if (!code || code.length !== 2) {
                                                                    return (
                                                                        <span className="text-[11px] text-admin-text-dim">
                                                                            {t("pages.users.countryUnknown")}
                                                                        </span>
                                                                    );
                                                                }
                                                                return (
                                                                    <button
                                                                        type="button"
                                                                        className="text-[11px] text-admin-warning hover:underline"
                                                                        title={getCountryName(code)}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            filterByIpCountry(code);
                                                                        }}
                                                                    >
                                                                        {countryToFlag(code)} {code}
                                                                    </button>
                                                                );
                                                            })()}
                                                        </AdminTd>
                                                        <AdminTd>
                                                            {(() => {
                                                                const ip = displaySignupIp(user.signup_ip);
                                                                if (!ip) {
                                                                    return (
                                                                        <span className="text-[11px] text-admin-text-dim">
                                                                            {t("pages.users.ipUnknown")}
                                                                        </span>
                                                                    );
                                                                }
                                                                return (
                                                                    <button
                                                                        type="button"
                                                                        className="font-mono text-[10px] text-admin-primary hover:underline"
                                                                        title={ip}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            filterByIp(ip);
                                                                        }}
                                                                    >
                                                                        {ip.length > 18 ? `${ip.slice(0, 16)}…` : ip}
                                                                    </button>
                                                                );
                                                            })()}
                                                        </AdminTd>
                                                        <AdminTd className="font-mono text-xs text-admin-warning">{user.currentStreakDays}d</AdminTd>
                                                        <AdminTd className="text-right">
                                                            <button className="text-[11px] font-semibold text-admin-primary opacity-0 transition-opacity group-hover:opacity-100">{t("pages.users.inspect")} &gt;</button>
                                                        </AdminTd>
                                                    </AdminTr>
                                                ))}
                                            </AdminTableBody>
                                    </AdminTable>
                                    <div className="flex items-center justify-between gap-3 border-t border-admin-border/60 px-4 py-3 text-[11px] text-admin-text-dim">
                                        <span className="font-mono">{t("pages.users.total", { count: total })}</span>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                disabled={page <= 1}
                                                onClick={() => goToPage(page - 1)}
                                                className="rounded-lg border border-admin-border px-3 py-1.5 font-semibold text-admin-text transition-colors hover:border-admin-primary disabled:opacity-40"
                                            >
                                                {t("common.previous")}
                                            </button>
                                            <span className="font-mono">{t("common.page", { current: page, total: Math.max(1, pages) })}</span>
                                            <button
                                                type="button"
                                                disabled={page >= pages}
                                                onClick={() => goToPage(page + 1)}
                                                className="rounded-lg border border-admin-border px-3 py-1.5 font-semibold text-admin-text transition-colors hover:border-admin-primary disabled:opacity-40"
                                            >
                                                {t("common.next")}
                                            </button>
                                        </div>
                                    </div>
                                    </>
                                    );
                                }}
                            </Await>
                        </Suspense>
                    </AdminCard>
                </div>

                <div className="xl:col-span-4 space-y-6">
                    <SignupIpClustersCard />
                    <Suspense fallback={<SidebarLoadingSkeleton />}>
                        <Await resolve={userStatsData}>
                            {(resolvedData) => (
                                <>
                                    <NeuralDistributionCard
                                        primary={resolvedData?.stats?.psychotypeDistribution ?? []}
                                        subPsychotypeDistribution={resolvedData?.stats?.subPsychotypeDistribution ?? []}
                                        totalUsers={resolvedData?.stats?.totals?.totalUsers ?? 0}
                                        totalSubPsichotypeUsers={resolvedData?.stats?.totals?.totalSubPsichotypeUsers ?? 0}
                                    />
                                    <TopOperatorsCard users={resolvedData?.topUsers ?? []} />
                                </>
                            )}
                        </Await>
                    </Suspense>
                </div>
            </div>

            {selectedUser && (
                <UserDetailDrawer
                    user={selectedUser}
                    onClose={() => setSelectedUser(null)}
                    onFilterByIp={filterByIp}
                    onFilterByCountry={filterByCountry}
                    onFilterByIpCountry={filterByIpCountry}
                />
            )}
        </AdminPageShell>
    );
}

function SyncVisibleRows({
    rows,
    setVisibleRows,
}: {
    rows: UsersDataType["data"];
    setVisibleRows: Dispatch<SetStateAction<UsersDataType["data"]>>;
}) {
    useEffect(() => {
        setVisibleRows(rows);
    }, [rows, setVisibleRows]);
    return null;
}

const StatusBadge = ({ status }: { status: string }) => {
    const { t } = useAdminT();
    const tones: Record<string, "success" | "error" | "default"> = {
        active: "success",
        blocked: "error",
        inactive: "default",
    };
    const labelKey = `common.status.${status}` as "common.status.active" | "common.status.blocked" | "common.status.inactive";
    const label = ["active", "blocked", "inactive"].includes(status)
        ? t(labelKey)
        : status;
    return (
        <AdminBadge tone={tones[status] || tones.inactive}>
            {label.toUpperCase()}
        </AdminBadge>
    );
};

const StatsLoadingSkeleton = () => (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[...Array(6)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-admin-border/30 bg-admin-panel/20" />
        ))}
    </div>
);

const TableLoadingSkeleton = () => (
    <div className="p-4 space-y-4">
        {[...Array(10)].map((_, i) => (
            <div key={i} className="h-12 animate-pulse bg-admin-panel/10 rounded-lg border border-admin-border/10" />
        ))}
    </div>
);

const SidebarLoadingSkeleton = () => (
    <div className="space-y-6">
        <div className="h-64 animate-pulse bg-admin-panel/20 rounded-2xl border border-admin-border/50" />
        <div className="h-96 animate-pulse bg-admin-panel/20 rounded-2xl border border-admin-border/50" />
    </div>
);
