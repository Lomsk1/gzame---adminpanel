import { useState, Suspense, useEffect, type ReactNode } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { useLoaderData, Await, Form, useSubmit, useNavigation, useLocation, useNavigate } from "react-router";
import { UserDetailDrawer } from "../../components/drawers/user-detail-drawer";
import { MetricCard, PsychotypeBadge } from "../../components/ui/psychotypeBadge";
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
import { userDirectoryParams, type UserDirectoryFilters } from "../../features/stats/user.loaders";

const PSYCHOTYPES = ["STALKER", "WARRIOR", "SHAMAN", "ARCHITECT", "SPARK", "ANOMALY", "PENDING"];

function FilterSelect({ name, value, label, children }: { name: string; value: string; label: string; children: ReactNode }) {
    return (
        <select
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
    const staffRole = useStaffRole();
    const location = useLocation();
    const navigate = useNavigate();
    const [selectedUser, setSelectedUser] = useState<UsersDataType['data'][0] | null>(null);

    const submit = useSubmit();
    const navigation = useNavigation();

    // Open user profile from chat (e.g. "Open user's profile" on avatar)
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

    // 1. Create a debounced submit function
    // This function will only execute after 500ms of silence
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

    return (
        <AdminPageShell className="space-y-6">
            <AdminPageHeader title={t("pages.users.directory")} />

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
                        return (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <MetricCard label={t("pages.users.population")} value={totals.totalUsers ?? 0} subValue={`+${growth.newThisWeek ?? 0}`} variant="primary" />
                                <MetricCard label={t("pages.users.active")} value={totals.activeUsers ?? 0} variant="primary" />
                                <MetricCard label={t("pages.users.blocked")} value={totals.blockedUsers ?? 0} variant="error" />
                                <MetricCard label={t("pages.users.avgIntel")} value={`L${totals.avgLevel ?? 0}`} variant="accent" />
                                <MetricCard label={t("pages.users.onboarding")} value={`${stats?.onboardingCompletionRate ?? 0}%`} variant="warning" />
                                <MetricCard label={t("pages.users.streak")} value={`${totals.avgStreak ?? 0}d`} variant="primary" />
                                <MetricCard label={t("pages.users.subscribers")} value={totals.subscribers ?? 0} variant="accent" />
                                <MetricCard label={t("pages.users.subRate")} value={`${stats?.subscriptionRate ?? 0}%`} variant="primary" />
                            </div>
                        );
                    }}
                </Await>
            </Suspense>

            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
                <div className="xl:col-span-8 space-y-4">
                    <AdminCard padding="none" className="overflow-hidden">
                        <AdminToolbar
                            className="rounded-none border-x-0 border-t-0"
                            left={<h2 className="text-sm font-semibold text-admin-text">{t("pages.users.directory")}</h2>}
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

                        <Form
                            method="get"
                            onChange={(e) => debouncedSubmit(e.currentTarget)}
                            className="flex flex-wrap items-center gap-2 border-b border-admin-border/60 px-4 py-3"
                        >
                            {initialSignupIp ? (
                                <input type="hidden" name="signup_ip" value={initialSignupIp} />
                            ) : null}
                            <div className="relative">
                                <input
                                    type="search"
                                    name="email"
                                    defaultValue={initialEmail}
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
                                <option value="admin">{t("users.sub.provider.admin")}</option>
                                <option value="stripe">{t("users.sub.provider.stripe")}</option>
                                <option value="apple">{t("users.sub.provider.apple")}</option>
                                <option value="revenuecat">{t("users.sub.provider.revenuecat")}</option>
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

                        <Suspense fallback={<TableLoadingSkeleton />}>
                            <Await resolve={usersData} key={location.search}>
                                {(resolvedUsers) => {
                                    const rows = Array.isArray(resolvedUsers?.data) ? resolvedUsers.data : [];
                                    const total = resolvedUsers?.total ?? rows.length;
                                    const pages = resolvedUsers?.pages ?? 1;
                                    const page = resolvedUsers?.page ?? filters.page;
                                    return (
                                    <>
                                    <AdminTable className="max-h-175 rounded-none border-x-0 border-b-0">
                                            <AdminTableHead>
                                                <tr>
                                                    <AdminTh>{t("pages.users.tableUsers")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tablePsychotype")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableStatus")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableCreated")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableIp")}</AdminTh>
                                                    <AdminTh>{t("pages.users.tableStreak")}</AdminTh>
                                                    <AdminTh className="text-right">{t("pages.users.tableOps")}</AdminTh>
                                                </tr>
                                            </AdminTableHead>
                                            <AdminTableBody>
                                                {rows.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={7} className="px-4 py-12 text-center text-sm text-admin-text-dim">
                                                            {t("common.noResults")}
                                                        </td>
                                                    </tr>
                                                ) : rows.map((user) => (
                                                    <AdminTr
                                                        key={user._id}
                                                        onClick={() => setSelectedUser(user)}
                                                        className="group cursor-pointer"
                                                    >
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
                                                            <span
                                                                className="font-mono text-[11px] text-admin-text-dim"
                                                                title={user.created_at ? new Date(user.created_at).toLocaleString() : undefined}
                                                            >
                                                                {formatCreatedAt(user.created_at)}
                                                            </span>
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
                />
            )}
        </AdminPageShell>
    );
}

/** * SUB-COMPONENTS 
 */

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
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(8)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse bg-admin-panel/20 rounded-xl border border-admin-border/30" />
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
