import { Link } from "react-router";
import { useLoaderData } from "react-router";
import {
  Brain,
  BookOpen,
  Sparkles,
  ScrollText,
  Network,
  Activity,
  Settings2,
  ArrowRight,
  GitBranch,
  Clock,
  Wand2,
  Gauge,
  Cpu,
  Coins,
} from "lucide-react";
import { StatCard } from "../../../components/stats/stat-card";
import { GlassCard } from "../../../components/cards/card-glass";
import { ButtonComponent } from "../../../components/form/button";
import { WikiRagTester } from "../../../components/ai/wiki-rag-tester";
import type { aiOverviewLoader } from "../../../features/ai-overview/ai-overview.loaders";
import { memoryKindLabel } from "../../../i18n/domain-labels";
import { AdminPageHeader, AdminPageShell } from "../../../components/admin";
import { useAdminT } from "../../../store/locale/locale";

/** Same flow as sidebar AI nav: Devi tools together, then knowledge, then oracle/ops. */
const QUICK_LINK_KEYS = [
  { to: "/ai/expenses", titleKey: "aiOverview.quickLinks.expenses", descKey: "aiOverview.quickLinks.expensesDesc", icon: Coins },
  { to: "/ai/devi-prompt", titleKey: "aiOverview.quickLinks.deviPrompt", descKey: "aiOverview.quickLinks.deviPromptDesc", icon: Wand2 },
  { to: "/ai/devi-performance", titleKey: "aiOverview.quickLinks.deviRuntime", descKey: "aiOverview.quickLinks.deviRuntimeDesc", icon: Gauge },
  { to: "/wiki", titleKey: "aiOverview.quickLinks.wiki", descKey: "aiOverview.quickLinks.wikiDesc", icon: BookOpen },
  { to: "/ai/memory", titleKey: "aiOverview.quickLinks.memory", descKey: "aiOverview.quickLinks.memoryDesc", icon: Brain },
  { to: "/ai", titleKey: "aiOverview.quickLinks.oracle", descKey: "aiOverview.quickLinks.oracleDesc", icon: Sparkles },
  { to: "/ai/logs", titleKey: "aiOverview.quickLinks.logs", descKey: "aiOverview.quickLinks.logsDesc", icon: ScrollText },
  { to: "/system-checks", titleKey: "aiOverview.quickLinks.systemChecks", descKey: "aiOverview.quickLinks.systemChecksDesc", icon: Activity },
] as const;

function usd(v: number): string {
  if (v === 0) return "$0";
  if (v < 0.01) return `$${v.toFixed(4)}`;
  if (v < 100) return `$${v.toFixed(2)}`;
  return `$${Math.round(v).toLocaleString()}`;
}

export default function AiOverviewPage() {
  const { t } = useAdminT();
  const { overview, error } = useLoaderData<typeof aiOverviewLoader>();
  const cfg = overview?.config;
  const counts = overview?.counts;
  const costTeaser = overview?.costTeaser;
  const opsWarn = (overview?.opsSignals ?? []).filter((s) => s.status !== "pass").length;

  return (
    <AdminPageShell maxWidthClass="max-w-7xl" className="space-y-6">
      <AdminPageHeader
        title={t("pages.aiOverview.title")}
        icon={<Brain className="w-5 h-5 text-admin-primary" />}
      />

      {error ? (
        <GlassCard className="border-admin-error/30 bg-admin-error/10 text-admin-error text-sm" contentClassName="py-3">
          {error}
        </GlassCard>
      ) : null}

      {costTeaser ? (
        <Link
          to="/ai/expenses"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-admin-warning/30 bg-admin-warning/5 px-4 py-3 transition-colors hover:border-admin-warning/50"
        >
          <div>
            <p className="text-[10px] uppercase tracking-wide text-admin-text-muted">{t("aiOverview.costTeaser")}</p>
            <p className="mt-0.5 text-xl font-mono font-bold text-admin-text">{usd(costTeaser.days7CostUsd)}</p>
            <p className="text-xs text-admin-text-dim">
              {t("aiOverview.costTeaserHint", { value: usd(costTeaser.projectedMonthly) })}
            </p>
          </div>
          <div className="text-right text-xs text-admin-text-dim">
            {opsWarn > 0 ? <p className="text-admin-warning">{t("aiOverview.opsWarn", { count: opsWarn })}</p> : null}
            <ArrowRight className="ml-auto mt-1 h-4 w-4 text-admin-warning" />
          </div>
        </Link>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title={t("aiOverview.stats.wikiEntries")}
          value={String(counts?.wikiActive ?? "—")}
          trend={counts ? t("aiOverview.stats.wikiTotal", { total: counts.wikiTotal }) : undefined}
          color="bg-admin-primary"
        />
        <StatCard
          title={t("aiOverview.stats.userMemories")}
          value={String(counts?.totalMemories ?? "—")}
          trend={
            counts
              ? t("aiOverview.stats.usersCount", { count: counts.usersWithMemories })
              : undefined
          }
          color="bg-admin-success"
        />
        <StatCard
          title={t("aiOverview.stats.knowledgeEdges")}
          value={String(counts?.knowledgeEdges ?? "—")}
          color="bg-admin-accent"
        />
        <StatCard
          title={t("aiOverview.stats.biometricSnapshots")}
          value={String(counts?.biometricSnapshots ?? "—")}
          color="bg-admin-warning"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {QUICK_LINK_KEYS.map((link) => {
          const Icon = link.icon;
          return (
            <Link
              key={link.to}
              to={link.to}
              className="group rounded-xl border border-admin-border bg-admin-panel/40 p-4 transition-all hover:border-admin-primary/40 admin-nav-link"
            >
              <Icon className="mb-2 h-5 w-5 text-admin-primary" />
              <p className="text-sm font-bold text-admin-text">{t(link.titleKey)}</p>
              <p className="mt-1 text-xs text-admin-text-dim">{t(link.descKey)}</p>
              <ArrowRight className="mt-2 h-4 w-4 text-admin-primary opacity-0 transition-opacity group-hover:opacity-100" />
            </Link>
          );
        })}
      </div>

      {cfg ? (
        <GlassCard
          className={
            cfg.deviLlmProvider === "claude" && cfg.anthropicKeyConfigured === false
              ? "border-admin-warning/40"
              : undefined
          }
          contentClassName="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-admin-primary" />
              <h2 className="text-sm font-semibold text-admin-text uppercase tracking-wide">
                {t("aiOverview.deviLlm.title")}
              </h2>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${
                cfg.deviLlmProvider === "claude"
                  ? "bg-admin-primary/15 text-admin-primary"
                  : "bg-admin-bg text-admin-text-dim border border-admin-border"
              }`}
            >
              {t("aiOverview.deviLlm.provider")}: {cfg.deviLlmProvider ?? "gemini"}
            </span>
          </div>
          <p className="text-xs text-admin-text-dim">{t("aiOverview.deviLlm.hint")}</p>
          {cfg.deviLlmProvider === "claude" && cfg.anthropicKeyConfigured === false ? (
            <div className="p-3 rounded-lg bg-admin-warning/10 border border-admin-warning/30 text-sm text-admin-warning">
              {t("aiOverview.deviLlm.anthropicMissing")}
            </div>
          ) : null}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {cfg.deviLlmProvider === "claude" ? (
              <>
                <dt className="text-admin-text-dim">{t("aiOverview.deviLlm.anthropicKey")}</dt>
                <dd
                  className={
                    cfg.anthropicKeyConfigured ? "text-admin-success" : "text-admin-warning"
                  }
                >
                  {cfg.anthropicKeyConfigured
                    ? t("aiOverview.deviLlm.keyConfigured")
                    : t("aiOverview.deviLlm.keyMissing")}
                </dd>
                <dt className="text-admin-text-dim space-y-0.5">
                  <span className="block font-medium text-admin-text/90">
                    {t("aiOverview.deviLlm.mainModel")}
                  </span>
                  <span className="block text-[11px] leading-snug text-admin-text-muted">
                    {t("aiOverview.deviLlm.mainModelDesc")}
                  </span>
                </dt>
                <dd className="text-admin-text font-mono text-xs self-center">
                  {cfg.claudeMainModel ?? "—"}
                </dd>
                <dt className="text-admin-text-dim space-y-0.5">
                  <span className="block font-medium text-admin-text/90">
                    {t("aiOverview.deviLlm.hardModel")}
                  </span>
                  <span className="block text-[11px] leading-snug text-admin-text-muted">
                    {t("aiOverview.deviLlm.hardModelDesc")}
                  </span>
                </dt>
                <dd className="text-admin-text font-mono text-xs self-center">
                  {cfg.claudeHardModel ?? "—"}
                </dd>
                <dt className="text-admin-text-dim space-y-0.5">
                  <span className="block font-medium text-admin-text/90">
                    {t("aiOverview.deviLlm.sideModel")}
                  </span>
                  <span className="block text-[11px] leading-snug text-admin-text-muted">
                    {t("aiOverview.deviLlm.sideModelDesc")}
                  </span>
                </dt>
                <dd className="text-admin-text font-mono text-xs self-center">
                  {cfg.claudeSideModel ?? "—"}
                </dd>
                <dt className="text-admin-text-dim">{t("aiOverview.deviLlm.geminiFallback")}</dt>
                <dd className="text-admin-text font-mono text-xs">
                  {cfg.geminiModelChain.join(", ")}
                  {(cfg.geminiSideModelChain?.length ?? 0) > 0
                    ? ` · side: ${cfg.geminiSideModelChain!.join(", ")}`
                    : ""}
                </dd>
              </>
            ) : (
              <>
                <dt className="text-admin-text-dim space-y-0.5">
                  <span className="block font-medium text-admin-text/90">
                    {t("aiOverview.deviLlm.geminiMainChain")}
                  </span>
                  <span className="block text-[11px] leading-snug text-admin-text-muted">
                    {t("aiOverview.deviLlm.geminiMainChainDesc")}
                  </span>
                </dt>
                <dd className="text-admin-text font-mono text-xs self-center">
                  {cfg.geminiModelChain.join(", ") || "—"}
                </dd>
                <dt className="text-admin-text-dim space-y-0.5">
                  <span className="block font-medium text-admin-text/90">
                    {t("aiOverview.deviLlm.geminiSideChain")}
                  </span>
                  <span className="block text-[11px] leading-snug text-admin-text-muted">
                    {t("aiOverview.deviLlm.geminiSideChainDesc")}
                  </span>
                </dt>
                <dd className="text-admin-text font-mono text-xs self-center">
                  {(cfg.geminiSideModelChain ?? []).join(", ") || "—"}
                </dd>
              </>
            )}
            <dt className="text-admin-text-dim space-y-0.5">
              <span className="block font-medium text-admin-text/90">
                {t("aiOverview.deviLlm.embeddingRag")}
              </span>
              <span className="block text-[11px] leading-snug text-admin-text-muted">
                {t("aiOverview.deviLlm.embeddingRagDesc")}
              </span>
            </dt>
            <dd className="text-admin-text font-mono text-xs self-center">
              {cfg.embeddingModel} · dim {cfg.vectorDim}
            </dd>
          </dl>
        </GlassCard>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard contentClassName="space-y-4">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-admin-primary" />
            <h2 className="text-sm font-semibold text-admin-text uppercase tracking-wide">{t("aiOverview.pipelines")}</h2>
          </div>
          <div className="space-y-4">
            {(overview?.pipelines ?? []).map((pipe) => (
              <div key={pipe.id} className="border-l-2 border-admin-primary/40 pl-4">
                <p className="text-xs font-bold text-admin-primary uppercase tracking-wider mb-2">
                  {pipe.label}
                </p>
                <ol className="space-y-1">
                  {pipe.steps.map((step, i) => (
                    <li key={i} className="text-sm text-admin-text-dim flex gap-2">
                      <span className="text-admin-primary font-mono text-xs shrink-0">{i + 1}.</span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </GlassCard>

        <div className="space-y-6">
          <GlassCard contentClassName="space-y-4">
            <div className="flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-admin-primary" />
              <h2 className="text-sm font-semibold text-admin-text uppercase tracking-wide">
                {t("aiOverview.runtimeConfig")}
              </h2>
            </div>
            {cfg ? (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <dt className="text-admin-text-dim">{t("aiOverview.config.embeddingModel")}</dt>
                <dd className="text-admin-text font-mono text-xs">{cfg.embeddingModel}</dd>
                <dt className="text-admin-text-dim">{t("aiOverview.config.vectorDim")}</dt>
                <dd className="text-admin-text">{cfg.vectorDim}</dd>
                <dt className="text-admin-text-dim">{t("aiOverview.config.memoryIndex")}</dt>
                <dd className="text-admin-text font-mono text-xs">{cfg.memoryVectorIndex}</dd>
                <dt className="text-admin-text-dim">{t("aiOverview.config.wikiIndex")}</dt>
                <dd className="text-admin-text font-mono text-xs">{cfg.wikiVectorIndex}</dd>
                <dt className="text-admin-text-dim">{t("aiOverview.config.topK")}</dt>
                <dd className="text-admin-text">
                  {cfg.memoryTopK} / {cfg.memoryMinScore}
                </dd>
                <dt className="text-admin-text-dim">{t("aiOverview.config.ragCache")}</dt>
                <dd className="text-admin-text">{cfg.memoryRagCacheTtl}s</dd>
                <dt className="text-admin-text-dim">{t("aiOverview.config.embeddingQueue")}</dt>
                <dd className={cfg.embeddingQueueEnabled ? "text-admin-success" : "text-admin-text-dim"}>
                  {cfg.embeddingQueueEnabled ? t("aiOverview.config.bullmq") : t("aiOverview.config.inline")}
                </dd>
              </dl>
            ) : (
              <p className="text-sm text-admin-text-dim">{t("aiOverview.config.unavailable")}</p>
            )}
            {counts && counts.wikiNeedsEmbed > 0 ? (
              <div className="mt-1 p-3 rounded-lg bg-admin-warning/10 border border-admin-warning/30 text-sm text-admin-warning">
                {t("aiOverview.wikiNeedsEmbed", { count: counts.wikiNeedsEmbed })}
              </div>
            ) : null}
          </GlassCard>

          <GlassCard contentClassName="space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-admin-primary" />
              <h2 className="text-sm font-semibold text-admin-text uppercase tracking-wide">
                {t("aiOverview.backgroundJobs")}
              </h2>
            </div>
            <ul className="space-y-2">
              {(overview?.crons ?? []).map((cron) => (
                <li key={cron.name} className="flex gap-3 text-sm">
                  <Network className="w-4 h-4 text-admin-accent shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-admin-text">{cron.name}</p>
                    <p className="text-admin-text-dim text-xs">{cron.desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>
      </div>

      {counts && counts.memoriesByKind.length > 0 ? (
        <GlassCard contentClassName="space-y-4">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-admin-primary" />
            <h2 className="text-sm font-semibold text-admin-text uppercase tracking-wide">
              {t("aiOverview.memoriesByKind")}
            </h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {counts.memoriesByKind.map((row) => (
              <div
                key={row._id}
                className="p-3 rounded-xl bg-admin-bg border border-admin-border text-center"
              >
                <p className="text-[11px] uppercase text-admin-text-dim tracking-wide">
                  {memoryKindLabel(t, row._id)}
                </p>
                <p className="text-xl font-bold text-admin-text mt-1">{row.count}</p>
              </div>
            ))}
          </div>
          <Link to="/ai/memory" className="inline-block">
            <ButtonComponent variant="secondary" size="sm" className="w-auto!">
              {t("aiOverview.browseMemories")}
              <ArrowRight className="w-4 h-4 ml-2 inline" />
            </ButtonComponent>
          </Link>
        </GlassCard>
      ) : null}

      <WikiRagTester />
    </AdminPageShell>
  );
}
