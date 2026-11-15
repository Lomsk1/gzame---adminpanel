import { useMemo, useState } from "react";
import { ComposableMap, Geographies, Geography } from "react-simple-maps";
import type { CountryStatRow } from "../../types/stats/dashboard";
import { countryToFlag, getCountryName } from "../../lib/countries";
import { numericToIso2 } from "../../lib/iso3166-numeric";
import { AdminCard } from "../admin";
import { useAdminT } from "../../store/locale/locale";
import { GEO_VIZ_HEIGHT } from "./SignupGlobe";

const GEO_URL = "/geo/countries-110m.json";
const SKIP = new Set(["010"]);

/** Palette matched to admin teal primary. */
const C = {
  empty: "#1B303C",
  emptyStroke: "#3D5C68",
  /** Countries with at least one signup */
  dataLo: "#0F766E",
  dataHi: "#5EEAD4",
  dataStroke: "#99F6E4",
  /** Map pointer hover */
  hover: "#FBBF24",
  hoverStroke: "#FEF3C7",
  /** List-driven focus */
  list: "#F59E0B",
  listStroke: "#FFEDD5",
  active: "#FB923C",
  borderMesh: "rgba(148, 197, 184, 0.45)",
} as const;

type Props = {
  title?: string;
  rows: CountryStatRow[];
  activeCountry?: string;
  hoveredCountry?: string | null;
  interactive?: boolean;
  onSelectCountry?: (iso2: string) => void;
  onHoverCountry?: (iso2: string | null) => void;
  height?: number;
  chrome?: boolean;
  className?: string;
};

function heat(t: number): string {
  const c = Math.max(0, Math.min(1, t));
  const parse = (hex: string) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ] as const;
  const a = parse(C.dataLo);
  const b = parse(C.dataHi);
  const r = Math.round(a[0] + (b[0] - a[0]) * c);
  const g = Math.round(a[1] + (b[1] - a[1]) * c);
  const bl = Math.round(a[2] + (b[2] - a[2]) * c);
  return `rgb(${r},${g},${bl})`;
}

export function WorldChoropleth({
  title,
  rows,
  activeCountry,
  hoveredCountry,
  interactive = true,
  onSelectCountry,
  onHoverCountry,
  height = GEO_VIZ_HEIGHT,
  chrome = true,
  className = "",
}: Props) {
  const { t } = useAdminT();
  const [localHover, setLocalHover] = useState<string | null>(null);

  const countByIso = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      if (r._id && r._id !== "UNKNOWN") m.set(r._id.toUpperCase(), r.count);
    }
    return m;
  }, [rows]);

  const max = useMemo(() => {
    let m = 0;
    countByIso.forEach((v) => {
      if (v > m) m = v;
    });
    return Math.max(m, 1);
  }, [countByIso]);

  const knownCount = countByIso.size;

  const tipCode = (
    localHover ||
    hoveredCountry?.trim().toUpperCase() ||
    ""
  ).toUpperCase();
  const tipCount = tipCode ? countByIso.get(tipCode) ?? 0 : 0;

  const stage = (
    <div
      className="relative overflow-hidden rounded-xl"
      style={{
        width: "100%",
        height,
        background:
          "linear-gradient(165deg, #0a1622 0%, #0c1c2a 45%, #08131c 100%)",
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 50% 40%, rgba(45,212,191,0.08), transparent 70%)",
        }}
      />

      {tipCode ? (
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg border border-teal-400/35 bg-[#0b1620]/95 px-2.5 py-1.5 text-[12px] font-medium text-teal-50 shadow-lg backdrop-blur-sm">
          {countryToFlag(tipCode)} {getCountryName(tipCode)} ·{" "}
          {tipCount.toLocaleString()}
        </div>
      ) : null}

      <ComposableMap
        projection="geoEqualEarth"
        projectionConfig={{ scale: 210, center: [0, 4] }}
        width={980}
        height={520}
        style={{ width: "100%", height: "100%", display: "block" }}
      >
        <Geographies geography={GEO_URL}>
          {({ geographies, borders }) => (
            <>
              {geographies.map((geo) => {
                const raw = String(geo.id ?? "").padStart(3, "0");
                if (SKIP.has(raw)) return null;

                const iso2 = numericToIso2(geo.id);
                const count = iso2 ? countByIso.get(iso2) ?? 0 : 0;
                const hasData = count > 0;
                const isActive =
                  Boolean(activeCountry) &&
                  Boolean(iso2) &&
                  iso2 === activeCountry!.toUpperCase();
                const isListHover =
                  Boolean(hoveredCountry) &&
                  Boolean(iso2) &&
                  iso2 === hoveredCountry!.toUpperCase();
                const isLocalHover =
                  Boolean(localHover) &&
                  Boolean(iso2) &&
                  iso2 === localHover;

                // v5: fill/stroke are direct path props (NOT style.default/hover).
                let fill: string = C.empty;
                let stroke: string = C.emptyStroke;
                let strokeWidth = 0.4;

                if (hasData) {
                  fill = heat(Math.sqrt(count / max));
                  stroke = C.dataStroke;
                  strokeWidth = 0.55;
                }
                if (isListHover) {
                  fill = C.list;
                  stroke = C.listStroke;
                  strokeWidth = 1.05;
                }
                if (isLocalHover) {
                  fill = C.hover;
                  stroke = C.hoverStroke;
                  strokeWidth = 1.1;
                }
                if (isActive) {
                  fill = C.active;
                  stroke = C.hoverStroke;
                  strokeWidth = 1.15;
                }

                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    style={{ outline: "none", cursor: "default" }}
                    onMouseEnter={() => {
                      if (!iso2) return;
                      setLocalHover(iso2);
                      if (interactive) onHoverCountry?.(iso2);
                    }}
                    onMouseLeave={() => {
                      setLocalHover(null);
                      if (interactive) onHoverCountry?.(null);
                    }}
                    onClick={() => {
                      if (!interactive) return;
                      if (iso2 && onSelectCountry) onSelectCountry(iso2);
                    }}
                  />
                );
              })}
              {/* Crisp shared borders on top of fills */}
              {borders?.svgPath ? (
                <path
                  d={borders.svgPath}
                  fill="none"
                  stroke={C.borderMesh}
                  strokeWidth={0.45}
                  style={{ pointerEvents: "none" }}
                />
              ) : null}
            </>
          )}
        </Geographies>
      </ComposableMap>

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-md border border-white/10 bg-[#0b1620]/80 px-2 py-1 text-[10px] text-admin-text-dim backdrop-blur-sm">
        <span
          className="inline-block h-2.5 w-2.5 rounded-sm"
          style={{ background: C.empty, boxShadow: `inset 0 0 0 1px ${C.emptyStroke}` }}
        />
        {t("geo.choropleth.legendEmpty")}
        <span
          className="ml-1 inline-block h-2.5 w-5 rounded-sm"
          style={{
            background: `linear-gradient(90deg, ${C.dataLo}, ${C.dataHi})`,
          }}
        />
        {t("geo.choropleth.legendHot")}
        <span
          className="ml-1 inline-block h-2.5 w-2.5 rounded-sm"
          style={{ background: C.hover }}
        />
        {t("geo.choropleth.legendHover")}
      </div>
    </div>
  );

  if (!chrome) {
    return <div className={className}>{stage}</div>;
  }

  return (
    <AdminCard className={`relative h-full overflow-hidden ${className}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-admin-text">
          {title ?? t("geo.choropleth.title")}
        </h3>
        <span className="text-[11px] text-admin-text-muted">
          {knownCount === 0 ? t("geo.choropleth.empty") : t("geo.choropleth.hint")}
        </span>
      </div>
      {stage}
    </AdminCard>
  );
}
