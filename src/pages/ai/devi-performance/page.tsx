import { format } from "date-fns";
import {
  BookOpen,
  ChevronDown,
  Gauge,
  Lightbulb,
  Save,
  Sparkles,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import { toast } from "sonner";
import {
  AdminButton,
  AdminCheckbox,
  AdminInput,
  AdminPageHeader,
  AdminPageShell,
  AdminSection,
  AdminSelect,
} from "../../../components/admin";
import axiosAuth from "../../../helper/axios";
import type {
  DeviModeRouterMode,
  DeviRuntimeConfigValues,
  DeviRuntimePayload,
  DeviRuntimePreset,
  DeviSpecialistsMode,
} from "../../../features/devi-runtime/devi-runtime.loaders";
import { useAdminT } from "../../../store/locale/locale";

type TFn = ReturnType<typeof useAdminT>["t"];

const NUMBER_FIELDS: Array<{
  key: keyof DeviRuntimeConfigValues;
  labelKey: Parameters<TFn>[0];
  hintKey: Parameters<TFn>[0];
}> = [
  {
    key: "historyTalk",
    labelKey: "deviRuntime.fields.historyTalk",
    hintKey: "deviRuntime.hints.historyTalk",
  },
  {
    key: "historyAction",
    labelKey: "deviRuntime.fields.historyAction",
    hintKey: "deviRuntime.hints.historyAction",
  },
  {
    key: "lifeMapCheckIns",
    labelKey: "deviRuntime.fields.lifeMapCheckIns",
    hintKey: "deviRuntime.hints.lifeMapCheckIns",
  },
  {
    key: "lifeMapNoteChars",
    labelKey: "deviRuntime.fields.lifeMapNoteChars",
    hintKey: "deviRuntime.hints.lifeMapNoteChars",
  },
  {
    key: "memoryTopK",
    labelKey: "deviRuntime.fields.memoryTopK",
    hintKey: "deviRuntime.hints.memoryTopK",
  },
  {
    key: "memoryInject",
    labelKey: "deviRuntime.fields.memoryInject",
    hintKey: "deviRuntime.hints.memoryInject",
  },
  {
    key: "memorySnippetChars",
    labelKey: "deviRuntime.fields.memorySnippetChars",
    hintKey: "deviRuntime.hints.memorySnippetChars",
  },
  {
    key: "wikiTopK",
    labelKey: "deviRuntime.fields.wikiTopK",
    hintKey: "deviRuntime.hints.wikiTopK",
  },
  {
    key: "wikiBodyChars",
    labelKey: "deviRuntime.fields.wikiBodyChars",
    hintKey: "deviRuntime.hints.wikiBodyChars",
  },
  {
    key: "ragCacheTtlSec",
    labelKey: "deviRuntime.fields.ragCacheTtlSec",
    hintKey: "deviRuntime.hints.ragCacheTtlSec",
  },
  {
    key: "maxOutputTokens",
    labelKey: "deviRuntime.fields.maxOutputTokens",
    hintKey: "deviRuntime.hints.maxOutputTokens",
  },
];

const BOOL_FIELDS: Array<{
  key: keyof DeviRuntimeConfigValues;
  labelKey: Parameters<TFn>[0];
  descKey: Parameters<TFn>[0];
}> = [
  {
    key: "wikiEnabled",
    labelKey: "deviRuntime.fields.wikiEnabled",
    descKey: "deviRuntime.boolDesc.wikiEnabled",
  },
  {
    key: "includePlannerEveryTurn",
    labelKey: "deviRuntime.fields.includePlannerEveryTurn",
    descKey: "deviRuntime.boolDesc.includePlannerEveryTurn",
  },
  {
    key: "includeLearningProfile",
    labelKey: "deviRuntime.fields.includeLearningProfile",
    descKey: "deviRuntime.boolDesc.includeLearningProfile",
  },
  {
    key: "includeBehavioralSummary",
    labelKey: "deviRuntime.fields.includeBehavioralSummary",
    descKey: "deviRuntime.boolDesc.includeBehavioralSummary",
  },
];

const GUIDE_TOPICS: Array<{
  id: string;
  titleKey: Parameters<TFn>[0];
  bodyKey: Parameters<TFn>[0];
  tipKey: Parameters<TFn>[0];
}> = [
  {
    id: "overview",
    titleKey: "deviRuntime.guide.overviewTitle",
    bodyKey: "deviRuntime.guide.overviewBody",
    tipKey: "deviRuntime.guide.overviewTip",
  },
  {
    id: "presets",
    titleKey: "deviRuntime.guide.presetsTitle",
    bodyKey: "deviRuntime.guide.presetsBody",
    tipKey: "deviRuntime.guide.presetsTip",
  },
  {
    id: "history",
    titleKey: "deviRuntime.guide.historyTitle",
    bodyKey: "deviRuntime.guide.historyBody",
    tipKey: "deviRuntime.guide.historyTip",
  },
  {
    id: "lifemap",
    titleKey: "deviRuntime.guide.lifeMapTitle",
    bodyKey: "deviRuntime.guide.lifeMapBody",
    tipKey: "deviRuntime.guide.lifeMapTip",
  },
  {
    id: "memory",
    titleKey: "deviRuntime.guide.memoryTitle",
    bodyKey: "deviRuntime.guide.memoryBody",
    tipKey: "deviRuntime.guide.memoryTip",
  },
  {
    id: "wiki",
    titleKey: "deviRuntime.guide.wikiTitle",
    bodyKey: "deviRuntime.guide.wikiBody",
    tipKey: "deviRuntime.guide.wikiTip",
  },
  {
    id: "router",
    titleKey: "deviRuntime.guide.routerTitle",
    bodyKey: "deviRuntime.guide.routerBody",
    tipKey: "deviRuntime.guide.routerTip",
  },
  {
    id: "specialists",
    titleKey: "deviRuntime.guide.specialistsTitle",
    bodyKey: "deviRuntime.guide.specialistsBody",
    tipKey: "deviRuntime.guide.specialistsTip",
  },
  {
    id: "output",
    titleKey: "deviRuntime.guide.outputTitle",
    bodyKey: "deviRuntime.guide.outputBody",
    tipKey: "deviRuntime.guide.outputTip",
  },
];

const SUGGESTIONS: Array<{
  titleKey: Parameters<TFn>[0];
  bodyKey: Parameters<TFn>[0];
  preset?: DeviRuntimePreset;
}> = [
  {
    titleKey: "deviRuntime.suggest.normalTitle",
    bodyKey: "deviRuntime.suggest.normalBody",
    preset: "balanced",
  },
  {
    titleKey: "deviRuntime.suggest.slowTitle",
    bodyKey: "deviRuntime.suggest.slowBody",
    preset: "fast",
  },
  {
    titleKey: "deviRuntime.suggest.qualityTitle",
    bodyKey: "deviRuntime.suggest.qualityBody",
    preset: "quality",
  },
  {
    titleKey: "deviRuntime.suggest.launchTitle",
    bodyKey: "deviRuntime.suggest.launchBody",
    preset: "fast",
  },
];

function GuideAccordion({ t }: { t: TFn }) {
  const [openId, setOpenId] = useState<string>("overview");

  return (
    <div className="space-y-2">
      {GUIDE_TOPICS.map((topic) => {
        const open = openId === topic.id;
        return (
          <div
            key={topic.id}
            className={`overflow-hidden rounded-xl border transition ${
              open
                ? "border-admin-primary/40 bg-admin-primary/5"
                : "border-admin-border/60 bg-admin-panel/30"
            }`}
          >
            <button
              type="button"
              onClick={() => setOpenId(open ? "" : topic.id)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
            >
              <span className="text-sm font-semibold text-admin-text">
                {t(topic.titleKey)}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-admin-text-dim transition ${
                  open ? "rotate-180 text-admin-primary" : ""
                }`}
              />
            </button>
            {open ? (
              <div className="space-y-3 border-t border-admin-border/40 px-4 py-3">
                <p className="text-sm leading-relaxed text-admin-text-dim">
                  {t(topic.bodyKey)}
                </p>
                <div className="flex gap-2 rounded-lg border border-admin-accent/25 bg-admin-accent/10 px-3 py-2.5">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-admin-accent" />
                  <p className="text-xs leading-relaxed text-admin-text">
                    {t(topic.tipKey)}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export default function DeviPerformancePage() {
  const { t } = useAdminT();
  const { payload } = useLoaderData() as { payload: DeviRuntimePayload | null };
  const revalidator = useRevalidator();

  const [form, setForm] = useState<DeviRuntimeConfigValues | null>(
    payload?.config ?? null,
  );
  const [note, setNote] = useState(payload?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState<DeviRuntimePreset | null>(null);

  useEffect(() => {
    if (payload?.config) setForm(payload.config);
    setNote(payload?.note ?? "");
  }, [payload]);

  const clamps = payload?.clamps ?? {};
  const presets = payload?.presets ?? [];

  const dirty = useMemo(() => {
    if (!form || !payload?.config) return false;
    return (
      JSON.stringify(form) !== JSON.stringify(payload.config) ||
      note !== (payload.note ?? "")
    );
  }, [form, note, payload]);

  const setNumber = (key: keyof DeviRuntimeConfigValues, raw: string) => {
    if (!form) return;
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n)) return;
    setForm({ ...form, [key]: n });
  };

  const applyPreset = async (preset: DeviRuntimePreset) => {
    setApplying(preset);
    try {
      await axiosAuth.post(`/api/v1/devi-runtime/preset/${preset}`);
      toast.success(t("deviRuntime.presetApplied"));
      revalidator.revalidate();
    } catch {
      toast.error(t("deviRuntime.presetFailed"));
    } finally {
      setApplying(null);
    }
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      await axiosAuth.patch("/api/v1/devi-runtime", { ...form, note });
      toast.success(t("deviRuntime.saved"));
      revalidator.revalidate();
    } catch {
      toast.error(t("deviRuntime.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  if (!form || !payload) {
    return (
      <AdminPageShell maxWidthClass="max-w-4xl">
        <AdminPageHeader
          title={t("pages.deviRuntime.title")}
          icon={<Gauge className="h-5 w-5 text-admin-primary" />}
        />
        <AdminSection tone="amber">
          <p className="text-sm text-admin-error">{t("deviRuntime.loadFailed")}</p>
        </AdminSection>
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell maxWidthClass="max-w-6xl" className="space-y-6">
      <AdminPageHeader
        title={t("pages.deviRuntime.title")}
        icon={<Gauge className="h-5 w-5 text-admin-primary" />}
      />
      <p className="max-w-3xl -mt-2 text-sm text-admin-text-dim">
        {t("deviRuntime.pageDesc")}
      </p>

      <div className="grid gap-6 xl:grid-cols-12 xl:items-start">
        <div className="space-y-6 xl:col-span-7">
          <AdminSection
            title={t("deviRuntime.presetsTitle")}
            description={t("deviRuntime.presetsDesc")}
            headerRight={<Zap className="h-4 w-4 text-admin-accent" />}
          >
            <div className="grid gap-3 sm:grid-cols-3">
              {presets.map((p) => {
                const active = form.preset === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    disabled={applying !== null}
                    onClick={() => applyPreset(p.key)}
                    className={`rounded-xl border p-4 text-left transition ${
                      active
                        ? "border-admin-primary bg-admin-primary/10 shadow-[0_0_0_1px_rgba(var(--admin-primary-rgb),0.2)]"
                        : "border-admin-border/70 bg-admin-panel/40 hover:border-admin-primary/40"
                    }`}
                  >
                    <p className="text-sm font-bold text-admin-text">{p.label}</p>
                    <p className="mt-1 text-xs leading-relaxed text-admin-text-dim">
                      {p.key === "quality"
                        ? t("deviRuntime.presetDesc.quality")
                        : p.key === "fast"
                          ? t("deviRuntime.presetDesc.fast")
                          : t("deviRuntime.presetDesc.balanced")}
                    </p>
                    {applying === p.key ? (
                      <p className="mt-2 text-[11px] text-admin-primary">
                        {t("deviRuntime.applying")}
                      </p>
                    ) : active ? (
                      <p className="mt-2 text-[11px] font-semibold text-admin-primary">
                        {t("deviRuntime.activePreset")}
                      </p>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </AdminSection>

          <AdminSection
            title={t("deviRuntime.knobsTitle")}
            description={t("deviRuntime.knobsDesc")}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {NUMBER_FIELDS.map((field) => {
                const clamp = clamps[field.key as string];
                const value = form[field.key] as number;
                return (
                  <AdminInput
                    key={field.key}
                    type="number"
                    label={t(field.labelKey)}
                    hint={
                      clamp
                        ? `${t(field.hintKey)} (${clamp.min}–${clamp.max})`
                        : t(field.hintKey)
                    }
                    value={value}
                    min={clamp?.min}
                    max={clamp?.max}
                    onChange={(e) => setNumber(field.key, e.target.value)}
                    className="no-spinner"
                  />
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 pt-1">
              {BOOL_FIELDS.map((field) => (
                <AdminCheckbox
                  key={field.key}
                  checked={Boolean(form[field.key])}
                  onChange={(next) => setForm({ ...form, [field.key]: next })}
                  label={t(field.labelKey)}
                  description={t(field.descKey)}
                />
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 pt-1">
              <AdminSelect
                label={t("deviRuntime.fields.specialistsMode")}
                hint={t("deviRuntime.hints.specialistsMode")}
                value={form.specialistsMode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    specialistsMode: e.target.value as DeviSpecialistsMode,
                  })
                }
              >
                <option value="on_ask">{t("deviRuntime.specialists.on_ask")}</option>
                <option value="always">{t("deviRuntime.specialists.always")}</option>
                <option value="off">{t("deviRuntime.specialists.off")}</option>
              </AdminSelect>

              <AdminSelect
                label={t("deviRuntime.fields.modeRouterMode")}
                hint={t("deviRuntime.hints.modeRouterMode")}
                value={form.modeRouterMode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    modeRouterMode: e.target.value as DeviModeRouterMode,
                  })
                }
              >
                <option value="ambiguous_only">
                  {t("deviRuntime.router.ambiguous_only")}
                </option>
                <option value="always">{t("deviRuntime.router.always")}</option>
                <option value="off">{t("deviRuntime.router.off")}</option>
              </AdminSelect>
            </div>

            <AdminInput
              label={t("deviRuntime.note")}
              hint={t("deviRuntime.noteHint")}
              value={note}
              maxLength={500}
              placeholder={t("deviRuntime.notePlaceholder")}
              onChange={(e) => setNote(e.target.value)}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-border/50 pt-4">
              <p className="text-xs text-admin-text-dim">
                {payload.updatedAt
                  ? t("deviRuntime.lastUpdated", {
                      date: format(
                        new Date(payload.updatedAt),
                        "dd MMM yyyy HH:mm",
                      ),
                    })
                  : t("deviRuntime.neverSaved")}
              </p>
              <AdminButton
                type="button"
                onClick={save}
                isLoading={saving}
                disabled={!dirty || saving}
              >
                <Save className="h-4 w-4" />
                {t("deviRuntime.save")}
              </AdminButton>
            </div>
          </AdminSection>
        </div>

        <div className="space-y-6 xl:col-span-5 xl:sticky xl:top-4">
          <AdminSection
            tone="info"
            title={t("deviRuntime.guide.title")}
            description={t("deviRuntime.guide.subtitle")}
            headerRight={<BookOpen className="h-4 w-4 text-admin-info" />}
          >
            <GuideAccordion t={t} />
          </AdminSection>

          <AdminSection
            tone="emerald"
            title={t("deviRuntime.suggest.title")}
            description={t("deviRuntime.suggest.subtitle")}
            headerRight={<Sparkles className="h-4 w-4 text-admin-success" />}
          >
            <div className="space-y-3">
              {SUGGESTIONS.map((s) => (
                <div
                  key={s.titleKey}
                  className="rounded-xl border border-admin-border/50 bg-admin-panel/40 p-3.5"
                >
                  <p className="text-sm font-semibold text-admin-text">
                    {t(s.titleKey)}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-admin-text-dim">
                    {t(s.bodyKey)}
                  </p>
                  {s.preset ? (
                    <div className="mt-3">
                      <AdminButton
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={applying !== null}
                        onClick={() => applyPreset(s.preset!)}
                      >
                        {t("deviRuntime.suggest.applyPreset", {
                          preset:
                            s.preset.charAt(0).toUpperCase() +
                            s.preset.slice(1),
                        })}
                      </AdminButton>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </AdminSection>
        </div>
      </div>
    </AdminPageShell>
  );
}
