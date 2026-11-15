import { useEffect, useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage, downloadBlob } from "../../helper/admin-error";
import { AdminCard } from "../admin";
import { countryToFlag, getCountryName } from "../../lib/countries";
import { useAdminT } from "../../store/locale/locale";

type Mode = "declared" | "ip";
type DensityBand = "all" | "low" | "medium" | "high";
type SortKey = "count" | "name";

type CountryRow = {
  code: string;
  total: number;
  psychotypes: Array<{ id: string; count: number }>;
};

type DensityRow = { code: string; score: number; band: "low" | "medium" | "high" };

type Payload = {
  mode: Mode;
  countries: CountryRow[];
  density: DensityRow[];
};

type Props = {
  onDrill: (opts: {
    mode: Mode;
    country: string;
    psychotype?: string;
  }) => void;
};

function hhi(shares: number[]) {
  return shares.reduce((s, p) => s + p * p, 0);
}

function csvEscape(value: string | number): string {
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadPsychoCountryCsv(
  rows: CountryRow[],
  densityMap: Map<string, DensityRow>,
  mode: Mode,
  scope: "all" | "filtered",
) {
  const header = [
    "country_code",
    "country_name",
    "total",
    "top_psychotype",
    "top_count",
    "top_share_pct",
    "concentration_hhi",
    "density_band",
    "density_score",
    "psychotype_breakdown",
  ];
  const lines = [header.join(",")];
  for (const row of rows) {
    const top = row.psychotypes[0];
    const dens = densityMap.get(row.code);
    const shares = row.total
      ? row.psychotypes.map((p) => p.count / row.total)
      : [];
    const concentration = Math.round(hhi(shares) * 1000) / 1000;
    const topShare = row.total && top ? Math.round((top.count / row.total) * 1000) / 10 : 0;
    const breakdown = row.psychotypes.map((p) => `${p.id}:${p.count}`).join("|");
    lines.push(
      [
        row.code,
        getCountryName(row.code),
        row.total,
        top?.id ?? "",
        top?.count ?? 0,
        topShare,
        concentration,
        dens?.band ?? "",
        dens?.score ?? "",
        breakdown,
      ]
        .map(csvEscape)
        .join(","),
    );
  }
  downloadBlob(
    new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }),
    `psychotype-by-country-${mode}-${scope}-${new Date().toISOString().slice(0, 10)}.csv`,
  );
}

export function PsychotypeByCountryCard({ onDrill }: Props) {
  const { t } = useAdminT();
  const [mode, setMode] = useState<Mode>("declared");
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [densityBand, setDensityBand] = useState<DensityBand>("all");
  const [sort, setSort] = useState<SortKey>("count");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void axiosAuth
      .get<{ data: Payload }>(`/api/v1/stats/users/psychotype-by-country?mode=${mode}`)
      .then((res) => {
        if (cancelled) return;
        setData(res.data.data);
        const first = res.data.data.countries.find((c) => c.code !== "UNKNOWN");
        setSelected((prev) => {
          if (prev && res.data.data.countries.some((c) => c.code === prev)) return prev;
          return first?.code ?? null;
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(adminErrorMessage(err, t("ops.loadFailed")));
        setData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, t]);

  const densityMap = useMemo(() => {
    const map = new Map<string, DensityRow>();
    for (const d of data?.density ?? []) map.set(d.code, d);
    return map;
  }, [data]);

  const allKnown = useMemo(
    () => (data?.countries ?? []).filter((c) => c.code !== "UNKNOWN"),
    [data],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = allKnown;
    if (densityBand !== "all") {
      rows = rows.filter((c) => densityMap.get(c.code)?.band === densityBand);
    }
    if (q) {
      rows = rows.filter((c) => {
        const name = getCountryName(c.code).toLowerCase();
        return (
          c.code.toLowerCase().includes(q) ||
          name.includes(q) ||
          c.psychotypes.some((p) => p.id.toLowerCase().includes(q))
        );
      });
    }
    const sorted = [...rows];
    if (sort === "name") {
      sorted.sort((a, b) => getCountryName(a.code).localeCompare(getCountryName(b.code)) || b.total - a.total);
    } else {
      sorted.sort((a, b) => b.total - a.total || a.code.localeCompare(b.code));
    }
    return sorted;
  }, [allKnown, densityBand, densityMap, query, sort]);

  const active =
    filtered.find((c) => c.code === selected) ??
    allKnown.find((c) => c.code === selected) ??
    filtered[0] ??
    null;

  const density = active ? densityMap.get(active.code) : undefined;

  const chartRows = useMemo(() => {
    if (!active) return [];
    return active.psychotypes.slice(0, 8).map((p) => ({
      id: p.id,
      count: p.count,
      share: active.total ? Math.round((p.count / active.total) * 1000) / 10 : 0,
    }));
  }, [active]);

  const topType = active?.psychotypes[0];
  const concentration = useMemo(() => {
    if (!active?.total) return 0;
    const shares = active.psychotypes.map((p) => p.count / active.total);
    return Math.round(hhi(shares) * 1000) / 1000;
  }, [active]);

  const selectCountry = (code: string) => {
    setSelected(code);
  };

  return (
    <AdminCard className="mt-1 space-y-4" padding="md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-admin-text">{t("users.psychoCountry.title")}</h3>
          <p className="text-[11px] text-admin-text-dim">
            {t("users.psychoCountry.subtitle", {
              shown: filtered.length,
              total: allKnown.length,
            })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-lg bg-admin-bg/60 p-1">
            {(["declared", "ip"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                  mode === m
                    ? "bg-admin-primary/20 text-admin-primary"
                    : "text-admin-text-dim hover:text-admin-text"
                }`}
              >
                {m === "declared"
                  ? t("users.psychoCountry.modeDeclared")
                  : t("users.psychoCountry.modeIp")}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={!filtered.length}
              onClick={() => downloadPsychoCountryCsv(filtered, densityMap, mode, "filtered")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-admin-border px-2.5 py-1.5 text-[11px] font-semibold text-admin-text-dim hover:text-admin-text disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              {t("users.psychoCountry.downloadFiltered")}
            </button>
            <button
              type="button"
              disabled={!allKnown.length}
              onClick={() => downloadPsychoCountryCsv(allKnown, densityMap, mode, "all")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-admin-primary/35 bg-admin-primary/10 px-2.5 py-1.5 text-[11px] font-semibold text-admin-primary disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              {t("users.psychoCountry.downloadAll")}
            </button>
          </div>
        </div>
      </div>

      {error ? <p className="text-xs text-admin-error">{error}</p> : null}

      {loading && !data ? (
        <p className="py-8 text-center text-xs text-admin-text-dim">{t("common.preparing")}</p>
      ) : null}

      {!loading && !allKnown.length ? (
        <p className="py-8 text-center text-xs text-admin-text-dim">{t("users.psychoCountry.empty")}</p>
      ) : null}

      {allKnown.length ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(240px,280px)_1fr]">
          <div className="flex min-h-0 flex-col gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-admin-text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("users.psychoCountry.searchPlaceholder")}
                className="w-full rounded-lg border border-admin-border bg-admin-bg/80 py-2 pl-8 pr-3 text-xs text-admin-text placeholder:text-admin-text-muted focus:outline-none focus:ring-2 focus:ring-admin-primary/25"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(["all", "high", "medium", "low"] as const).map((band) => (
                <button
                  key={band}
                  type="button"
                  onClick={() => setDensityBand(band)}
                  className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
                    densityBand === band
                      ? "bg-admin-primary/20 text-admin-primary"
                      : "bg-admin-bg/50 text-admin-text-dim hover:text-admin-text"
                  }`}
                >
                  {band === "all"
                    ? t("users.psychoCountry.densityAll")
                    : t(`users.psychoCountry.densityBand.${band}` as "users.psychoCountry.densityBand.high")}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] text-admin-text-muted">
                {t("users.psychoCountry.listCount", {
                  shown: filtered.length,
                  total: allKnown.length,
                })}
              </p>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="rounded-md border border-admin-border bg-admin-bg/80 px-2 py-1 text-[10px] text-admin-text"
              >
                <option value="count">{t("users.psychoCountry.sortCount")}</option>
                <option value="name">{t("users.psychoCountry.sortName")}</option>
              </select>
            </div>

            <ul className="max-h-80 space-y-0.5 overflow-y-auto rounded-lg border border-admin-border/50 bg-admin-bg/20 p-1">
              {filtered.length === 0 ? (
                <li className="px-2 py-6 text-center text-[11px] text-admin-text-dim">
                  {t("users.psychoCountry.noMatches")}
                </li>
              ) : (
                filtered.map((c) => {
                  const band = densityMap.get(c.code)?.band;
                  return (
                    <li key={c.code}>
                      <button
                        type="button"
                        onClick={() => selectCountry(c.code)}
                        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs ${
                          active?.code === c.code
                            ? "bg-admin-primary/15 text-admin-text"
                            : "text-admin-text-dim hover:bg-admin-bg/50 hover:text-admin-text"
                        }`}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          <span className="mr-1">{countryToFlag(c.code)}</span>
                          <span className="font-mono text-[10px] text-admin-text-muted">{c.code}</span>{" "}
                          {getCountryName(c.code)}
                        </span>
                        {band ? (
                          <span
                            className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-bold uppercase ${
                              band === "high"
                                ? "bg-admin-success/15 text-admin-success"
                                : band === "medium"
                                  ? "bg-admin-warning/15 text-admin-warning"
                                  : "bg-admin-bg text-admin-text-muted"
                            }`}
                          >
                            {band[0]}
                          </span>
                        ) : null}
                        <span className="shrink-0 font-mono tabular-nums">{c.total}</span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          <div className="min-w-0 space-y-3">
            {active ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-admin-text">
                    {countryToFlag(active.code)} {getCountryName(active.code)}{" "}
                    <span className="font-mono text-xs text-admin-text-muted">({active.code})</span>
                  </p>
                  <p className="text-[11px] text-admin-text-dim">
                    {t("users.psychoCountry.usersCount", { count: active.total })}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Chip label={t("users.psychoCountry.topType")} value={topType?.id ?? "—"} />
                  <Chip label={t("users.psychoCountry.concentration")} value={String(concentration)} />
                  <Chip label={t("users.psychoCountry.density")} value={density?.band ?? "—"} />
                </div>
                <div className="h-52 w-full pt-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartRows} layout="vertical" margin={{ left: 8, right: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                      <XAxis type="number" tick={{ fontSize: 10 }} allowDecimals={false} />
                      <YAxis type="category" dataKey="id" width={88} tick={{ fontSize: 10 }} />
                      <Tooltip
                        formatter={(value, _name, item) => [
                          `${Number(value ?? 0)} (${(item?.payload as { share?: number } | undefined)?.share ?? 0}%)`,
                          t("users.psychoCountry.count"),
                        ]}
                        contentStyle={{
                          background: "var(--color-admin-card, #111)",
                          border: "1px solid var(--color-admin-border, #333)",
                          fontSize: 11,
                        }}
                      />
                      <Bar dataKey="count" fill="var(--color-admin-primary, #4f8cff)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onDrill({ mode, country: active.code })}
                    className="rounded-lg border border-admin-border px-3 py-2 text-[11px] font-semibold text-admin-text-dim hover:text-admin-text"
                  >
                    {t("users.psychoCountry.drill")} · {active.code}
                  </button>
                  {topType ? (
                    <button
                      type="button"
                      onClick={() =>
                        onDrill({
                          mode,
                          country: active.code,
                          psychotype: topType.id,
                        })
                      }
                      className="rounded-lg border border-admin-primary/40 bg-admin-primary/10 px-3 py-2 text-[11px] font-semibold text-admin-primary"
                    >
                      {t("users.psychoCountry.drill")} · {topType.id}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      downloadPsychoCountryCsv([active], densityMap, mode, "filtered")
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-admin-border px-3 py-2 text-[11px] font-semibold text-admin-text-dim hover:text-admin-text"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t("users.psychoCountry.downloadCountry")}
                  </button>
                </div>
              </>
            ) : (
              <p className="py-10 text-center text-xs text-admin-text-dim">
                {t("users.psychoCountry.pickCountry")}
              </p>
            )}
          </div>
        </div>
      ) : null}
    </AdminCard>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-admin-border/60 bg-admin-bg/40 px-2.5 py-1.5 text-[10px]">
      <span className="uppercase tracking-wide text-admin-text-dim">{label}</span>
      <span className="font-semibold text-admin-text">{value}</span>
    </span>
  );
}
