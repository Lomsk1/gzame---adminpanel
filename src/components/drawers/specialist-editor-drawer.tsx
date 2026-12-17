import { useState, useRef, useEffect, useMemo } from "react";
import { AdminDrawerShell } from "./admin-drawer-shell";
import { useAdminT } from "../../store/locale/locale";
import { useProductFlags } from "../../store/product/productFlags";
import type { Specialist, SpecialistCategory } from "../../types/specialist/specialist";
import {
  AvatarUploadField,
  ChipToggleGroup,
  COUNTRY_OPTIONS,
  COUNTRY_PRESETS,
  CURRENCY_OPTIONS,
  FormSection,
  LANGUAGE_OPTIONS,
  LANGUAGE_PRESETS,
  SPECIALTY_SUGGESTIONS,
  suggestedTagsForSpecialty,
  draftsFromSpecialistServices,
  emptySpecialistServiceDraft,
  WizardField,
  WizardHintBanner,
  WizardToggleRow,
  WIZARD_INPUT_CLASS,
  type SpecialistServiceDraft,
} from "../specialists";

function categoryIds(spec: Specialist): string[] {
  return (spec.categories || []).map((c) => (typeof c === "string" ? c : c._id));
}

export type AppLanguageCode = "en" | "ka" | "ru" | "ja";

export type SpecialistFormData = {
  avatarFile?: File | null;
  avatar?: string;
  name: string;
  bio: string;
  categoryIds: string[];
  link: string;
  booking: string;
  order: number;
  tags: string[];
  specialty: string;
  isActive: boolean;
  portalEmail?: string;
  /** App UI language for the specialist login (User.language). */
  appLanguage?: AppLanguageCode;
  /** When false, create portal login but do not email credentials yet. Default true. */
  sendInviteNow?: boolean;
  services?: SpecialistServiceDraft[];
  countries?: string[];
  languages?: string[];
  /** Optional referrer code — create only. */
  applyReferralCode?: string;
  fullClientAccess?: boolean;
  monthlyClientLimit?: number | "";
};

type WizardStep = "profile" | "service" | "portal";

/** Edit only: card (profile+reach), service, portal. Create is a single account form. */
const EDIT_WIZARD_STEPS: WizardStep[] = ["profile", "service", "portal"];

const APP_LANGUAGE_OPTIONS: { value: AppLanguageCode; label: string }[] = [
  { value: "en", label: "English" },
  { value: "ka", label: "ქართული" },
  { value: "ru", label: "Русский" },
  { value: "ja", label: "日本語" },
];

interface Props {
  specialist: Specialist | null;
  categories: SpecialistCategory[];
  allSpecialists?: Specialist[];
  onClose: () => void;
  onSave: (data: SpecialistFormData) => void;
  isSubmitting?: boolean;
  /** Full-page wizard (new/edit routes) vs side drawer. */
  variant?: "drawer" | "page";
}

const inputFieldClass = WIZARD_INPUT_CLASS;

export const SpecialistEditorDrawer = ({
  specialist,
  categories,
  onClose,
  onSave,
  isSubmitting,
  variant = "drawer",
}: Props) => {
  const { t } = useAdminT();
  const marketplaceOn = useProductFlags((s) => s.marketplacePaymentsEnabled);
  const isPage = variant === "page";
  const isCreate = !specialist;
  const WIZARD_STEPS = EDIT_WIZARD_STEPS;
  const [step, setStep] = useState<WizardStep>("profile");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(specialist?.avatar ?? null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(specialist?.name ?? "");
  const [bio, setBio] = useState(specialist?.bio ?? "");
  const [selectedIds, setSelectedIds] = useState<string[]>(specialist ? categoryIds(specialist) : []);
  const [link, setLink] = useState(specialist?.link ?? "");
  const [booking, setBooking] = useState(specialist?.booking ?? "");
  const [order, setOrder] = useState(specialist?.order ?? 0);
  const [tagsText, setTagsText] = useState(
    Array.isArray(specialist?.tags) ? specialist.tags.join(", ") : "",
  );
  const [specialty, setSpecialty] = useState(specialist?.specialty ?? "");
  const [isActive, setIsActive] = useState(specialist?.isActive !== false);
  const [portalEmail, setPortalEmail] = useState(specialist?.portal_user_email ?? "");
  const [appLanguage, setAppLanguage] = useState<AppLanguageCode>("en");
  const [sendInviteNow, setSendInviteNow] = useState(true);
  const [serviceDrafts, setServiceDrafts] = useState<SpecialistServiceDraft[]>(() =>
    draftsFromSpecialistServices(specialist?.services),
  );
  const [selectedCountries, setSelectedCountries] = useState<string[]>(
    specialist?.countries ?? [],
  );
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(
    specialist?.languages ?? [],
  );
  const [applyReferralCode, setApplyReferralCode] = useState("");

  const categoryOptions = useMemo(
    () =>
      categories.map((cat) => ({
        value: cat._id,
        label: cat.title?.en || cat.title?.ka || cat._id,
        hint: cat.title?.ka,
      })),
    [categories],
  );

  const countryOptions = useMemo(
    () =>
      COUNTRY_OPTIONS.map((c) => ({
        value: c.code,
        label: `${c.name}`,
        hint: c.code,
      })),
    [],
  );

  const languageOptions = useMemo(
    () =>
      LANGUAGE_OPTIONS.map((l) => ({
        value: l.code,
        label: l.label,
        hint: l.short,
      })),
    [],
  );

  useEffect(() => {
    return () => {
      if (avatarFile && avatarPreviewUrl && avatarPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
    };
  }, [avatarFile, avatarPreviewUrl]);

  const onAvatarFileChange = (file: File) => {
    if (avatarPreviewUrl && avatarPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setAvatarFile(file);
    setAvatarPreviewUrl(URL.createObjectURL(file));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const clearAvatar = () => {
    if (avatarPreviewUrl && avatarPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setAvatarFile(null);
    setAvatarPreviewUrl(specialist?.avatar ?? null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const stepIndex = WIZARD_STEPS.indexOf(step);

  const pricedServiceReady = serviceDrafts.some((d) => {
    if (!d.title.trim() || Number(d.duration_minutes) <= 0) return false;
    if (marketplaceOn) return d.price !== "" && Number(d.price) > 0;
    return true;
  });
  const [fullClientAccess, setFullClientAccess] = useState(Boolean(specialist?.full_client_access));
  const [monthlyClientLimit, setMonthlyClientLimit] = useState<number | "">(
    typeof specialist?.monthly_client_limit === "number" ? specialist.monthly_client_limit : "",
  );

  const updateServiceDraft = (
    key: string,
    patch: Partial<SpecialistServiceDraft>,
  ) => {
    setServiceDrafts((prev) =>
      prev.map((d) => {
        if (d.key !== key) {
          if (patch.featured === true) return { ...d, featured: false };
          return d;
        }
        return { ...d, ...patch };
      }),
    );
  };

  const addServiceDraft = () => {
    setServiceDrafts((prev) => [...prev, emptySpecialistServiceDraft()]);
  };

  const removeServiceDraft = (key: string) => {
    setServiceDrafts((prev) => {
      if (prev.length <= 1) {
        return [emptySpecialistServiceDraft()];
      }
      return prev.filter((d) => d.key !== key);
    });
  };

  const checklist = useMemo(() => {
    const items = [
      { ok: name.trim().length > 0, labelKey: "specialists.wizard.check.name" as const },
      { ok: selectedIds.length > 0, labelKey: "specialists.wizard.check.categories" as const },
      { ok: selectedCountries.length > 0, labelKey: "specialists.wizard.check.countries" as const },
      {
        ok: selectedLanguages.length > 0,
        labelKey: "specialists.wizard.check.languages" as const,
        optional: true,
      },
      {
        ok: bio.trim().length > 0,
        labelKey: "specialists.wizard.check.bio" as const,
        optional: true,
      },
      {
        ok: pricedServiceReady,
        labelKey: "specialists.wizard.check.service" as const,
      },
      {
        ok: Boolean(specialist?.portal_enabled) || portalEmail.trim().length > 0,
        labelKey: "specialists.wizard.check.portal" as const,
        optional: Boolean(specialist?.portal_enabled),
      },
    ];
    const required = items.filter((i) => !("optional" in i && i.optional));
    const score = Math.round((required.filter((i) => i.ok).length / required.length) * 100);
    return { items, score };
  }, [
    name,
    bio,
    selectedIds,
    selectedCountries,
    selectedLanguages,
    pricedServiceReady,
    specialist?.portal_enabled,
    portalEmail,
  ]);

  const suggestedCategoryIds = useMemo(() => {
    const hay = `${specialty} ${tagsText}`.toLowerCase();
    if (!hay.trim()) return [] as string[];
    return categories
      .filter((cat) => {
        const label = `${cat.title?.en ?? ""} ${cat.title?.ka ?? ""}`.toLowerCase();
        return label && hay.includes(label.split(" ")[0]!);
      })
      .map((c) => c._id)
      .slice(0, 3);
  }, [categories, specialty, tagsText]);

  const handleSave = () => {
    const emailTrimmed = portalEmail.trim();
    if (isCreate && !emailTrimmed) {
      window.alert(t("specialists.wizard.portalEmailRequired"));
      return;
    }
    const tags = tagsText
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
    onSave({
      avatarFile: avatarFile ?? undefined,
      avatar: !avatarFile && specialist?.avatar ? specialist.avatar : undefined,
      name: name.trim(),
      bio: bio.trim(),
      categoryIds: selectedIds,
      link: link.trim(),
      booking: booking.trim(),
      order: Number(order) || 0,
      tags,
      specialty: specialty.trim(),
      isActive,
      portalEmail: emailTrimmed || undefined,
      appLanguage,
      sendInviteNow,
      services: serviceDrafts,
      countries: selectedCountries,
      languages: selectedLanguages,
      applyReferralCode: isCreate
        ? applyReferralCode.trim() || undefined
        : undefined,
      fullClientAccess,
      monthlyClientLimit,
    });
  };

  const goNext = () => {
    if (step === "profile" && !name.trim()) {
      window.alert(t("specialists.wizard.nameRequired"));
      return;
    }
    const next = WIZARD_STEPS[stepIndex + 1];
    if (next) setStep(next);
  };
  const goBack = () => {
    const prev = WIZARD_STEPS[stepIndex - 1];
    if (prev) setStep(prev);
  };
  const isLastStep = stepIndex >= WIZARD_STEPS.length - 1;

  const footer = (
    <div className={`flex flex-wrap gap-2 ${isPage ? "w-full max-w-3xl" : ""}`}>
      {stepIndex > 0 ? (
        <button
          type="button"
          onClick={goBack}
          disabled={isSubmitting}
          className="rounded-xl border border-admin-border bg-admin-bg/40 px-4 py-3 text-sm font-bold text-admin-text-dim hover:text-admin-text disabled:opacity-50"
        >
          {t("specialists.wizard.back")}
        </button>
      ) : isPage ? (
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="rounded-xl border border-admin-border bg-admin-bg/40 px-4 py-3 text-sm font-bold text-admin-text-dim hover:text-admin-text disabled:opacity-50"
        >
          {t("common.cancel")}
        </button>
      ) : null}
      {!isLastStep ? (
        <button
          type="button"
          disabled={isSubmitting || (step === "profile" && !name.trim())}
          onClick={goNext}
          className="rounded-xl border border-admin-border bg-admin-bg/40 px-4 py-3 text-sm font-bold text-admin-text-dim hover:text-admin-text disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("specialists.wizard.next")}
        </button>
      ) : null}
      <button
        type="button"
        disabled={isSubmitting || !name.trim()}
        onClick={handleSave}
        className="flex-1 rounded-xl bg-admin-primary py-3 text-sm font-black uppercase tracking-widest text-white transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSubmitting ? t("drawer.saving") : t("specialists.editor.saveChanges")}
      </button>
    </div>
  );

  const stepChrome = (
    <div className={`space-y-3 ${isPage ? "mb-0" : "mb-4"}`}>
      {!isPage ? (
        <>
          <div className="flex gap-1">
            {WIZARD_STEPS.map((id, i) => (
              <button
                key={id}
                type="button"
                onClick={() => setStep(id)}
                title={t(`specialists.wizard.step.${id}`)}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  i <= stepIndex ? "bg-admin-primary" : "bg-admin-border/60"
                }`}
              />
            ))}
          </div>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
            {WIZARD_STEPS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setStep(id)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                  step === id
                    ? "border-admin-primary bg-admin-primary text-admin-bg"
                    : "border-admin-border bg-admin-bg/40 text-admin-text-dim hover:text-admin-text"
                }`}
              >
                {t(`specialists.wizard.step.${id}`)}
              </button>
            ))}
          </div>
        </>
      ) : null}
      <div className="rounded-xl border border-admin-border/50 bg-admin-bg/30 px-3 py-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-admin-text-dim">
          <span>{t("specialists.wizard.completenessLabel")}</span>
          <span className="font-mono font-semibold text-admin-text">{checklist.score}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-admin-border/50">
          <div
            className="h-full rounded-full bg-admin-primary transition-all duration-300"
            style={{ width: `${checklist.score}%` }}
          />
        </div>
      </div>
    </div>
  );

  const formBody = (
    <>
      {stepChrome}

      {step === "profile" ? (
        <div className="space-y-4">
          <WizardHintBanner>
            {t("specialists.wizard.hint.profile")}
          </WizardHintBanner>

          <FormSection
            title={t("specialists.wizard.section.photo")}
            description={t("specialists.wizard.section.photoDesc")}
            icon="📷"
            forceOpen={isPage}
          >
            <AvatarUploadField
              previewUrl={avatarPreviewUrl}
              onFileChange={onAvatarFileChange}
              onClear={clearAvatar}
              title={t("specialists.wizard.photoTitle")}
              hint={t("specialists.wizard.photoHint")}
              uploadLabel={t("specialists.wizard.photoUpload")}
              resetLabel={t("specialists.wizard.photoReset")}
            />
          </FormSection>

          <FormSection
            title={t("specialists.wizard.section.identity")}
            description={t("specialists.wizard.section.identityDesc")}
            icon="👤"
            forceOpen={isPage}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <WizardField
                label={t("specialists.editor.fullName")}
                required
                hint={t("specialists.wizard.hint.name")}
              >
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("specialists.wizard.ph.name")}
                  className={inputFieldClass}
                />
              </WizardField>
              <WizardField
                label={t("specialists.editor.specialty")}
                hint={t("specialists.wizard.hint.specialty")}
                optional
                optionalLabel={t("specialists.wizard.optional")}
              >
                <input
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  placeholder={t("specialists.wizard.ph.specialty")}
                  className={inputFieldClass}
                  list="specialty-suggestions"
                />
                <datalist id="specialty-suggestions">
                  {SPECIALTY_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </WizardField>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SPECIALTY_SUGGESTIONS.filter((s) => s !== specialty).slice(0, 5).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpecialty(s)}
                  className="rounded-full border border-admin-border/70 bg-admin-bg/40 px-2.5 py-1 text-[11px] font-medium text-admin-text-dim transition-colors hover:border-admin-primary/40 hover:text-admin-primary"
                >
                  {s}
                </button>
              ))}
            </div>

            <WizardField
              label={t("specialists.wizard.bio")}
              hint={t("specialists.wizard.hint.bio")}
              optional
              optionalLabel={t("specialists.wizard.optional")}
            >
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder={t("specialists.wizard.ph.bio")}
                className={`${inputFieldClass} min-h-[120px] resize-y`}
                rows={4}
              />
              <p className="mt-1 text-right font-mono text-[10px] text-admin-text-muted">
                {bio.trim().length}/400
              </p>
            </WizardField>

            <WizardField
              label={t("specialists.wizard.tags")}
              hint={t("specialists.wizard.hint.tags")}
              optional
              optionalLabel={t("specialists.wizard.optional")}
            >
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder={t("specialists.wizard.ph.tags")}
                className={inputFieldClass}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {suggestedTagsForSpecialty(specialty || tagsText)
                  .filter((tag) => {
                    const current = tagsText
                      .split(",")
                      .map((x) => x.trim().toLowerCase())
                      .filter(Boolean);
                    return !current.includes(tag.toLowerCase());
                  })
                  .map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setTagsText((prev) =>
                          prev.trim() ? `${prev.replace(/,\s*$/, "")}, ${tag}` : tag,
                        )
                      }
                      className="rounded-full border border-admin-primary/30 bg-admin-primary/10 px-2.5 py-1 text-[11px] font-semibold text-admin-primary hover:bg-admin-primary/20"
                    >
                      + {tag}
                    </button>
                  ))}
              </div>
            </WizardField>
          </FormSection>

          <FormSection
            title={t("specialists.wizard.section.listing")}
            description={t("specialists.wizard.section.listingDesc")}
            icon="◎"
            forceOpen={isPage}
          >
            <WizardToggleRow
              checked={isActive}
              onChange={setIsActive}
              title={
                isActive
                  ? t("specialists.wizard.listedOn")
                  : t("specialists.wizard.listedOff")
              }
              description={t("specialists.wizard.listedDesc")}
            />
            <WizardField
              label={t("specialists.editor.promotionOrder")}
              hint={t("specialists.wizard.hint.order")}
              optional
              optionalLabel={t("specialists.wizard.optional")}
            >
              <input
                type="number"
                value={order}
                onChange={(e) => setOrder(e.target.value === "" ? 0 : Number(e.target.value))}
                placeholder="0"
                className={`${inputFieldClass} max-w-[10rem]`}
              />
            </WizardField>
            <WizardField
              label={t("specialists.wizard.categories")}
              required
              hint={t("specialists.wizard.hint.categories")}
            >
              {categories.length === 0 ? (
                <WizardHintBanner tone="warning">
                  {t("specialists.wizard.warn.noCategories")}
                </WizardHintBanner>
              ) : (
                <ChipToggleGroup
                  variant="dense"
                  options={categoryOptions}
                  selected={selectedIds}
                  onChange={setSelectedIds}
                  selectedLabel={t("specialists.wizard.selected")}
                  clearLabel={t("specialists.wizard.clear")}
                />
              )}
            </WizardField>
            {suggestedCategoryIds.length > 0 &&
            suggestedCategoryIds.some((id) => !selectedIds.includes(id)) ? (
              <div className="rounded-xl border border-admin-primary/25 bg-admin-primary/8 px-3 py-2">
                <p className="mb-2 text-[11px] font-semibold text-admin-text">
                  {t("specialists.wizard.suggestCategories")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestedCategoryIds
                    .filter((id) => !selectedIds.includes(id))
                    .map((id) => {
                      const cat = categories.find((c) => c._id === id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSelectedIds((prev) => [...prev, id])}
                          className="rounded-full border border-admin-primary/40 px-2.5 py-1 text-[11px] font-semibold text-admin-primary hover:bg-admin-primary/15"
                        >
                          + {cat?.title?.en || id}
                        </button>
                      );
                    })}
                </div>
              </div>
            ) : null}
          </FormSection>

          <FormSection
            title={t("specialists.editor.countries")}
            description={t("specialists.wizard.desc.countries")}
            icon="🌍"
            forceOpen={isPage}
          >
            <WizardField
              label={t("specialists.wizard.countriesField")}
              hint={t("specialists.wizard.hint.countriesField")}
            >
              <ChipToggleGroup
                variant="flags"
                options={countryOptions}
                selected={selectedCountries}
                onChange={setSelectedCountries}
                searchable
                searchPlaceholder={t("specialists.wizard.ph.searchCountry")}
                emptyLabel={t("specialists.wizard.emptyCountries")}
                presets={COUNTRY_PRESETS}
                selectedLabel={t("specialists.wizard.selected")}
                clearLabel={t("specialists.wizard.clear")}
              />
            </WizardField>
            {selectedCountries.length === 0 ? (
              <WizardHintBanner tone="warning">
                {t("specialists.wizard.warn.noCountries")}
              </WizardHintBanner>
            ) : null}
          </FormSection>

          <FormSection
            title={t("specialists.editor.languages")}
            description={t("specialists.wizard.desc.languages")}
            icon="🗣"
            forceOpen={isPage}
          >
            <ChipToggleGroup
              variant="dense"
              options={languageOptions}
              selected={selectedLanguages}
              onChange={setSelectedLanguages}
              searchable
              searchPlaceholder={t("specialists.wizard.ph.searchLanguage")}
              emptyLabel={t("specialists.wizard.emptyLanguages")}
              presets={LANGUAGE_PRESETS}
              selectedLabel={t("specialists.wizard.selected")}
              clearLabel={t("specialists.wizard.clear")}
            />
          </FormSection>

          <FormSection
            title={t("specialists.editor.externalLinks")}
            description={t("specialists.wizard.desc.links")}
            icon="🔗"
            forceOpen={isPage}
            defaultOpen={false}
          >
            <WizardField
              label={t("specialists.wizard.portfolio")}
              hint={t("specialists.wizard.hint.portfolio")}
              optional
              optionalLabel={t("specialists.wizard.optional")}
            >
              <input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://"
                className={inputFieldClass}
              />
            </WizardField>
            <WizardField
              label={t("specialists.editor.bookingLink")}
              hint={t("specialists.wizard.hint.bookingLink")}
              optional
              optionalLabel={t("specialists.wizard.optional")}
            >
              <input
                value={booking}
                onChange={(e) => setBooking(e.target.value)}
                placeholder="https://wa.me/… or Calendly"
                className={inputFieldClass}
              />
            </WizardField>
          </FormSection>
        </div>
      ) : null}

      {step === "service" ? (
        <div className="space-y-4">
          {!pricedServiceReady ? (
            <WizardHintBanner tone="warning">
              {marketplaceOn ? t("specialists.wizard.warn.service") : t("specialists.wizard.warn.serviceTimed")}
            </WizardHintBanner>
          ) : (
            <WizardHintBanner tone="success">
              {marketplaceOn
                ? serviceDrafts.filter((d) => d.title.trim() && Number(d.price) > 0).length > 1
                  ? t("specialists.wizard.ok.servicesMulti")
                  : t("specialists.wizard.ok.service")
                : t("specialists.wizard.ok.serviceTimed")}
            </WizardHintBanner>
          )}
          <FormSection
            title={t("specialists.editor.services")}
            description={t("specialists.wizard.desc.services")}
            icon="💶"
            forceOpen={isPage}
          >
            <div className="space-y-4">
              {serviceDrafts.map((draft, index) => {
                const draftPriced =
                  draft.title.trim().length > 0 &&
                  draft.price !== "" &&
                  Number(draft.price) > 0;
                return (
                  <div
                    key={draft.key}
                    className="rounded-xl border border-admin-border/60 bg-admin-bg/20 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-black uppercase tracking-widest text-admin-text-dim">
                        {t("specialists.wizard.serviceN", { n: index + 1 })}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateServiceDraft(draft.key, { featured: !draft.featured })
                          }
                          className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide transition-colors ${
                            draft.featured
                              ? "border-admin-primary bg-admin-primary/15 text-admin-primary"
                              : "border-admin-border text-admin-text-dim hover:border-admin-primary/40"
                          }`}
                        >
                          {draft.featured
                            ? t("specialists.wizard.featuredOn")
                            : t("specialists.wizard.featuredOff")}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeServiceDraft(draft.key)}
                          className="rounded-lg border border-admin-border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-admin-danger hover:border-admin-danger/50"
                        >
                          {t("specialists.wizard.removeService")}
                        </button>
                      </div>
                    </div>

                    <WizardField
                      label={t("specialists.wizard.serviceTitle")}
                      required
                      hint={t("specialists.wizard.hint.serviceTitle")}
                    >
                      <input
                        value={draft.title}
                        onChange={(e) =>
                          updateServiceDraft(draft.key, { title: e.target.value })
                        }
                        placeholder={t("specialists.wizard.ph.serviceTitle")}
                        className={inputFieldClass}
                      />
                    </WizardField>

                    <WizardField
                      label={t("specialists.wizard.serviceDescription")}
                      hint={t("specialists.wizard.hint.serviceDescription")}
                      optional
                      optionalLabel={t("specialists.wizard.optional")}
                    >
                      <textarea
                        value={draft.description ?? ""}
                        onChange={(e) =>
                          updateServiceDraft(draft.key, { description: e.target.value })
                        }
                        rows={2}
                        placeholder={t("specialists.wizard.ph.serviceDescription")}
                        className={`${inputFieldClass} resize-y`}
                      />
                    </WizardField>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <WizardField
                        label={t("specialists.wizard.duration")}
                        hint={t("specialists.wizard.hint.duration")}
                      >
                        <div className="flex flex-wrap gap-2">
                          {[30, 45, 60, 90].map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() =>
                                updateServiceDraft(draft.key, { duration_minutes: mins })
                              }
                              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                                draft.duration_minutes === mins
                                  ? "border-admin-primary bg-admin-primary text-admin-bg"
                                  : "border-admin-border text-admin-text-dim hover:border-admin-primary/40"
                              }`}
                            >
                              {mins}m
                            </button>
                          ))}
                        </div>
                        <input
                          type="number"
                          min={15}
                          value={draft.duration_minutes}
                          onChange={(e) =>
                            updateServiceDraft(draft.key, {
                              duration_minutes:
                                e.target.value === "" ? 60 : Number(e.target.value),
                            })
                          }
                          className={`${inputFieldClass} mt-2 max-w-[8rem]`}
                        />
                      </WizardField>
                      <WizardField
                        label={t("specialists.wizard.price")}
                        required
                        hint={t("specialists.wizard.hint.price")}
                      >
                        <div className="grid grid-cols-[1fr_7.5rem] gap-2">
                          <input
                            type="number"
                            min={0}
                            step={0.01}
                            value={draft.price}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateServiceDraft(draft.key, {
                                price: val === "" ? "" : Number(val),
                              });
                            }}
                            placeholder="80.00"
                            className={inputFieldClass}
                          />
                          <select
                            value={draft.currency}
                            onChange={(e) =>
                              updateServiceDraft(draft.key, { currency: e.target.value })
                            }
                            className={inputFieldClass}
                          >
                            {CURRENCY_OPTIONS.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </WizardField>
                    </div>

                    {draftPriced ? (
                      <div className="rounded-lg border border-admin-border/40 bg-admin-panel/30 px-3 py-2 text-sm text-admin-text">
                        <span className="text-admin-text-muted">
                          {t("specialists.wizard.preview")}:{" "}
                        </span>
                        <span className="font-semibold">
                          {draft.title} · {draft.duration_minutes}m ·{" "}
                          {draft.currency.toUpperCase()} {Number(draft.price).toFixed(2)}
                          {draft.featured ? ` · ${t("specialists.wizard.featuredOn")}` : ""}
                        </span>
                      </div>
                    ) : null}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={addServiceDraft}
                className="w-full rounded-xl border border-dashed border-admin-primary/40 bg-admin-primary/5 px-4 py-3 text-sm font-bold text-admin-primary hover:bg-admin-primary/10"
              >
                {t("specialists.wizard.addService")}
              </button>
            </div>
          </FormSection>
        </div>
      ) : null}

      {step === "portal" ? (
        <div className="space-y-4">
          <WizardHintBanner>{t("specialists.wizard.hint.portal")}</WizardHintBanner>
          <FormSection
            title={t("specialists.editor.portal")}
            description={t("specialists.wizard.desc.portal")}
            icon="📱"
            forceOpen={isPage}
          >
            {specialist?.portal_enabled ? (
              <WizardHintBanner tone="success">
                {t("specialists.wizard.portalEnabled")}
              </WizardHintBanner>
            ) : (
              <WizardHintBanner>{t("specialists.wizard.portalInviteHint")}</WizardHintBanner>
            )}
            {specialist?.invite_code ? (
              <p className="text-sm text-admin-text">
                {t("specialists.wizard.inviteCode")}:{" "}
                <code className="rounded bg-admin-bg px-2 py-0.5 font-mono text-admin-primary">
                  {specialist.invite_code}
                </code>
              </p>
            ) : null}

            <WizardField
              label={t("specialists.editor.portalEmail")}
              hint={
                specialist?.portal_enabled
                  ? t("specialists.wizard.hint.portalEmailReadonly")
                  : t("specialists.wizard.hint.portalEmail")
              }
              required={!specialist?.portal_enabled}
              optional={Boolean(specialist && !specialist.portal_enabled)}
              optionalLabel={t("specialists.wizard.optional")}
            >
              <input
                type="email"
                value={portalEmail}
                onChange={(e) => setPortalEmail(e.target.value)}
                placeholder="specialist@email.com"
                className={inputFieldClass}
                readOnly={Boolean(specialist?.portal_enabled)}
                disabled={Boolean(specialist?.portal_enabled)}
              />
            </WizardField>

            {!specialist?.portal_enabled ? (
              <>
                <WizardField
                  label={t("specialists.wizard.appLanguage")}
                  hint={t("specialists.wizard.hint.appLanguage")}
                >
                  <select
                    value={appLanguage}
                    onChange={(e) => setAppLanguage(e.target.value as AppLanguageCode)}
                    className={inputFieldClass}
                  >
                    {APP_LANGUAGE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </WizardField>

                <WizardToggleRow
                  checked={sendInviteNow}
                  onChange={setSendInviteNow}
                  title={t("specialists.wizard.sendInviteNow")}
                  description={
                    sendInviteNow
                      ? t("specialists.wizard.sendInviteNowOn")
                      : t("specialists.wizard.sendInviteNowOff")
                  }
                />
              </>
            ) : null}

          </FormSection>
          {!specialist?.portal_enabled ? (
            <p className="text-xs text-admin-text-muted">{t("specialists.wizard.skipPortalHint")}</p>
          ) : null}
          <FormSection title={t("specialists.editor.capacity")} description="" icon="👥" forceOpen={isPage}>
            <WizardToggleRow
              checked={fullClientAccess}
              onChange={setFullClientAccess}
              title={t("specialists.editor.fullClientAccess")}
              description={t("specialists.editor.fullClientAccess")}
            />
            <WizardField label={t("specialists.editor.monthlyClientLimit")}>
              <input
                type="number"
                min={0}
                value={monthlyClientLimit}
                onChange={(e) => setMonthlyClientLimit(e.target.value === "" ? "" : Number(e.target.value))}
                className={inputFieldClass}
              />
            </WizardField>
          </FormSection>
        </div>
      ) : null}
    </>
  );

  // ── Create: one screen (account + name). Profile opens on edit after save. ──
  if (isCreate) {
    const canCreate = Boolean(name.trim() && portalEmail.trim());
    const createFooter = (
      <div className={`flex gap-2 ${isPage ? "w-full max-w-xl" : ""}`}>
        {isPage ? (
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl border border-admin-border bg-admin-bg/40 px-4 py-3 text-sm font-bold text-admin-text-dim hover:text-admin-text disabled:opacity-50"
          >
            {t("common.cancel")}
          </button>
        ) : null}
        <button
          type="button"
          disabled={isSubmitting || !canCreate}
          onClick={handleSave}
          className="flex-1 rounded-xl bg-admin-primary py-3 text-sm font-black uppercase tracking-widest text-white transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? t("drawer.saving") : t("specialists.wizard.createAccount")}
        </button>
      </div>
    );

    const createBody = (
      <div className="space-y-4">
        <WizardHintBanner>{t("specialists.wizard.hint.createAccount")}</WizardHintBanner>

        <FormSection
          title={t("specialists.wizard.section.account")}
          description={t("specialists.wizard.section.accountDesc")}
          icon="🔑"
          forceOpen={isPage}
        >
          <WizardField
            label={t("specialists.editor.portalEmail")}
            hint={t("specialists.wizard.hint.portalEmail")}
            required
          >
            <input
              type="email"
              value={portalEmail}
              onChange={(e) => setPortalEmail(e.target.value)}
              placeholder="specialist@email.com"
              className={inputFieldClass}
              autoFocus
            />
          </WizardField>

          <WizardField
            label={t("specialists.editor.fullName")}
            hint={t("specialists.wizard.hint.name")}
            required
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("specialists.wizard.ph.name")}
              className={inputFieldClass}
            />
          </WizardField>

          <div className="grid gap-4 sm:grid-cols-2">
            <WizardField
              label={t("specialists.wizard.appLanguage")}
              hint={t("specialists.wizard.hint.appLanguage")}
            >
              <select
                value={appLanguage}
                onChange={(e) => setAppLanguage(e.target.value as AppLanguageCode)}
                className={inputFieldClass}
              >
                {APP_LANGUAGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </WizardField>
            <WizardField
              label={t("specialists.editor.specialty")}
              hint={t("specialists.wizard.hint.specialty")}
              optional
              optionalLabel={t("specialists.wizard.optional")}
            >
              <input
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder={t("specialists.wizard.ph.specialty")}
                className={inputFieldClass}
                list="specialty-suggestions-create"
              />
              <datalist id="specialty-suggestions-create">
                {SPECIALTY_SUGGESTIONS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </WizardField>
          </div>

          <WizardToggleRow
            checked={sendInviteNow}
            onChange={setSendInviteNow}
            title={t("specialists.wizard.sendInviteNow")}
            description={
              sendInviteNow
                ? t("specialists.wizard.sendInviteNowOn")
                : t("specialists.wizard.sendInviteNowOff")
            }
          />

          <WizardField
            label={t("specialists.editor.referralCode")}
            hint={t("specialists.wizard.hint.referralOnCreate")}
            optional
            optionalLabel={t("specialists.wizard.optional")}
          >
            <input
              value={applyReferralCode}
              onChange={(e) => setApplyReferralCode(e.target.value.toUpperCase())}
              placeholder="GZ12345678"
              className={inputFieldClass}
            />
          </WizardField>
        </FormSection>

        <p className="text-xs leading-relaxed text-admin-text-muted">
          {t("specialists.wizard.createThenProfileHint")}
        </p>
      </div>
    );

    if (isPage) {
      return (
        <div className="mx-auto w-full max-w-xl space-y-4">
          <div className="rounded-2xl border border-admin-border/45 bg-gradient-to-b from-admin-panel/40 to-admin-panel/20 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] sm:p-6">
            {createBody}
          </div>
          <div className="sticky bottom-0 z-10 rounded-xl border border-admin-border/40 bg-admin-bg/92 px-3 py-3 shadow-lg backdrop-blur-md sm:px-4">
            {createFooter}
          </div>
        </div>
      );
    }

    return (
      <AdminDrawerShell
        isOpen
        title={t("specialists.editor.newTitle")}
        subtitle={t("specialists.wizard.createAccountSubtitle")}
        onClose={onClose}
        isSubmitting={isSubmitting}
        footer={createFooter}
        panelClassName="max-w-2xl sm:max-w-xl md:max-w-2xl"
      >
        {createBody}
      </AdminDrawerShell>
    );
  }

  if (isPage) {
    return (
      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <p className="text-[11px] font-black uppercase tracking-widest text-admin-text-muted">
            {t("specialists.wizard.stepsLabel")}
          </p>
          <nav className="space-y-1 rounded-2xl border border-admin-border/50 bg-admin-panel/40 p-2">
            {WIZARD_STEPS.map((id, i) => {
              const active = step === id;
              const done = i < stepIndex;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStep(id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                    active
                      ? "bg-admin-primary text-admin-bg font-semibold"
                      : done
                        ? "text-admin-text hover:bg-admin-bg/50"
                        : "text-admin-text-dim hover:bg-admin-bg/40 hover:text-admin-text"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      active
                        ? "bg-admin-bg/20 text-admin-bg"
                        : done
                          ? "bg-admin-primary/20 text-admin-primary"
                          : "bg-admin-bg/60 text-admin-text-muted"
                    }`}
                  >
                    {done && !active ? "✓" : i + 1}
                  </span>
                  {t(`specialists.wizard.step.${id}`)}
                </button>
              );
            })}
          </nav>
          <div className="rounded-xl border border-admin-border/40 bg-admin-bg/20 px-3 py-2 text-[11px] text-admin-text-muted">
            {t("specialists.wizard.stepOf", {
              n: stepIndex + 1,
              total: WIZARD_STEPS.length,
            })}
          </div>
        </aside>

        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-admin-border/45 bg-gradient-to-b from-admin-panel/40 to-admin-panel/20 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] sm:p-6">
            {formBody}
          </div>
          <div className="sticky bottom-0 z-10 rounded-xl border border-admin-border/40 bg-admin-bg/92 px-3 py-3 shadow-lg backdrop-blur-md sm:px-4">
            {footer}
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminDrawerShell
      isOpen
      title={specialist ? t("specialists.editor.editTitle") : t("specialists.editor.newTitle")}
      subtitle={
        specialist
          ? specialist.name
          : t("specialists.wizard.stepOf", {
              n: stepIndex + 1,
              total: WIZARD_STEPS.length,
            })
      }
      onClose={onClose}
      isSubmitting={isSubmitting}
      footer={footer}
      panelClassName="max-w-2xl sm:max-w-xl md:max-w-2xl"
    >
      {formBody}
    </AdminDrawerShell>
  );
};
