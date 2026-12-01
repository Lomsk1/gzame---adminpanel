import axiosAuth from "../../helper/axios";

export type AiOpsSignal = {
  id: string;
  status: "pass" | "warn" | "fail";
  label: string;
  detail: string;
  meta?: Record<string, unknown>;
};

export type AiUsageTotals = {
  calls: number;
  failures: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
  avgLatencyMs: number;
  users: number;
};

export type AiUsageSummary = {
  days: number;
  totals: AiUsageTotals;
  byFeature: { _id: string; calls: number; failures: number; totalTokens: number; costUsd: number; avgLatencyMs: number }[];
  byModel: { _id: string; calls: number; failures: number; totalTokens: number; costUsd: number; price: { input: number; output: number } }[];
  daily: { date: string; calls: number; failures: number; totalTokens: number; costUsd: number }[];
  topUsers: { _id: string; calls: number; totalTokens: number; costUsd: number; nickname?: string; email?: string }[];
  pricing: { prefix: string; input: number; output: number }[];
};

export type AiPricingCard = {
  note: string;
  provider: string;
  rates: { prefix: string; input: number; output: number }[];
  defaultPrice: { input: number; output: number };
  liveModels: {
    role: string;
    model: string;
    price: { input: number; output: number };
    pricingPrefix: string | null;
    unpriced: boolean;
  }[];
};

export type AiUsageUserRow = {
  _id: string;
  calls: number;
  failures: number;
  totalTokens: number;
  costUsd: number;
  nickname?: string;
  email?: string;
};

export type AiUsageUsersPage = {
  days: number;
  total: number;
  limit: number;
  offset: number;
  items: AiUsageUserRow[];
  platform: { costUsd: number; calls: number; users: number };
};

export type AiSimulateResult = {
  disclaimer: string;
  provider: string;
  assumptions: Record<string, unknown>;
  totalMessages: number;
  breakdown: { role: string; model: string; calls: number; costUsd: number }[];
  totalUsd: number;
  perUserUsd: number;
  perDayUsd: number;
};

export type AiUserDetail = {
  days: number;
  user: { _id: string; nickname?: string; email?: string };
  totals: Omit<AiUsageTotals, "users">;
  byFeature: { _id: string; calls: number; failures: number; totalTokens: number; costUsd: number }[];
  byModel: { _id: string; calls: number; totalTokens: number; costUsd: number; price: { input: number; output: number }; unpriced: boolean }[];
  daily: { date: string; calls: number; costUsd: number }[];
};

export async function aiExpensesLoader() {
  try {
    const [summaryRes, pricingRes] = await Promise.all([
      axiosAuth.get<{ status: string; data: AiUsageSummary }>("/api/v1/stats/ai-usage?days=7"),
      axiosAuth.get<{ status: string; data: AiPricingCard }>("/api/v1/stats/ai-usage/pricing"),
    ]);
    return {
      summary: summaryRes.data.data,
      pricing: pricingRes.data.data,
      error: null as string | null,
    };
  } catch {
    return {
      summary: null as AiUsageSummary | null,
      pricing: null as AiPricingCard | null,
      error: "Could not load AI expenses. Is the server running?",
    };
  }
}
