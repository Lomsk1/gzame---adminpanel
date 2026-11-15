import type { LoaderFunctionArgs } from "react-router";
import axiosAuth from "../../helper/axios";

export type DeviRuntimePreset = "quality" | "balanced" | "fast";
export type DeviSpecialistsMode = "on_ask" | "always" | "off";
export type DeviModeRouterMode = "ambiguous_only" | "always" | "off";

export type DeviRuntimeConfigValues = {
  preset: DeviRuntimePreset;
  historyTalk: number;
  historyAction: number;
  lifeMapCheckIns: number;
  lifeMapNoteChars: number;
  memoryTopK: number;
  memoryInject: number;
  memorySnippetChars: number;
  wikiEnabled: boolean;
  wikiTopK: number;
  wikiBodyChars: number;
  specialistsMode: DeviSpecialistsMode;
  modeRouterMode: DeviModeRouterMode;
  ragCacheTtlSec: number;
  includePlannerEveryTurn: boolean;
  includeLearningProfile: boolean;
  includeBehavioralSummary: boolean;
  maxOutputTokens: number;
  behavioralProfilingEnabled: boolean;
  behavioralInjectEnabled: boolean;
  behavioralBufferSize: number;
  behavioralMinSamples: number;
  behavioralAnomalyK: number;
};

export type DeviRuntimeClamp = { min: number; max: number };

export type DeviRuntimePresetMeta = {
  key: DeviRuntimePreset;
  label: string;
  description: string;
  values: DeviRuntimeConfigValues;
};

export type DeviRuntimePayload = {
  config: DeviRuntimeConfigValues;
  presets: DeviRuntimePresetMeta[];
  clamps: Record<string, DeviRuntimeClamp>;
  updatedAt: string;
  updatedBy: string | null;
  note: string;
};

export const deviRuntimePageLoader = async (_args: LoaderFunctionArgs) => {
  const res = await axiosAuth
    .get<{ status?: string; data?: DeviRuntimePayload }>("/api/v1/devi-runtime")
    .then((r) => r.data)
    .catch(() => ({ data: null }));

  return { payload: res.data ?? null };
};
