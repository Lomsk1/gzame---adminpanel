import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CountryStatRow } from "../../types/stats/dashboard";
import { AdminCard } from "../admin";
import { useAdminT } from "../../store/locale/locale";
import { GeoModeToggle, type GeoMode } from "./geo-mode-toggle";
import { CountryRankList } from "./CountryRankList";
import { downloadSignupsByCountryCsv } from "./geo-export";
import { GEO_VIZ_HEIGHT, SignupGlobe } from "./SignupGlobe";
import { WorldChoropleth } from "./WorldChoropleth";

type VizMode = "globe" | "map";

type Props = {
  declared: CountryStatRow[];
  ip: CountryStatRow[];
  totalUsers: number;
  initialMode?: GeoMode;
  /** When set, list click opens directory filtered by country. */
  onSelectCountry?: (code: string, mode: GeoMode) => void;
};

function knownCount(rows: CountryStatRow[]): number {
  return rows.filter((r) => r._id && r._id !== "UNKNOWN").length;
}

function resolveMode(
  preferred: GeoMode,
  declared: CountryStatRow[],
  ip: CountryStatRow[],
): GeoMode {
  const d = knownCount(declared);
  const i = knownCount(ip);
  if (preferred === "declared" && d === 0 && i > 0) return "ip";
  if (preferred === "ip" && i === 0 && d > 0) return "declared";
  return preferred;
}

export function SignupsByCountryCard({
  declared,
  ip,
  totalUsers,
  initialMode = "declared",
  onSelectCountry,
}: Props) {
  const { t } = useAdminT();
  const [geoMode, setGeoMode] = useState<GeoMode>(initialMode);
  const [vizMode, setVizMode] = useState<VizMode>("globe");
  const [hovered, setHovered] = useState<string | null>(null);
  const clearHoverTimer = useRef<number | null>(null);

  const effectiveMode = resolveMode(geoMode, declared, ip);
  const rows = useMemo(
    () => (effectiveMode === "ip" ? ip : declared),
    [effectiveMode, ip, declared],
  );

  useEffect(() => {
    if (vizMode !== "globe") return;
    setHovered(null);
    if (clearHoverTimer.current != null) {
      window.clearTimeout(clearHoverTimer.current);
      clearHoverTimer.current = null;
    }
  }, [vizMode]);

  /** Smooth list hover: immediate enter, delayed leave so row gaps don't flicker. */
  const onListHover = useCallback((code: string | null) => {
    if (clearHoverTimer.current != null) {
      window.clearTimeout(clearHoverTimer.current);
      clearHoverTimer.current = null;
    }
    if (code) {
      setHovered(code);
      return;
    }
    clearHoverTimer.current = window.setTimeout(() => {
      setHovered(null);
      clearHoverTimer.current = null;
    }, 140);
  }, []);

  return (
    <AdminCard className="overflow-visible !p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-admin-border/60 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-admin-text">
            {t("geo.signupsByCountry.title")}
          </h2>
          <p className="text-[11px] text-admin-text-dim">
            {t("geo.signupsByCountry.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-admin-border bg-admin-elevated p-0.5">
            {(["globe", "map"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setVizMode(m)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  vizMode === m
                    ? "bg-admin-primary text-white"
                    : "text-admin-text-dim hover:text-admin-text"
                }`}
              >
                {m === "globe" ? t("geo.viz.globe") : t("geo.viz.map")}
              </button>
            ))}
          </div>
          <GeoModeToggle mode={effectiveMode} onChange={setGeoMode} />
          <button
            type="button"
            onClick={() => downloadSignupsByCountryCsv(declared, ip)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-400/30 bg-gradient-to-b from-teal-500/15 to-teal-500/5 px-2.5 py-1.5 text-[11px] font-semibold text-teal-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition hover:border-teal-300/50 hover:from-teal-500/25 hover:text-white"
            title={t("geo.signupsByCountry.downloadHint")}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden
            >
              <path
                d="M8 2v8m0 0L5 7.5M8 10l3-2.5M3 12.5h10"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {t("geo.signupsByCountry.download")}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-0 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 border-b border-admin-border/40 bg-transparent p-0 lg:border-b-0 lg:border-r">
          {vizMode === "globe" ? (
            <SignupGlobe
              chrome={false}
              rows={rows}
              height={GEO_VIZ_HEIGHT}
              interactive={false}
              hoverEnabled
            />
          ) : (
            <WorldChoropleth
              chrome={false}
              rows={rows}
              height={GEO_VIZ_HEIGHT}
              hoveredCountry={hovered}
              interactive={false}
            />
          )}
        </div>
        <div className="min-h-0 bg-admin-elevated/20 p-3">
          <CountryRankList
            rows={rows}
            totalUsers={totalUsers}
            hoveredCode={vizMode === "map" ? hovered : null}
            onHover={vizMode === "map" ? onListHover : undefined}
            onSelect={
              onSelectCountry
                ? (code) => onSelectCountry(code, effectiveMode)
                : undefined
            }
            maxHeight={GEO_VIZ_HEIGHT}
          />
        </div>
      </div>
    </AdminCard>
  );
}
