import axiosAuth from "../../helper/axios";

export type AiCostStats = {
  periodDays: number;
  embeddings: {
    totalCalls: number;
    totalChars: number;
    totalBatchItems: number;
    /** Estimated USD from ai-usage embedding feature (preferred). */
    costUsd?: number;
    note?: string;
  };
  memoriesIndexedByKind: { _id: string; count: number }[];
  totalActiveMemories: number;
  memoriesCreatedInPeriod?: number;
};

export async function aiMemoryLoader() {
  try {
    const [costsRes, usageRes] = await Promise.all([
      axiosAuth.get<{ status: string; data: AiCostStats }>("/api/v1/stats/ai-costs?days=30"),
      axiosAuth.get<{
        status: string;
        data: {
          days: number;
          byFeature: { _id: string; calls: number; costUsd: number; totalTokens: number }[];
        };
      }>("/api/v1/stats/ai-usage?days=30"),
    ]);
    const stats = costsRes.data.data;
    const embed = usageRes.data.data.byFeature.find((f) => f._id === "embedding");
    const wikiTest = usageRes.data.data.byFeature.find((f) => f._id === "wiki_rag_test");
    const embedCalls = (embed?.calls ?? 0) + (wikiTest?.calls ?? 0);
    const embedCost = (embed?.costUsd ?? 0) + (wikiTest?.costUsd ?? 0);
    const embedTokens = (embed?.totalTokens ?? 0) + (wikiTest?.totalTokens ?? 0);
    return {
      stats: {
        ...stats,
        embeddings: {
          ...stats.embeddings,
          totalCalls: embedCalls || stats.embeddings.totalCalls,
          totalChars: embedTokens ? embedTokens * 4 : stats.embeddings.totalChars,
          costUsd: embedCost,
          note:
            embedCalls > 0
              ? "From AiUsageLog (embedding + wiki_rag_test)"
              : stats.embeddings.note ??
                "Legacy ai-costs proxy; use AI Expenses for USD.",
        },
      },
      error: null as string | null,
    };
  } catch {
    return {
      stats: null as AiCostStats | null,
      error: "Could not load AI memory stats. Is the server running?",
    };
  }
}
