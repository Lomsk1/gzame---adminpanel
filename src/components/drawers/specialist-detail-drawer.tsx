import { useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import useSWR from "swr";
import { useRevalidator } from "react-router";
import { toast } from "sonner";
import axiosAuth from "../../helper/axios";
import { useAdminT } from "../../store/locale/locale";
import type { Specialist } from "../../types/specialist/specialist";
import type { SpecialistAdminStatsResponse } from "../../types/specialist/marketplace-analytics";
import { ButtonComponent } from "../form/button";
import { useProductFlags } from "../../store/product/productFlags";
import { ConfirmDialog } from "../ui/confirm-dialog";
import ButtonCloseDrawer from "../ui/button-close-drawer";
import { SpecialistStatusBadge } from "../specialists/specialist-status-badge";
import { SpecialistSubscriptionPanel } from "../specialists/specialist-subscription-panel";
import {
  DEFAULT_AVATAR,
  formatPrice,
  getCountryName,
  getLanguageName,
} from "../specialists/constants";

type DrawerTab = "directory" | "analytics" | "account";

interface Props {
  specialist: Specialist;
  onClose: () => void;
  onEdit: () => void;
  onDeleted: () => void;
}

const fetcher = (url: string) => axiosAuth.get(url).then((res) => res.data);

export function SpecialistDetailDrawer({ specialist, onClose, onEdit, onDeleted }: Props) {
  const { t } = useAdminT();
  const marketplaceOn = useProductFlags((s) => s.marketplacePaymentsEnabled);
  const revalidator = useRevalidator();
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<DrawerTab>("directory");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
  const [referralDraft, setReferralDraft] = useState("");
  const [attachReferralOpen, setAttachReferralOpen] = useState(false);
  const [localReferrer, setLocalReferrer] = useState<{
    _id: string;
    name: string;
  } | null>(
    specialist.referred_by_specialist
      ? {
          _id: specialist.referred_by_specialist._id,
          name: specialist.referred_by_specialist.name,
        }
      : specialist.referred_by_specialist_id
        ? { _id: specialist.referred_by_specialist_id, name: specialist.referred_by_specialist_id }
        : null,
  );
  const { data: statsResponse, isLoading: statsLoading } = useSWR<SpecialistAdminStatsResponse>(
    `/api/v1/specialists/${specialist._id}/admin/stats`,
    fetcher,
    { revalidateOnFocus: false },
  );
  const stats = statsResponse?.data ?? null;

  const access = (() => {
    if (specialist.must_change_password) return { allowed: false, reason: t("specialists.roster.passwordGate") };
    const status = specialist.specialistSubscriptionStatus ?? "none";
    const trialEnds = specialist.trialEndsAt ? new Date(specialist.trialEndsAt).getTime() : null;
    if (status === "active") return { allowed: true, reason: t("specialists.account.accessAllowed") };
    if (status === "trialing" && (trialEnds == null || trialEnds >= Date.now())) {
      return { allowed: true, reason: t("specialists.subscription.trialActive") };
    }
    if (status === "trialing") return { allowed: true, reason: t("specialists.subscription.grace") };
    return { allowed: false, reason: t("specialists.account.accessBlocked") };
  })();

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    const id = toast.loading(t("common.processing"));
    try {
      await fn();
      toast.success(ok, { id });
      revalidator.revalidate();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : t("specialists.toast.failed");
      toast.error(msg ?? t("specialists.toast.failed"), { id });
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = () =>
    run(async () => {
      await axiosAuth.patch(`/api/v1/specialists/${specialist._id}`, {
        isActive: specialist.isActive === false,
      });
    }, specialist.isActive === false ? t("specialists.detail.activated") : t("specialists.detail.deactivated"));

  const deleteSpecialist = () =>
    run(async () => {
      await axiosAuth.delete(`/api/v1/specialists/${specialist._id}`);
      setDeleteOpen(false);
      onDeleted();
      onClose();
    }, t("specialists.detail.deleted") || "Specialist deleted");

  const confirmAttachReferral = () => {
    const code = referralDraft.trim().toUpperCase();
    if (!code) return;
    void run(async () => {
      await axiosAuth.get("/api/v1/specialists/referral/validate", { params: { code } });
      const res = await axiosAuth.post<{
        data?: {
          referred_by_specialist?: { _id: string; name: string } | null;
          referred_by_specialist_id?: string;
        };
      }>(`/api/v1/specialists/${specialist._id}/attach-referral`, {
        referral_code: code,
      });
      const ref = res.data?.data?.referred_by_specialist;
      if (ref?._id) {
        setLocalReferrer({ _id: ref._id, name: ref.name });
      } else if (res.data?.data?.referred_by_specialist_id) {
        setLocalReferrer({
          _id: res.data.data.referred_by_specialist_id,
          name: res.data.data.referred_by_specialist_id,
        });
      }
      setReferralDraft("");
      setAttachReferralOpen(false);
    }, t("specialists.detail.attachReferralSuccess"));
  };

  const resendCredentials = () =>
    run(async () => {
      const res = await axiosAuth.post<{
        data?: { temp_password?: string | null; invite_delivery_status?: string };
      }>(`/api/v1/specialists/${specialist._id}/resend-credentials`);
      const temp = res.data?.data?.temp_password;
      if (temp) setRevealedPassword(temp);
    }, t("specialists.detail.credentialsResent"));

  const revealTempPassword = () =>
    run(async () => {
      const res = await axiosAuth.post<{
        data?: { temp_password?: string };
      }>(`/api/v1/specialists/${specialist._id}/reveal-temp-password`);
      setRevealedPassword(res.data?.data?.temp_password ?? null);
    }, t("specialists.detail.tempPasswordRevealed"));

  const setPortalPassword = () => {
    const next = window.prompt(t("specialists.detail.setPasswordPrompt"));
    if (!next?.trim()) return;
    void run(async () => {
      await axiosAuth.patch(`/api/v1/specialists/${specialist._id}/set-password`, {
        password: next.trim(),
      });
      setRevealedPassword(null);
    }, t("specialists.detail.passwordSet"));
  };

  const services = specialist.services ?? [];
  const countries = specialist.countries ?? [];
  const languages = specialist.languages ?? [];
  const tags = specialist.tags ?? [];
  const categories = Array.isArray(specialist.categories) ? specialist.categories : [];

  return createPortal(
    <div className="fixed inset-0 z-[9990] flex justify-end">
      <button type="button" className="absolute inset-0 bg-black/60" onClick={onClose} aria-label="Close" />
      <div className="relative flex h-full w-full max-w-md flex-col border-l border-admin-border bg-admin-panel shadow-2xl admin-drawer-in">
        <div className="flex items-start justify-between border-b border-admin-border/50 p-5">
          <div className="flex min-w-0 gap-3">
            <img
              src={specialist.avatar || DEFAULT_AVATAR}
              alt=""
              className="h-14 w-14 shrink-0 rounded-xl border border-admin-border object-cover"
              onError={(e) => {
                e.currentTarget.src = DEFAULT_AVATAR;
              }}
            />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-black text-admin-text">{specialist.name}</h2>
              <p className="truncate text-sm text-admin-text-dim">{specialist.specialty || "—"}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {specialist.isActive === false ? (
                  <SpecialistStatusBadge variant="inactive">Inactive</SpecialistStatusBadge>
                ) : (
                  <SpecialistStatusBadge variant="active">Active</SpecialistStatusBadge>
                )}
                {specialist.portal_enabled ? (
                  <SpecialistStatusBadge variant="portal">Portal</SpecialistStatusBadge>
                ) : null}
              </div>
              {specialist.portal_user_email ? (
                <p className="mt-2 truncate font-mono text-[10px] text-admin-text-dim">{specialist.portal_user_email}</p>
              ) : null}
            </div>
          </div>
          <ButtonCloseDrawer onClose={onClose} />
        </div>

        <div className="flex gap-1 border-b border-admin-border/40 bg-admin-bg/20 p-2">
          {(
            [
              { id: "directory" as const, label: t("specialists.detail.directoryProfile") },
              { id: "analytics" as const, label: t("specialists.detail.analytics") },
              { id: "account" as const, label: t("specialists.detail.portalAccount") },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex-1 rounded-lg px-2 py-2 text-[10px] font-bold uppercase tracking-wide transition-colors sm:px-3 sm:text-[11px] ${
                tab === item.id
                  ? "bg-admin-primary text-admin-bg"
                  : "text-admin-text-dim hover:bg-admin-panel/60 hover:text-admin-text"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {tab === "directory" ? (
            <div className="space-y-5 p-5">
              <section>
                <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">Profile</h3>
                <p className="mt-2 text-sm leading-relaxed text-admin-text-dim">{specialist.bio || t("specialists.detail.noBio")}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-admin-text-muted">Invite</dt>
                    <dd className="font-mono text-admin-text">{specialist.invite_code || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-admin-text-muted">{t("specialists.detail.theirReferralCode")}</dt>
                    <dd className="font-mono text-admin-primary">
                      {specialist.referral_code || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-admin-text-muted">Portal email</dt>
                    <dd className="truncate text-admin-text">{specialist.portal_user_email || "—"}</dd>
                  </div>
                  {specialist.portal_enabled ? (
                    <div className="col-span-2">
                      <dt className="text-admin-text-muted">{t("specialists.detail.inviteDelivery")}</dt>
                      <dd className="text-admin-text">
                        {specialist.invite_delivery_status === "deferred"
                          ? t("specialists.detail.inviteDeferred")
                          : specialist.invite_delivery_status ?? "—"}
                        {specialist.must_change_password ? (
                          <span className="ml-2 text-[10px] font-bold uppercase text-amber-300">
                            {t("specialists.detail.mustChangePassword")}
                          </span>
                        ) : null}
                      </dd>
                      {specialist.invite_delivery_status === "deferred" ? (
                        <p className="mt-1 text-[11px] text-admin-text-dim">
                          {t("specialists.detail.inviteDeferredHint")}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  <div>
                    <dt className="text-admin-text-muted">Order</dt>
                    <dd className="text-admin-text">{specialist.order ?? 0}</dd>
                  </div>
                </dl>
              </section>

              {categories.length ? (
                <section>
                  <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">Categories</h3>
                  <p className="mt-1 text-xs text-admin-text">
                    {categories
                      .map((c) => (typeof c === "string" ? c : c.title?.en || c._id))
                      .join(", ")}
                  </p>
                </section>
              ) : null}

              <section>
                <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">
                  {t("specialists.detail.referralSection")}
                </h3>
                {localReferrer ? (
                  <div className="mt-2 rounded-xl border border-admin-primary/25 bg-admin-primary/10 px-3.5 py-3">
                    <p className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">
                      {t("specialists.detail.referredBy")}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-admin-text">
                      {localReferrer.name}
                    </p>
                  </div>
                ) : (
                  <div className="mt-2 space-y-3 rounded-xl border border-admin-border/50 bg-admin-bg/30 p-3.5">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-admin-text">
                        {t("specialists.detail.noReferrerYet")}
                      </p>
                      <p className="text-[11px] leading-relaxed text-admin-text-muted">
                        {t("specialists.detail.attachReferralHint")}
                      </p>
                    </div>
                    <label className="block space-y-1.5">
                      <span className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">
                        {t("specialists.editor.referralCode")}
                      </span>
                      <input
                        value={referralDraft}
                        onChange={(e) => setReferralDraft(e.target.value.toUpperCase())}
                        placeholder="GZ12345678"
                        disabled={busy}
                        autoComplete="off"
                        spellCheck={false}
                        className="w-full rounded-lg border border-admin-border bg-admin-bg/60 px-3 py-2.5 font-mono text-sm tracking-wider text-admin-text outline-none placeholder:text-admin-text-muted focus:border-admin-primary"
                      />
                    </label>
                    <ButtonComponent
                      variant="oracle"
                      size="sm"
                      disabled={busy || !referralDraft.trim()}
                      onClick={() => setAttachReferralOpen(true)}
                    >
                      {t("specialists.detail.attachReferral")}
                    </ButtonComponent>
                  </div>
                )}
              </section>

              {services.length ? (
                <section>
                  <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">Services</h3>
                  <ul className="mt-2 space-y-2">
                    {services.map((s, i) => (
                      <li
                        key={`${s.title}-${i}`}
                        className="rounded-lg border border-admin-border/40 bg-admin-bg/40 px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-admin-text">{s.title}</span>
                        {s.featured ? (
                          <span className="ml-2 rounded bg-admin-primary/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-admin-primary">
                            Featured
                          </span>
                        ) : null}
                        <span className="text-admin-text-dim">
                          {" "}
                          · {s.duration_minutes}m
                          {s.price_cents
                            ? ` · ${(s.currency ?? "eur").toUpperCase()} ${(s.price_cents / 100).toFixed(2)}`
                            : ""}
                        </span>
                        {s.description ? (
                          <p className="mt-1 text-admin-text-muted">{s.description}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {countries.length || languages.length ? (
                <section>
                  <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">Reach</h3>
                  {countries.length ? (
                    <p className="mt-1 text-xs text-admin-text">
                      {countries.map((c) => getCountryName(c)).join(", ")}
                    </p>
                  ) : null}
                  {languages.length ? (
                    <p className="mt-1 text-xs text-admin-text-dim">
                      Languages: {languages.map((l) => getLanguageName(l)).join(", ")}
                    </p>
                  ) : null}
                </section>
              ) : null}

              {tags.length ? (
                <section>
                  <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">Tags</h3>
                  <p className="mt-1 text-xs text-admin-text">{tags.join(", ")}</p>
                </section>
              ) : null}

              {specialist.portal_enabled ? (
                <section>
                  <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">
                    {t("specialists.detail.portalCredentials")}
                  </h3>
                  <div className="mt-2 flex flex-col gap-2">
                    <ButtonComponent variant="secondary" size="sm" disabled={busy} onClick={resendCredentials}>
                      {t("specialists.detail.resendCredentials")}
                    </ButtonComponent>
                    <ButtonComponent variant="secondary" size="sm" disabled={busy} onClick={revealTempPassword}>
                      {t("specialists.detail.revealTempPassword")}
                    </ButtonComponent>
                    <ButtonComponent variant="oracle" size="sm" disabled={busy} onClick={setPortalPassword}>
                      {t("specialists.detail.setPassword")}
                    </ButtonComponent>
                    {revealedPassword ? (
                      <p className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 font-mono text-xs text-amber-100">
                        {t("specialists.detail.tempPasswordLabel")}: {revealedPassword}
                      </p>
                    ) : null}
                  </div>
                </section>
              ) : null}

              <SpecialistSubscriptionPanel
                specialist={specialist}
                onChanged={() => revalidator.revalidate()}
              />

              <ButtonComponent variant="secondary" size="sm" onClick={() => setTab("account")}>
                {t("specialists.detail.viewPortalAccount")}
              </ButtonComponent>
            </div>
          ) : null}

          {tab === "analytics" ? (
            <div className="space-y-4 p-5">
              {statsLoading ? (
                <div className="flex h-32 items-center justify-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-admin-primary border-t-transparent" />
                </div>
              ) : !stats ? (
                <p className="text-sm text-admin-text-dim">{t("specialists.detail.statsFailed")}</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-admin-border/50 bg-admin-bg/30 p-3">
                      <p className="text-[10px] uppercase text-admin-text-muted">
                        {marketplaceOn ? t("specialists.overview.kpi.gmv") : t("analytics.kpi.marketplacePaused")}
                      </p>
                      <p className="mt-1 font-mono text-lg font-bold text-admin-text">
                        {formatPrice(stats.summary.gmvCents, "EUR")}
                      </p>
                    </div>
                    <div className="rounded-xl border border-admin-border/50 bg-admin-bg/30 p-3">
                      <p className="text-[10px] uppercase text-admin-text-muted">
                        {t("specialists.overview.kpi.bookings")}
                      </p>
                      <p className="mt-1 font-mono text-lg font-bold text-admin-text">
                        {stats.summary.bookingsTotal}
                      </p>
                    </div>
                    <div className="rounded-xl border border-admin-border/50 bg-admin-bg/30 p-3">
                      <p className="text-[10px] uppercase text-admin-text-muted">
                        {t("specialists.overview.kpi.avgRating")}
                      </p>
                      <p className="mt-1 font-mono text-lg font-bold text-admin-text">
                        {stats.summary.avgRating != null
                          ? stats.summary.avgRating.toFixed(1)
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-admin-border/50 bg-admin-bg/30 p-3">
                      <p className="text-[10px] uppercase text-admin-text-muted">
                        {t("specialists.detail.disputeRate")}
                      </p>
                      <p className="mt-1 font-mono text-lg font-bold text-admin-text">
                        {(stats.summary.disputeRate90d * 100).toFixed(0)}%
                      </p>
                    </div>
                  </div>

                  {stats.readiness ? (
                    <section>
                      <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">
                        {t("specialists.detail.readiness")}
                      </h3>
                      <p className="mt-1 text-xs text-admin-text-dim">
                        {t("specialists.detail.openSlots", {
                          n: stats.readiness.open_slots_next_14,
                        })}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {(stats.readiness.issues ?? []).length === 0 ? (
                          <SpecialistStatusBadge variant="active">
                            {t("specialists.detail.healthy")}
                          </SpecialistStatusBadge>
                        ) : (
                          stats.readiness.issues.map((issue) => (
                            <SpecialistStatusBadge key={issue} variant="inactive">
                              {issue}
                            </SpecialistStatusBadge>
                          ))
                        )}
                      </div>
                    </section>
                  ) : null}

                  <section>
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">
                      {t("specialists.detail.sessionsByStatus")}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {Object.entries(stats.summary.bookingsByStatus ?? {}).map(([status, count]) => (
                        <span key={status} className="rounded bg-admin-panel/50 px-1.5 py-0.5 font-mono text-[11px] text-admin-text">
                          {status}: {count}
                        </span>
                      ))}
                    </div>
                  </section>

                  {stats.lastBooking ? (
                    <section>
                      <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">
                        {t("specialists.detail.lastBooking")}
                      </h3>
                      <p className="mt-1 text-xs text-admin-text">
                        {stats.lastBooking.status}
                        {stats.lastBooking.scheduled_at
                          ? ` · ${new Date(stats.lastBooking.scheduled_at).toLocaleString()}`
                          : ""}
                      </p>
                    </section>
                  ) : null}

                  <div className="flex flex-wrap gap-2">
                    <Link
                      to="/specialists/booking"
                      className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200"
                    >
                      {t("specialists.detail.manageHours")}
                    </Link>
                    <Link
                      to={`/payments?tab=bookings&specialistId=${specialist._id}`}
                      className="rounded-lg border border-admin-border px-3 py-2 text-xs font-semibold text-admin-text-dim"
                    >
                      {t("specialists.detail.openBookings")}
                    </Link>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {tab === "account" ? (
            <div className="space-y-4 p-5">
              <h3 className="text-[10px] font-black uppercase tracking-widest text-admin-text-dim">
                {t("specialists.account.portalPrincipal")}
              </h3>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-admin-text-muted">{t("specialists.roster.email")}</dt>
                  <dd className="font-mono text-admin-text">{specialist.portal_user_email || "—"}</dd>
                </div>
                <div>
                  <dt className="text-admin-text-muted">{t("specialists.roster.invite")}</dt>
                  <dd className="text-admin-text">{specialist.invite_delivery_status ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-admin-text-muted">{t("specialists.roster.passwordGate")}</dt>
                  <dd className="text-admin-text">{specialist.must_change_password ? t("common.yes") : t("common.no")}</dd>
                </div>
                <div>
                  <dt className="text-admin-text-muted">{t("specialists.roster.plan")}</dt>
                  <dd className="font-mono text-admin-text">{specialist.specialistSubscriptionStatus ?? "none"}</dd>
                </div>
                <div>
                  <dt className="text-admin-text-muted">{t("specialists.roster.trial")}</dt>
                  <dd className="text-admin-text">
                    {specialist.trialStartedAt ? new Date(specialist.trialStartedAt).toLocaleDateString() : "—"}
                    {" → "}
                    {specialist.trialEndsAt ? new Date(specialist.trialEndsAt).toLocaleString() : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-admin-text-muted">{t("specialists.account.portalPrincipal")}</dt>
                  <dd className={access.allowed ? "text-emerald-300" : "text-amber-200"}>{access.reason}</dd>
                </div>
              </dl>
              {!specialist.portal_enabled ? (
                <ButtonComponent variant="oracle" size="sm" onClick={onEdit}>
                  {t("specialists.detail.enablePortal")}
                </ButtonComponent>
              ) : null}
            </div>
          ) : null}
        </div>

        {tab === "directory" ? (
          <div className="border-t border-admin-border/50 p-4 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <ButtonComponent variant="oracle" size="sm" disabled={busy} onClick={onEdit}>
                Edit profile
              </ButtonComponent>
              <ButtonComponent variant="secondary" size="sm" disabled={busy} onClick={toggleActive}>
                {specialist.isActive === false ? t("specialists.detail.activate") : t("specialists.detail.deactivate")}
              </ButtonComponent>
            </div>
            <ButtonComponent
              variant="danger"
              size="sm"
              disabled={busy}
              className="w-full"
              onClick={() => setDeleteOpen(true)}
            >
              Delete specialist
            </ButtonComponent>
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete specialist?"
        message={`Remove ${specialist.name} from the directory and portal. Client notes, profile, and login are deleted. Session history stays for support; a redacted admin archive is kept.`}
        confirmLabel="Delete permanently"
        variant="danger"
        loading={busy}
        onCancel={() => {
          if (!busy) setDeleteOpen(false);
        }}
        onConfirm={() => void deleteSpecialist()}
      />

      <ConfirmDialog
        open={attachReferralOpen}
        title={t("specialists.detail.attachReferralTitle")}
        message={t("specialists.detail.attachReferralConfirm", {
          code: referralDraft.trim().toUpperCase() || "—",
        })}
        confirmLabel={t("specialists.detail.attachReferral")}
        variant="primary"
        loading={busy}
        onCancel={() => {
          if (!busy) setAttachReferralOpen(false);
        }}
        onConfirm={() => confirmAttachReferral()}
      />
    </div>,
    document.body,
  );
}
