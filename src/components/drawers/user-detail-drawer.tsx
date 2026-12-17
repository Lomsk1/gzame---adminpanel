import useSWR from "swr";
import axiosAuth from "../../helper/axios";
import type { AnswersTypes } from "../../types/answer/answer";
import { PSYCHOTYPE_CONFIG, type Psychotype, type UsersDataType } from "../../types/user/user";
import { ButtonComponent } from "../form/button";
import { AdminConfirmWrapper } from "../wrapper/wrapper";
import { useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Link, useNavigate, useRevalidator } from "react-router";
import { UserModerationPanel } from "../users/user-moderation-panel";
import { UserAiQuotaPanel } from "../users/user-ai-quota-panel";
import { UserSubscriptionPanel } from "../users/user-subscription-panel";
import type { UserActivityLogsType } from "../../types/logss/log";
import useUserStore from "../../store/user/user";
import ButtonCloseDrawer from "../ui/button-close-drawer";
import { useAdminT } from "../../store/locale/locale";
import { displaySignupIp } from "../../helper/signup-ip";
import { countryToFlag, getCountryName } from "../../lib/countries";

function formatUsd(v: number): string {
    if (v === 0) return "$0";
    if (v < 0.01) return `$${v.toFixed(4)}`;
    if (v < 100) return `$${v.toFixed(2)}`;
    return `$${Math.round(v).toLocaleString()}`;
}


interface UserDetailDrawerProps {
    user: UsersDataType['data'][0]
    onClose: () => void;
    /** Render dossier body only (no overlay shell) for embedding in specialist drawer */
    embedded?: boolean;
    /** Filter the users directory by this signup IP */
    onFilterByIp?: (ip: string) => void;
    /** Filter the users directory by registration country */
    onFilterByCountry?: (country: string) => void;
    /** Filter the users directory by IP-inferred signup country */
    onFilterByIpCountry?: (country: string) => void;
}

type SignupIpPeer = {
    _id: string;
    nickname: string;
    email: string;
    status: string;
    psychotype: string;
    email_activation: boolean;
    created_at: string;
};

type SignupIpPeersResponse = {
    status: string;
    result: number;
    data: SignupIpPeer[];
};

const fetcher = (url: string) => axiosAuth.get(url).then(res => res.data);

const PRIORITY_KEYS = {
    LOW: "common.priority.low",
    MEDIUM: "common.priority.medium",
    HIGH: "common.priority.high",
    CRITICAL: "common.priority.critical",
} as const;

function UserAiSpendSnippet({ userId }: { userId: string }) {
    const { t } = useAdminT();
    const { data: d7, error: e7 } = useSWR<{ status: string; data: { totals: { costUsd: number; calls: number } } }>(
        userId ? `/api/v1/stats/ai-usage/users/${userId}?days=7` : null,
        fetcher,
        { revalidateOnFocus: false },
    );
    const { data: d30 } = useSWR<{ status: string; data: { totals: { costUsd: number; calls: number } } }>(
        userId ? `/api/v1/stats/ai-usage/users/${userId}?days=30` : null,
        fetcher,
        { revalidateOnFocus: false },
    );
    const c7 = d7?.data?.totals?.costUsd;
    const c30 = d30?.data?.totals?.costUsd;

    return (
        <section className="space-y-2 rounded-xl border border-admin-border/50 bg-admin-bg/20 p-3">
            <label className="block text-[9px] font-black uppercase tracking-widest text-admin-primary">
                {t("users.dossier.aiSpend")}
            </label>
            {e7 ? (
                <p className="text-[10px] text-admin-error">{t("users.dossier.aiSpendLoadError")}</p>
            ) : (
                <p className="font-mono text-sm text-admin-text">
                    {c7 == null ? "…" : formatUsd(c7)}
                    <span className="text-admin-text-dim"> / </span>
                    {c30 == null ? "…" : formatUsd(c30)}
                </p>
            )}
            <Link
                to={`/ai/expenses?userId=${userId}`}
                className="inline-block text-[10px] font-semibold text-admin-primary hover:underline"
            >
                {t("users.dossier.aiSpendLink")}
            </Link>
        </section>
    );
}

function UserPushReachabilitySnippet({ userId }: { userId: string }) {
    const { t } = useAdminT();
    const { data, error } = useSWR<{
        status: string;
        data: { push_reachability?: { expo?: number; fcm?: number } };
    }>(userId ? `/api/v1/auth/users/${userId}` : null, fetcher, {
        revalidateOnFocus: false,
    });
    const expo = data?.data?.push_reachability?.expo;
    const fcm = data?.data?.push_reachability?.fcm;
    const total = (expo ?? 0) + (fcm ?? 0);

    return (
        <section className="space-y-2 rounded-xl border border-admin-border/50 bg-admin-bg/20 p-3">
            <label className="block text-[9px] font-black uppercase tracking-widest text-admin-primary">
                {t("users.dossier.pushReachability")}
            </label>
            {error ? (
                <p className="text-[10px] text-admin-error">{t("users.toast.uplinkFailure")}</p>
            ) : expo == null ? (
                <p className="font-mono text-sm text-admin-text-dim">…</p>
            ) : total === 0 ? (
                <p className="text-[10px] text-admin-warning">{t("users.dossier.pushReachNone")}</p>
            ) : (
                <p className="font-mono text-sm text-admin-text">
                    {t("users.dossier.pushReachExpo", { count: expo })}
                    <span className="text-admin-text-dim"> · </span>
                    {t("users.dossier.pushReachFcm", { count: fcm ?? 0 })}
                </p>
            )}
        </section>
    );
}

export const UserDetailDrawer = ({ user, onClose, embedded = false, onFilterByIp, onFilterByCountry, onFilterByIpCountry }: UserDetailDrawerProps) => {
    const { t } = useAdminT();
    const revalidator = useRevalidator();
    const navigate = useNavigate();

    /* Store */
    const adminStore = useUserStore((state) => state.user);
    const viewerIsAdmin = adminStore?.role === "admin";
    const viewerIsStaff =
        adminStore?.role === "admin" || adminStore?.role === "moderator";

    /* States */
    const [isProcessing, setIsProcessing] = useState<boolean>(false);
    const [showDirectiveModal, setShowDirectiveModal] = useState<boolean>(false);
    const [directiveMessage, setDirectiveMessage] = useState("");
    const [actionUrlMessage, setActionUrlMessage] = useState("");
    const [priority, setPriority] = useState<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL">("MEDIUM");

    // Neural Analysis Fetch (Lazy)
    const { data: response, isLoading } = useSWR<AnswersTypes>(
        user._id ? `/api/v1/answer?user_id=${user._id}` : null,
        user._id ? fetcher : null,
        {
            revalidateOnFocus: false,
            errorRetryCount: 3,
            dedupingInterval: 300000,
            revalidateOnReconnect: true,
            onError: () => {
                toast.error(t("users.toast.neuralFailure"));
            }
        }
    );

    /* User Activity */
    const { data: userActivity, isLoading: userActivityIsLoading } = useSWR<UserActivityLogsType>(
        user._id ? `/api/v1/log/user-activity/${user._id}` : null,
        user._id ? fetcher : null,
        {
            revalidateOnFocus: false,
            errorRetryCount: 3,
            dedupingInterval: 300000,
            revalidateOnReconnect: true,
            onError: () => {

            }
        }
    );

    const signupIp =
        displaySignupIp(user.signup_ip, user.signup_ip_cluster) || "";
    const { data: ipPeersResponse, isLoading: ipPeersLoading } = useSWR<SignupIpPeersResponse>(
        signupIp
            ? `/api/v1/auth/users/by-signup-ip?ip=${encodeURIComponent(signupIp)}`
            : null,
        signupIp ? fetcher : null,
        {
            revalidateOnFocus: false,
            dedupingInterval: 60_000,
        }
    );
    const ipPeers = (ipPeersResponse?.data ?? []).filter((peer) => peer._id !== user._id);

    const { data: countryChangeHistory } = useSWR<{
        data?: {
            history?: Array<{
                _id: string;
                from_country?: string;
                to_country: string;
                reason: string;
                status: string;
                admin_note?: string;
                created_at: string;
            }>;
            profile?: {
                country_confirmed_at?: string;
                country_changed_at?: string;
            } | null;
        };
    }>(
        user._id ? `/api/v1/auth/users/${user._id}/country-changes` : null,
        fetcher,
        { revalidateOnFocus: false, dedupingInterval: 60_000 },
    );

    const latestSession = response?.data?.[0];
    const percentageScores: Partial<Record<Exclude<Psychotype, "PENDING">, number>> =
      latestSession?.percentageScores ?? {};

    const scoreMatrix = Object.entries(PSYCHOTYPE_CONFIG)
        .filter(([key]) => key !== 'PENDING')
        .map(([key, config]) => ({
            label: key as Exclude<Psychotype, 'PENDING'>,
            val: percentageScores[key as Exclude<Psychotype, 'PENDING'>] ?? 0,
            color: config.bg
        }));

    const handleDeleteUser = async () => {
        setIsProcessing(true);
        const toastId = toast.loading(t("users.toast.purging"));
        try {
            await axiosAuth.delete(`/api/v1/auth/users/${user._id}`);
            revalidator.revalidate();
            toast.success(t("users.toast.userDeleted"), {
                id: toastId,
                description: t("users.toast.userDeletedDesc"),
            });
            onClose();
        } catch (err: unknown) {
            const msg =
                err &&
                typeof err === "object" &&
                "response" in err &&
                err.response &&
                typeof err.response === "object" &&
                "data" in err.response &&
                err.response.data &&
                typeof err.response.data === "object" &&
                "message" in err.response.data
                    ? String((err.response.data as { message?: string }).message)
                    : undefined;
            toast.error(t("users.toast.deleteFailed"), {
                id: toastId,
                description: msg || t("users.toast.uplinkFailure"),
            });
        } finally {
            setIsProcessing(false);
        }
    };

    /* Notification Handler */
    const handleSendNotification = async () => {
        if (!directiveMessage.trim()) return toast.error(t("users.toast.directiveRequired"));

        setIsProcessing(true);
        const toastId = toast.loading(t("users.toast.transmitting"));

        try {
            const actionUrl = actionUrlMessage.trim() || "/notifications";
            const res = await axiosAuth.post('/api/v1/notification', {
                user_id: user._id,
                sender_id: adminStore?._id,
                content: directiveMessage.trim(),
                type: 'SYSTEM_DIRECTIVE',
                priority: priority,
                actionUrl,
            });
            const payload = res.data as {
                push?: { sent?: number; failed?: number; reason?: string };
                pushStatus?: string;
                pushWarning?: string;
            };
            const sent = Number(payload.push?.sent ?? 0);
            const failed = Number(payload.push?.failed ?? 0);
            const pushWarning = payload.pushWarning;
            const pushStatus = payload.pushStatus;

            if (sent > 0) {
                toast.success(t("users.toast.signalReceived"), {
                    id: toastId,
                    description: t("users.toast.pushDelivered", { count: sent }),
                });
            } else if (pushStatus === "PUSH_ERROR" || failed > 0) {
                toast.warning(t("users.toast.signalSavedNoPush"), {
                    id: toastId,
                    description:
                        pushWarning ||
                        t("users.toast.pushFailed", { count: failed || 1 }),
                });
            } else {
                toast.warning(t("users.toast.signalSavedNoPush"), {
                    id: toastId,
                    description:
                        pushWarning
                            ? t("users.toast.pushWarning", { warning: pushWarning })
                            : t("users.toast.pushNoTokens"),
                });
            }
            setShowDirectiveModal(false);
            setDirectiveMessage("");
            setActionUrlMessage("")
        } catch (err: unknown) {
            const msg =
                err &&
                typeof err === "object" &&
                "response" in err &&
                err.response &&
                typeof err.response === "object" &&
                "data" in err.response &&
                err.response.data &&
                typeof err.response.data === "object" &&
                "message" in err.response.data
                    ? String((err.response.data as { message?: string }).message)
                    : t("users.toast.uplinkFailure");
            toast.error(t("users.toast.signalLost"), { id: toastId, description: msg });
        } finally {
            setIsProcessing(false);
        }
    };

    const dossierBody = (
        <>
            {!embedded ? (
                <div className="p-6 border-b border-admin-border flex justify-between items-center bg-admin-bg/20">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <h2 className="text-xl font-black uppercase tracking-tighter italic text-admin-primary">{t("users.dossier.title")}</h2>
                            <span className={`text-[8px] px-1.5 py-0.5 rounded border font-black tracking-widest ${user?.role === 'admin' ? 'bg-admin-accent/20 border-admin-accent text-admin-accent' : 'bg-admin-text-dim/10 border-admin-border text-admin-text-dim'}`}>
                                {(user?.role ?? "user").toUpperCase()}
                            </span>
                        </div>
                        <p className="text-[10px] font-mono text-admin-text-dim">
                            {user._id} / IP:{" "}
                            {signupIp ? (
                                onFilterByIp ? (
                                    <button
                                        type="button"
                                        className="text-admin-primary hover:underline"
                                        onClick={() => onFilterByIp(signupIp)}
                                    >
                                        {signupIp}
                                    </button>
                                ) : (
                                    signupIp
                                )
                            ) : (
                                t("users.dossier.ipUnknown")
                            )}
                        </p>
                    </div>
                    <ButtonCloseDrawer onClose={onClose} />
                </div>
            ) : null}

            <div className={`${embedded ? "space-y-8" : "flex-1 overflow-y-auto"} p-6 space-y-8 custom-scrollbar`}>
                        {/* --- 1. NEURAL DATA (SWR) --- */}
                        <section className="space-y-4">
                            <label className="text-[9px] font-black text-admin-primary uppercase tracking-[0.2em] block">{t("users.dossier.neuralAnalysis")}</label>
                            {isLoading ? (
                                <div className="h-24 animate-pulse bg-admin-bg rounded-xl border border-admin-border" />
                            ) : latestSession ? (
                                <div className="space-y-3">
                                    <div className="p-4 rounded-xl bg-admin-primary/5 border border-admin-primary/20">
                                        <p className="text-[8px] font-black text-admin-primary uppercase mb-2">{t("users.dossier.geminiLog")}:</p>
                                        <p className="text-[11px] text-admin-text italic leading-relaxed">"{latestSession?.gemini_decisionReason ?? "—"}"</p>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div className="p-2 bg-admin-card border border-admin-border rounded flex flex-col items-center">
                                            <span className="text-[7px] text-admin-text-dim uppercase font-bold">{t("users.dossier.class")}</span>
                                            <span className="text-xs font-black text-admin-accent">{latestSession?.finalPsychotype ?? "—"}</span>
                                        </div>
                                        <div className="p-2 bg-admin-card border border-admin-border rounded flex flex-col items-center">
                                            <span className="text-[7px] text-admin-text-dim uppercase font-bold">{t("users.dossier.combined")}</span>
                                            <span className="text-xs font-black text-admin-text">{latestSession?.isCombinedClass ? t("common.yes") : t("common.no")}</span>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="text-[10px] text-admin-text-dim italic border border-dashed border-admin-border p-4 rounded-xl text-center">{t("users.dossier.noSession")}</div>
                            )}
                        </section>

                        {/* --- 2. PROGRESSION & ENERGY --- */}
                        <section className="space-y-4">
                            <label className="text-[9px] font-black text-admin-accent uppercase tracking-[0.2em] block">{t("users.dossier.vitalStats")}</label>
                            <div className="grid grid-cols-3 gap-2">
                                <div className="p-2 bg-admin-bg border border-admin-border rounded">
                                    <p className="text-[7px] font-bold text-admin-text-dim uppercase">{t("users.dossier.energy")}</p>
                                    <p className="text-sm font-black text-admin-warning">{user.energyPoints} <span className="text-[8px]">PTS</span></p>
                                </div>
                                <div className="p-2 bg-admin-bg border border-admin-border rounded">
                                    <p className="text-[7px] font-bold text-admin-text-dim uppercase">{t("users.dossier.level")}</p>
                                    <p className="text-sm font-black text-admin-primary">LVL {user.currentLevel}</p>
                                </div>
                                <div className="p-2 bg-admin-bg border border-admin-border rounded">
                                    <p className="text-[7px] font-bold text-admin-text-dim uppercase">{t("users.dossier.exp")}</p>
                                    <p className="text-sm font-black text-admin-text">{user.currentEXP}</p>
                                </div>
                            </div>
                        </section>

                        {/* --- 3. PSYCHOTYPE MATRIX --- */}
                        <section className="space-y-4">
                            <label className="text-[9px] font-black text-admin-accent uppercase tracking-[0.2em] block">{t("users.dossier.calibrationMatrix")}</label>
                            <div className="space-y-3 bg-admin-bg/40 p-4 rounded-xl border border-admin-border/50">
                                {scoreMatrix.map((m) => (
                                    <div key={m.label} className="space-y-1">
                                        <div className="flex justify-between text-[9px] font-black uppercase">
                                            <span className="text-admin-text-dim">{m.label}</span>
                                            <span className="text-admin-text">{m.val}%</span>
                                        </div>
                                        <div className="h-1 w-full bg-admin-border rounded-full overflow-hidden">
                                            <div className={`h-full ${m.color} transition-all duration-1000`} style={{ width: `${m.val}%` }} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>

                        {/* --- 4. TRAUMA & BIO & WORKING_SPACE --- */}
                        <section className="space-y-4">
                            <div className="p-4 rounded-xl bg-admin-error/5 border border-admin-error/20">
                                <label className="text-[8px] font-black text-admin-error uppercase mb-1 block">{t("users.dossier.coreTrauma")}</label>
                                <p className="text-xs font-bold text-admin-text leading-tight">{user.greatestPain || t("users.dossier.unstated")}</p>
                                {(user.pain_themes?.length ?? 0) > 0 ? (
                                    <div className="mt-3 space-y-1.5">
                                        <label className="text-[8px] font-black text-admin-error/80 uppercase block">
                                            {t("users.dossier.painThemes")}
                                        </label>
                                        <div className="flex flex-wrap gap-1.5">
                                            {user.pain_themes!.map((theme) => (
                                                <span
                                                    key={theme}
                                                    className="rounded-md bg-admin-error/10 border border-admin-error/20 px-2 py-0.5 text-[10px] font-mono text-admin-text"
                                                >
                                                    {theme}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                ) : null}
                            </div>
                            {user.onboardingLetter ? (
                                <div className="p-4 rounded-xl bg-admin-bg border border-admin-border space-y-3">
                                    <label className="text-[8px] font-black text-admin-primary uppercase mb-1 block">
                                        {t("users.dossier.onboardingLetter")}
                                    </label>
                                    {[
                                        ["whyNow", t("users.dossier.letterWhyNow")],
                                        ["becomeInOneYear", t("users.dossier.letterBecome")],
                                        ["lifeIfAchieved", t("users.dossier.letterLife")],
                                    ].map(([key, label]) => {
                                        const text =
                                            user.onboardingLetter?.[
                                                key as "whyNow" | "becomeInOneYear" | "lifeIfAchieved"
                                            ];
                                        if (!text) return null;
                                        return (
                                            <div key={key}>
                                                <p className="text-[9px] font-bold uppercase text-admin-text-dim">
                                                    {label}
                                                </p>
                                                <p className="text-xs text-admin-text leading-relaxed whitespace-pre-wrap">
                                                    {text}
                                                </p>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : null}
                            <div className="p-4 rounded-xl bg-admin-bg border border-admin-border">
                                <label className="text-[8px] font-black text-admin-primary uppercase mb-1 block">{t("users.dossier.bioPacket")}</label>
                                <p className="text-xs text-admin-text-dim italic leading-relaxed">"{user.bio || t("users.dossier.noDirective")}"</p>
                            </div>
                            <div className="p-4 rounded-xl bg-admin-bg border border-admin-border">
                                <label className="text-[8px] font-black text-admin-primary uppercase mb-1 block">{t("users.dossier.workingSpace")}</label>
                                <p className="text-xs text-admin-text-dim italic leading-relaxed">"{user.profile?.workingSpace || t("users.dossier.noDirective")}"</p>
                            </div>
                        </section>

                        {/* --- 5. TECHNICAL/SECURITY --- */}
                        <section className="p-4 rounded-xl bg-admin-bg/40 border border-admin-border/50 space-y-2">
                            <div className="flex justify-between text-[10px] font-mono">
                                <span className="text-admin-text-dim">{t("users.dossier.created")}:</span>
                                <span className="text-admin-text">{new Date(user.created_at).toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between text-[10px] font-mono">
                                <span className="text-admin-text-dim">{t("users.dossier.activated")}:</span>
                                <span className={`font-bold ${user.email_activation ? 'text-admin-success' : 'text-admin-error'}`}>
                                    {user.email_activation ? t("common.yes") : t("common.no")}
                                </span>
                            </div>
                            <div className="flex justify-between text-[10px] font-mono">
                                <span className="text-admin-text-dim">{t("users.dossier.subStatus")}:</span>
                                <span className={`font-bold ${user.isSubscribed ? 'text-admin-accent' : 'text-admin-text-dim'}`}>
                                    {user.isSubscribed
                                        ? t("users.dossier.activeSubscriber")
                                        : user.app_trial_ends_at && new Date(user.app_trial_ends_at).getTime() > Date.now()
                                          ? t("users.dossier.trial")
                                          : t("users.dossier.freeTier")}
                                    {user.app_trial_ends_at
                                        ? ` · ${t("users.dossier.trialUntil", { date: new Date(user.app_trial_ends_at).toLocaleDateString() })}`
                                        : ""}
                                    {user.subscriptionExpiresAt
                                        ? ` · ${t("users.dossier.planExpiry", { date: new Date(user.subscriptionExpiresAt).toLocaleDateString() })}`
                                        : ""}
                                </span>
                            </div>
                            <div className="flex justify-between text-[10px] font-mono">
                                <span className="text-admin-text-dim">{t("users.dossier.birthDate")}:</span>
                                <span className="text-admin-text">
                                    {user.dateOfBirth
                                        ? new Date(user.dateOfBirth).toLocaleDateString()
                                        : "—"}
                                </span>
                            </div>
                        </section>

                        {/* --- 5b. SIGNUP IP NETWORK --- */}
                        <section className="space-y-3">
                            <label className="text-[9px] font-black text-admin-warning uppercase tracking-[0.2em] block">
                                {t("users.dossier.ipNetwork")}
                            </label>
                            <div className="p-4 rounded-xl bg-admin-bg/40 border border-admin-border/50 space-y-3">
                                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                                    <span className="text-admin-text-dim">{t("users.dossier.country")}</span>
                                    {(() => {
                                        const code = user.profile?.country?.trim().toUpperCase();
                                        if (!code || code.length !== 2) {
                                            return (
                                                <span className="text-admin-text-dim">
                                                    {t("users.dossier.countryUnknown")}
                                                </span>
                                            );
                                        }
                                        const label = `${countryToFlag(code)} ${getCountryName(code)}`;
                                        if (onFilterByCountry) {
                                            return (
                                                <button
                                                    type="button"
                                                    className="text-admin-primary hover:underline"
                                                    onClick={() => {
                                                        onFilterByCountry(code);
                                                        onClose();
                                                    }}
                                                >
                                                    {label}
                                                </button>
                                            );
                                        }
                                        return <span className="text-admin-text">{label}</span>;
                                    })()}
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                                    <span className="text-admin-text-dim">{t("users.dossier.ipCountry")}</span>
                                    {(() => {
                                        const code = user.signup_ip_country?.trim().toUpperCase();
                                        if (!code || code.length !== 2) {
                                            return (
                                                <span className="text-admin-text-dim">
                                                    {t("users.dossier.countryUnknown")}
                                                </span>
                                            );
                                        }
                                        const label = `${countryToFlag(code)} ${getCountryName(code)}`;
                                        if (onFilterByIpCountry) {
                                            return (
                                                <button
                                                    type="button"
                                                    className="text-admin-warning hover:underline"
                                                    onClick={() => {
                                                        onFilterByIpCountry(code);
                                                        onClose();
                                                    }}
                                                >
                                                    {label}
                                                </button>
                                            );
                                        }
                                        return <span className="text-admin-text">{label}</span>;
                                    })()}
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                                    <span className="text-admin-text-dim">{t("users.dossier.ipAddress")}</span>
                                    {signupIp ? (
                                        onFilterByIp ? (
                                            <button
                                                type="button"
                                                className="text-admin-primary hover:underline"
                                                onClick={() => {
                                                    onFilterByIp(signupIp);
                                                    onClose();
                                                }}
                                            >
                                                {signupIp}
                                            </button>
                                        ) : (
                                            <span className="text-admin-text">{signupIp}</span>
                                        )
                                    ) : (
                                        <span className="text-admin-text-dim">{t("users.dossier.ipUnknown")}</span>
                                    )}
                                </div>
                                {signupIp ? (
                                    <>
                                        <p className={`text-[10px] font-semibold ${
                                            (ipPeersResponse?.result ?? 0) > 1
                                                ? "text-admin-warning"
                                                : "text-admin-text-dim"
                                        }`}>
                                            {t("users.dossier.ipPeers", {
                                                count: ipPeersResponse?.result ?? 1,
                                            })}
                                        </p>
                                        {ipPeersLoading ? (
                                            <p className="text-[10px] text-admin-text-dim italic">
                                                {t("users.dossier.ipPeersLoading")}
                                            </p>
                                        ) : ipPeers.length === 0 ? (
                                            <p className="text-[10px] text-admin-text-dim italic">
                                                {t("users.dossier.ipPeersEmpty")}
                                            </p>
                                        ) : (
                                            <ul className="max-h-40 space-y-1.5 overflow-y-auto custom-scrollbar">
                                                {ipPeers.map((peer) => (
                                                    <li
                                                        key={peer._id}
                                                        className="flex items-center justify-between gap-2 rounded border border-admin-border/30 bg-admin-card/40 px-2 py-1.5"
                                                    >
                                                        <div className="min-w-0">
                                                            <p className="truncate text-[11px] font-semibold text-admin-text">
                                                                {peer.nickname}
                                                            </p>
                                                            <p className="truncate font-mono text-[9px] text-admin-text-dim">
                                                                {peer.email}
                                                            </p>
                                                        </div>
                                                        <span className="shrink-0 font-mono text-[9px] text-admin-text-dim">
                                                            {new Date(peer.created_at).toLocaleDateString()}
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </>
                                ) : null}
                            </div>
                        </section>

                        <section className="space-y-3">
                            <label className="text-[9px] font-black text-admin-primary uppercase tracking-[0.2em] block">
                                {t("users.dossier.countryChanges")}
                            </label>
                            <div className="p-4 rounded-xl bg-admin-bg/40 border border-admin-border/50 space-y-2">
                                {countryChangeHistory?.data?.profile?.country_confirmed_at ? (
                                    <p className="text-[10px] text-admin-text-dim font-mono">
                                        {t("users.dossier.countryConfirmed")}:{" "}
                                        {new Date(
                                            countryChangeHistory.data.profile.country_confirmed_at,
                                        ).toLocaleString()}
                                    </p>
                                ) : null}
                                {(countryChangeHistory?.data?.history?.length ?? 0) === 0 ? (
                                    <p className="text-[10px] text-admin-text-dim italic">
                                        {t("users.dossier.noCountryChanges")}
                                    </p>
                                ) : (
                                    <ul className="space-y-2">
                                        {countryChangeHistory!.data!.history!.map((req) => (
                                            <li
                                                key={req._id}
                                                className="rounded border border-admin-border/40 bg-admin-card/30 px-2.5 py-2 text-[10px]"
                                            >
                                                <p className="font-mono text-admin-text">
                                                    {(req.from_country ?? "—").toUpperCase()} →{" "}
                                                    {req.to_country.toUpperCase()} · {req.status}
                                                </p>
                                                <p className="text-admin-text-dim mt-0.5">{req.reason}</p>
                                                {req.admin_note ? (
                                                    <p className="text-admin-warning mt-0.5">
                                                        {req.admin_note}
                                                    </p>
                                                ) : null}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <Link
                                    to="/users/country-changes"
                                    className="inline-block text-[10px] font-semibold text-admin-primary hover:underline"
                                >
                                    {t("pages.countryChanges.title")}
                                </Link>
                            </div>
                        </section>

                        {viewerIsAdmin ? (
                            <UserSubscriptionPanel
                                key={`sub-${user._id}`}
                                user={user}
                                onChanged={() => revalidator.revalidate()}
                            />
                        ) : null}

                        {viewerIsAdmin ? (
                            <UserAiQuotaPanel
                                key={`aiq-${user._id}`}
                                user={user}
                                onChanged={() => revalidator.revalidate()}
                            />
                        ) : null}

                        {viewerIsAdmin ? (
                            <UserAiSpendSnippet userId={user._id} />
                        ) : null}

                        {viewerIsAdmin ? (
                            <UserPushReachabilitySnippet userId={user._id} />
                        ) : null}

                        {/* --- MODERATION --- */}
                        <UserModerationPanel
                            key={user._id}
                            user={user}
                            onChanged={() => revalidator.revalidate()}
                        />

                        <div className="space-y-3">
                            {viewerIsStaff ? (
                                <ButtonComponent
                                    variant="secondary"
                                    size="sm"
                                    className="w-full text-[10px]"
                                    onClick={() => {
                                        const params = new URLSearchParams({
                                            tab: "direct",
                                            team: "1",
                                            userId: user._id,
                                        });
                                        if (user.nickname) {
                                            params.set("nickname", user.nickname);
                                        }
                                        onClose();
                                        navigate(`/rooms?${params.toString()}`);
                                    }}
                                >
                                    {t("users.dossier.messageInChat")}
                                </ButtonComponent>
                            ) : null}
                            {viewerIsAdmin ? (
                                <ButtonComponent variant="oracle" size="sm" className="w-full text-[10px]" onClick={() => setShowDirectiveModal(true)}>
                                    {t("users.dossier.broadcastDirective")}
                                </ButtonComponent>
                            ) : null}

                            {viewerIsAdmin && user?.role === "user" && (
                                <AdminConfirmWrapper
                                    title={t("users.dossier.deleteTitle")}
                                    description={t("users.dossier.deleteDesc", { nickname: user.nickname })}
                                    confirmText={t("users.dossier.deleteConfirm")}
                                    confirmWord="DELETE"
                                    variant="danger"
                                    onConfirm={() => {
                                        void handleDeleteUser();
                                    }}
                                    isLoading={isProcessing}
                                    isFixed
                                >
                                    <ButtonComponent
                                        variant="secondary"
                                        size="sm"
                                        className="w-full text-[10px] border-admin-error/50 text-admin-error hover:bg-admin-error/10"
                                    >
                                        {t("users.dossier.deleteBtn")}
                                    </ButtonComponent>
                                </AdminConfirmWrapper>
                            )}
                        </div>

                        {/* --- SESSION HISTORY (TREND ANALYSIS) --- */}
                        <section className="space-y-2">
                            <label className="text-[9px] font-black text-admin-primary uppercase tracking-widest block">
                                {t("users.dossier.neuralTrend")}
                            </label>
                            <div className="h-20 w-full flex items-end gap-1 px-2 bg-admin-bg/20 border border-admin-border/30 rounded relative group">
                                {userActivityIsLoading ? (
                                    <div className="absolute inset-0 flex items-center justify-center">
                                        <span className="text-[10px] animate-pulse">{t("users.dossier.calculating")}</span>
                                    </div>
                                ) : userActivity?.data.sessionHistory && userActivity.data.sessionHistory.length > 0 ? (
                                    (() => {
                                        // Calculate max value to normalize bar heights
                                        const maxVal = Math.max(...userActivity.data.sessionHistory, 1);

                                        return userActivity.data.sessionHistory.map((count: number, i: number) => {
                                            const heightPercent = (count / maxVal) * 100;
                                            return (
                                                <div
                                                    key={i}
                                                    className="flex-1 bg-admin-primary/20 border-t border-admin-primary/40 hover:bg-admin-primary/60 transition-all cursor-crosshair relative group/bar"
                                                    style={{ height: `${Math.max(heightPercent, 5)}%` }} // Minimum 5% height for visibility
                                                >
                                                    {/* Hover Tooltip */}
                                                    <span className="absolute -top-7 left-1/2 -translate-x-1/2 bg-admin-panel border border-admin-border text-[10px] px-1.5 py-0.5 opacity-0 group-hover/bar:opacity-100 transition-opacity z-10 whitespace-nowrap">
                                                        {t("users.dossier.actionsCount", { count })}
                                                    </span>
                                                </div>
                                            );
                                        });
                                    })()
                                ) : (
                                    <div className="absolute inset-0 flex items-center justify-center text-[10px] text-admin-text-dim italic">
                                        {t("users.dossier.noHistory")}
                                    </div>
                                )}
                            </div>
                            <div className="flex justify-between text-[10px] text-admin-text-dim uppercase font-mono px-1">
                                <span>{t("users.dossier.oldestRecord")}</span>
                                <span className="text-admin-primary/60 italic">{
                                    userActivity?.data.sessionHistory && userActivity.data.sessionHistory.length > 1
                                        ? (userActivity.data.sessionHistory.slice(-1)[0] >= userActivity.data.sessionHistory.slice(-2, -1)[0] ? t("users.dossier.trajectoryStable") : t("users.dossier.trajectoryDeclining"))
                                        : t("users.dossier.insufficientData")
                                }</span>
                                <span>{t("users.dossier.latest")}</span>
                            </div>
                        </section>

                        {/* --- INTERACTION HEATMAP --- */}
                        <section className="space-y-2">
                            <label className="text-[9px] font-black text-admin-primary uppercase tracking-widest block">{t("users.dossier.activityDensity")}</label>
                            <div className="flex gap-1 h-12 items-center bg-admin-bg/20 p-2 border border-admin-border/30 rounded relative">
                                {userActivityIsLoading ? (
                                    <div className="absolute inset-0 flex items-center justify-center bg-admin-panel/50">
                                        <span className="text-[8px] animate-pulse">{t("users.dossier.syncingMatrix")}</span>
                                    </div>
                                ) : (
                                    (userActivity?.data?.hourlyActivity ?? []).map((density: number, i: number) => {
                                        const opacity = Math.min(density * 0.2 + 0.1, 1);

                                        return (
                                            <div
                                                key={i}
                                                className="flex-1 h-full rounded-sm transition-all hover:scale-y-125 origin-bottom cursor-help"
                                                style={{
                                                    backgroundColor: density > 0
                                                        ? `rgba(0, 255, 157, ${opacity})`
                                                        : `rgba(255, 255, 255, 0.05)`,
                                                    borderBottom: i === new Date().getHours() ? '2px solid white' : 'none'
                                                }}
                                                title={t("users.dossier.hourActivity", { hour: i, count: density })}
                                            />
                                        );
                                    })
                                )}
                            </div>
                            <div className="flex justify-between text-[10px] text-admin-text-dim uppercase font-mono">
                                <span>00:00</span>
                                <span>{t("users.dossier.peakIntensity")}</span>
                                <span>23:59</span>
                            </div>
                        </section>

                        {/* --- REAL-TIME PULSE (ACTIVITY FEED) --- */}
                        <section className="space-y-3">
                            <label className="text-[9px] font-black text-admin-accent uppercase tracking-widest block">{t("users.dossier.neuralPulse")}</label>
                            <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-2 min-h-20">
                                {userActivityIsLoading ? (
                                    <div className="text-[10px] text-admin-text-dim animate-pulse">{t("users.dossier.readingPulse")}</div>
                                ) : userActivity?.data.logs && userActivity.data.logs.length > 0 ? (
                                    userActivity.data.logs.map((log: {
                                        _id: string;
                                        userId: string;
                                        event: string;
                                        status: "SUCCESS" | "ERROR" | "SYSTEM" | "WARNING";
                                        created_at: Date;
                                        updated_at: Date;
                                        __v: number;
                                    }) => {
                                        // Determine color based on status
                                        const statusColor = {
                                            SUCCESS: 'text-admin-success',
                                            ERROR: 'text-admin-error',
                                            WARNING: 'text-admin-warning',
                                            SYSTEM: 'text-admin-primary'
                                        }[log.status] || 'text-admin-text';

                                        return (
                                            <div key={log._id} className="flex gap-3 items-start text-[10px] font-mono border-l border-admin-border/50 pl-3 py-1.5 hover:bg-white/5 transition-colors group">
                                                <span className="text-admin-text-dim italic whitespace-nowrap">
                                                    {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                                <div className="flex flex-col">
                                                    <span className={`${statusColor} font-bold tracking-tighter`}>{log.event}</span>
                                                    <span className="text-[8px] text-admin-text-dim uppercase opacity-0 group-hover:opacity-100 transition-opacity">
                                                        ID: {log._id.slice(-6)}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="text-[10px] text-admin-text-dim italic">{t("users.dossier.noPulse")}</div>
                                )}
                            </div>
                        </section>
            </div>

            {/* --- INTEGRATED MODAL (Logic added here!) --- */}
            {showDirectiveModal && (
                <div className="fixed inset-0 z-[9995] flex items-center justify-center p-4">
                    {/* Backdrop with heavier blur for focus */}
                    <div
                        className="absolute inset-0 bg-black/80 backdrop-blur-md admin-overlay-in"
                        onClick={() => setShowDirectiveModal(false)}
                    />

                    <div className="relative w-full max-w-sm bg-admin-panel border border-admin-border shadow-[0_0_50px_rgba(0,0,0,0.5)] admin-dialog-in overflow-hidden">
                        {/* Top Scanning Bar Effect */}
                        <div className="absolute top-0 left-0 w-full h-px bg-admin-primary/50 animate-pulse" />

                        {/* Header */}
                        <div className="p-4 border-b border-admin-border bg-admin-primary/5 flex justify-between items-center">
                            <div className="flex items-center gap-2">
                                <div className="w-1.5 h-1.5 bg-admin-primary animate-ping rounded-full" />
                                <h3 className="text-[10px] font-black uppercase text-admin-primary italic tracking-[0.2em]">{t("users.dossier.transmitDirective")}</h3>
                            </div>
                            <button onClick={() => setShowDirectiveModal(false)} className="text-admin-text-dim hover:text-white transition-colors cursor-pointer text-xs">✕</button>
                        </div>

                        <div className="p-5 space-y-5">
                            {/* 1. Priority Selection */}
                            <div className="space-y-2">
                                <div className="flex justify-between items-center">
                                    <label className="text-[10px] font-black text-admin-text-dim uppercase tracking-widest">{t("users.dossier.priorityMatrix")}</label>
                                    <span className="text-[9px] font-mono text-admin-primary/50">{t(PRIORITY_KEYS[priority])}</span>
                                </div>
                                <div className="grid grid-cols-4 gap-1.5">
                                    {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((p) => (
                                        <button
                                            key={p}
                                            onClick={() => setPriority(p)}
                                            className={`py-2 text-[8px] font-black border transition-all cursor-pointer ${priority === p
                                                ? p === 'CRITICAL' ? 'border-admin-error bg-admin-error/20 text-admin-error shadow-[0_0_10px_rgba(255,0,0,0.2)]'
                                                    : 'border-admin-primary bg-admin-primary/20 text-admin-primary'
                                                : 'border-admin-border text-admin-text-dim bg-admin-bg/40 hover:bg-admin-bg'
                                                }`}
                                        >
                                            {t(PRIORITY_KEYS[p])}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* 2. Directive Message */}
                            <div className="space-y-1.5">
                                <label className="text-[8px] font-black text-admin-text-dim uppercase tracking-widest">{t("users.dossier.messagePayload")}</label>
                                <textarea
                                    autoFocus
                                    value={directiveMessage}
                                    onChange={(e) => setDirectiveMessage(e.target.value)}
                                    placeholder={t("users.dossier.messagePlaceholder")}
                                    className="w-full h-28 bg-black/40 border border-admin-border p-3 text-[11px] text-admin-text focus:outline-none focus:border-admin-primary font-mono resize-none custom-scrollbar placeholder:text-admin-text-dim/30"
                                />
                            </div>

                            {/* 3. Action URL (Now streamlined) */}
                            <div className="space-y-1.5">
                                <label className="text-[8px] font-black text-admin-text-dim uppercase tracking-widest flex justify-between">
                                    {t("users.dossier.redirectLink")}
                                    <span className="text-[7px] italic text-admin-text-dim/40 lowercase">{t("common.optional")}</span>
                                </label>
                                <div className="relative group">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] text-admin-primary/50 font-mono italic">URL{'>'}</div>
                                    <input
                                        value={actionUrlMessage}
                                        onChange={(e) => setActionUrlMessage(e.target.value)}
                                        placeholder={t("users.dossier.urlPlaceholder")}
                                        type="url"
                                        className="w-full bg-black/40 border border-admin-border py-2.5 pl-10 pr-3 text-[10px] text-admin-primary focus:outline-none focus:border-admin-primary font-mono transition-all"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Footer Actions */}
                        <div className="p-4 bg-admin-bg/60 border-t border-admin-border grid grid-cols-5 gap-3">
                            <ButtonComponent
                                variant="secondary"
                                onClick={() => setShowDirectiveModal(false)}
                                className="col-span-2 text-[9px] font-black uppercase tracking-tighter border-admin-border/50"
                            >
                                {t("users.dossier.abortSignal")}
                            </ButtonComponent>
                            <ButtonComponent
                                variant="oracle"
                                onClick={handleSendNotification}
                                isLoading={isProcessing}
                                className="col-span-3 text-[9px] font-black uppercase tracking-tighter shadow-[0_0_15px_rgba(0,255,255,0.1)]"
                            >
                                {t("users.dossier.executeTransmission")}
                            </ButtonComponent>
                        </div>

                        {/* Aesthetic Bottom Bar */}
                        <div className="h-1 w-full bg-linear-to-r from-transparent via-admin-primary/20 to-transparent" />
                    </div>
                </div>
            )}
        </>
    );

    if (embedded) {
        return dossierBody;
    }

    return createPortal(
            <div className="fixed inset-0 z-[9990] flex justify-end">
                <div className="absolute inset-0 bg-admin-bg/85 backdrop-blur-md admin-overlay-in" onClick={onClose} />
                <div className="relative w-full max-w-md h-screen bg-admin-panel border-l border-admin-border flex flex-col shadow-2xl admin-drawer-in">
                    {dossierBody}
                </div>
            </div>,
            document.body,
    );
};
