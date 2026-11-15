import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { FeatureCollection, Geometry } from "geojson";
import type { CountryStatRow } from "../../types/stats/dashboard";
import { countryPoint } from "../../lib/country-centroids";
import { countryToFlag, getCountryName } from "../../lib/countries";
import { numericToIso2 } from "../../lib/iso3166-numeric";
import { AdminCard } from "../admin";
import { useAdminT } from "../../store/locale/locale";

const Globe = lazy(() =>
  import("react-globe.gl").then((m) => ({ default: m.default })),
);

export const GEO_VIZ_HEIGHT = 640;

/** Solid ink ocean — custom look, not satellite photo. */
function makeInkGlobeTexture(): string {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, "#07131f");
  g.addColorStop(0.45, "#0c1c2e");
  g.addColorStop(1, "#081018");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = "rgba(94, 234, 212, 0.06)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 12; i++) {
    const y = (size / 12) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  for (let i = 1; i < 24; i++) {
    const x = (size / 24) * i;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  return canvas.toDataURL("image/png");
}

type Props = {
  title?: string;
  rows: CountryStatRow[];
  /** Fly camera + highlight from side-list hover only. */
  focusCountry?: string | null;
  /**
   * When false: no click / no hover sync to parent.
   * Local country+value tooltip still works unless hoverEnabled is false.
   */
  interactive?: boolean;
  /** When false: no tips, no list-fly, no hover highlights. */
  hoverEnabled?: boolean;
  onSelectCountry?: (iso2: string) => void;
  onHoverCountry?: (iso2: string | null) => void;
  height?: number;
  chrome?: boolean;
  className?: string;
};

type GlobePoint = {
  lat: number;
  lng: number;
  code: string;
  count: number;
  size: number;
  label: string;
};

type CountryPoly = {
  type: string;
  geometry: Geometry;
  properties: { iso2: string; name: string; count: number };
};

type OrbitControlsLike = {
  autoRotate: boolean;
  autoRotateSpeed: number;
  enableZoom: boolean;
  enablePan: boolean;
  minDistance: number;
  maxDistance: number;
};

type GlobeHandle = {
  pointOfView: (pov: { lat: number; lng: number; altitude: number }, ms?: number) => void;
  controls: () => OrbitControlsLike;
};

const DEFAULT_POV = { lat: 18, lng: 12, altitude: 1.78 };
const FOCUS_ALTITUDE = 1.55;
const FLY_MS = 1150;
/** Orbit distance clamps — allow a bit of zoom-in, still avoid hard crop. */
const ZOOM_MIN = 235;
const ZOOM_MAX = 430;

function formatLabel(code: string, count: number): string {
  return `${countryToFlag(code)} ${getCountryName(code)} · ${count.toLocaleString()}`;
}

export function SignupGlobe({
  title,
  rows,
  focusCountry = null,
  interactive = true,
  hoverEnabled = true,
  onSelectCountry,
  onHoverCountry,
  height = GEO_VIZ_HEIGHT,
  chrome = true,
  className = "",
}: Props) {
  const { t } = useAdminT();
  const wrapRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<GlobeHandle | null>(null);
  const flyGen = useRef(0);
  const [width, setWidth] = useState(0);
  const [tip, setTip] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [countries, setCountries] = useState<CountryPoly[]>([]);
  const [globeTex] = useState(() =>
    typeof document !== "undefined" ? makeInkGlobeTexture() : "",
  );

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.floor(el.clientWidth);
      if (w > 0) setWidth(w);
    };
    measure();
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/geo/countries-110m.json")
      .then((r) => r.json())
      .then((topo: Topology) => {
        if (cancelled) return;
        const geo = feature(
          topo,
          topo.objects.countries as GeometryCollection,
        ) as FeatureCollection;
        const polys: CountryPoly[] = geo.features.map((f) => {
          const iso2 = numericToIso2(
            (f.id as string | number | undefined) ?? f.properties?.["id"],
          );
          return {
            type: "Feature",
            geometry: f.geometry,
            properties: {
              iso2,
              name: iso2 ? getCountryName(iso2) : String(f.properties?.["name"] ?? ""),
              count: 0,
            },
          };
        });
        setCountries(polys);
      })
      .catch(() => setCountries([]));
    return () => {
      cancelled = true;
    };
  }, []);

  // Fill the stage — square canvas uses full available height/width.
  const side = width > 0 ? Math.floor(Math.min(width, height)) : 0;

  const countByIso = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      if (r._id && r._id !== "UNKNOWN") m.set(r._id.toUpperCase(), r.count);
    }
    return m;
  }, [rows]);

  const polygons = useMemo(() => {
    return countries.map((c) => ({
      ...c,
      properties: {
        ...c.properties,
        count: c.properties.iso2
          ? countByIso.get(c.properties.iso2) ?? 0
          : 0,
      },
    }));
  }, [countries, countByIso]);

  const points = useMemo(() => {
    const max = Math.max(1, ...rows.map((r) => r.count));
    return rows
      .filter((r) => r._id && r._id !== "UNKNOWN")
      .map((r) => {
        const p = countryPoint(r._id);
        if (!p) return null;
        const code = r._id.toUpperCase();
        return {
          ...p,
          code,
          count: r.count,
          size: 0.28 + (r.count / max) * 0.9,
          label: formatLabel(code, r.count),
        } satisfies GlobePoint;
      })
      .filter(Boolean) as GlobePoint[];
  }, [rows]);

  useEffect(() => {
    const g = globeRef.current;
    if (!g) return;
    try {
      g.controls().autoRotate = !paused;
    } catch {
      /* ignore */
    }
  }, [paused]);

  // List-driven fly — only when hover is enabled.
  useEffect(() => {
    if (!hoverEnabled) {
      setTip(null);
      setPaused(false);
      return;
    }
    const g = globeRef.current;
    const code = focusCountry?.trim().toUpperCase() ?? "";
    const gen = ++flyGen.current;

    const run = () => {
      if (flyGen.current !== gen) return;
      if (!g) return;

      if (!code) {
        setPaused(false);
        setTip(null);
        try {
          g.pointOfView({ ...DEFAULT_POV }, FLY_MS);
        } catch {
          /* ignore */
        }
        return;
      }

      const p = countryPoint(code);
      if (!p) return;
      setPaused(true);
      setTip(formatLabel(code, countByIso.get(code) ?? 0));
      try {
        g.pointOfView(
          { lat: p.lat, lng: p.lng, altitude: FOCUS_ALTITUDE },
          FLY_MS,
        );
      } catch {
        /* ignore */
      }
    };

    const delay = code ? 0 : 160;
    const timer = window.setTimeout(run, delay);
    return () => window.clearTimeout(timer);
  }, [focusCountry, countByIso, hoverEnabled]);

  const onGlobeReady = () => {
    const g = globeRef.current;
    if (!g) return;
    try {
      g.pointOfView({ ...DEFAULT_POV }, 0);
      const controls = g.controls();
      controls.autoRotate = !paused;
      controls.autoRotateSpeed = 0.28;
      controls.enableZoom = false;
      controls.enablePan = false;
      controls.minDistance = ZOOM_MIN;
      controls.maxDistance = ZOOM_MAX;
    } catch {
      /* ignore */
    }
  };

  const highlightCode = hoverEnabled
    ? (focusCountry?.trim().toUpperCase() || "").toUpperCase()
    : "";

  const highlightRings = useMemo(
    () => points.filter((p) => p.code === highlightCode),
    [points, highlightCode],
  );

  const showLocalTip = (code: string | null, count?: number) => {
    if (!hoverEnabled) return;
    if (!code) {
      if (highlightCode) {
        setTip(formatLabel(highlightCode, countByIso.get(highlightCode) ?? 0));
      } else {
        setTip(null);
      }
      if (!highlightCode) setPaused(false);
      return;
    }
    setPaused(true);
    setTip(formatLabel(code, count ?? countByIso.get(code) ?? 0));
  };

  const stage = (
    <div
      ref={wrapRef}
      className="relative flex items-center justify-center overflow-hidden bg-transparent"
      style={{ height }}
    >
      {tip ? (
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg border border-teal-400/35 bg-[#0b1620]/95 px-2.5 py-1.5 text-[12px] font-medium text-teal-50 shadow-lg backdrop-blur-sm">
          {tip}
        </div>
      ) : null}

      {points.length === 0 && countries.length === 0 ? (
        <div className="flex h-full items-center justify-center px-4 text-center text-[12px] text-admin-text-dim">
          {t("geo.globe.empty")}
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center text-[12px] text-admin-text-dim">
              {t("geo.globe.loading")}
            </div>
          }
        >
          {side > 0 ? (
            <Globe
              ref={globeRef as never}
              width={side}
              height={side}
              backgroundColor="rgba(0,0,0,0)"
              globeImageUrl={globeTex || undefined}
              showAtmosphere
              atmosphereColor="#5EEAD4"
              atmosphereAltitude={0.085}
              polygonsData={polygons}
              polygonCapColor={(d: object) => {
                const iso = (d as CountryPoly).properties.iso2;
                const count = (d as CountryPoly).properties.count;
                if (highlightCode && iso === highlightCode) {
                  return "rgba(251, 191, 36, 0.88)";
                }
                if (count > 0) return "rgba(45, 212, 191, 0.48)";
                return "rgba(15, 40, 55, 0.58)";
              }}
              polygonSideColor={(d: object) => {
                const iso = (d as CountryPoly).properties.iso2;
                if (highlightCode && iso === highlightCode) {
                  return "rgba(251, 191, 36, 0.5)";
                }
                return "rgba(15, 23, 42, 0.15)";
              }}
              polygonStrokeColor={(d: object) => {
                const iso = (d as CountryPoly).properties.iso2;
                const count = (d as CountryPoly).properties.count;
                if (highlightCode && iso === highlightCode) return "#FDE68A";
                return count > 0 ? "#5EEAD4" : "rgba(148, 163, 184, 0.4)";
              }}
              polygonAltitude={(d: object) => {
                const iso = (d as CountryPoly).properties.iso2;
                if (highlightCode && iso === highlightCode) return 0.04;
                return (d as CountryPoly).properties.count > 0 ? 0.012 : 0.004;
              }}
              polygonsTransitionDuration={280}
              pointsData={points}
              pointLat="lat"
              pointLng="lng"
              pointAltitude={(d: object) => {
                const p = d as GlobePoint;
                const hot = highlightCode && p.code === highlightCode;
                return (hot ? 0.09 : 0.04) + p.size * 0.05;
              }}
              pointRadius={(d: object) => {
                const p = d as GlobePoint;
                const hot = highlightCode && p.code === highlightCode;
                return (hot ? 0.75 : 0.35) + p.size * 0.35;
              }}
              pointColor={(d: object) => {
                const p = d as GlobePoint;
                if (highlightCode && p.code === highlightCode) return "#F97316";
                return "#FDE68A";
              }}
              pointLabel={() => ""}
              ringsData={highlightRings.length > 0 ? highlightRings : points}
              ringLat="lat"
              ringLng="lng"
              ringColor={() => (u: number) =>
                highlightCode
                  ? `rgba(249,115,22,${Math.sqrt(Math.max(0, 1 - u)) * 0.75})`
                  : `rgba(94,234,212,${Math.sqrt(Math.max(0, 1 - u)) * 0.4})`
              }
              ringMaxRadius={highlightCode ? 3.0 : 1.7}
              ringPropagationSpeed={1.5}
              ringRepeatPeriod={1200}
              onGlobeReady={onGlobeReady}
              onPointHover={
                hoverEnabled
                  ? (d: object | null) => {
                      const pt = d as GlobePoint | null;
                      showLocalTip(pt?.code ?? null, pt?.count);
                      if (interactive) onHoverCountry?.(pt?.code ?? null);
                    }
                  : undefined
              }
              onPolygonHover={
                hoverEnabled
                  ? (d: object | null) => {
                      if (!d) {
                        showLocalTip(null);
                        if (interactive) onHoverCountry?.(null);
                        return;
                      }
                      const iso = (d as CountryPoly).properties.iso2;
                      const count = (d as CountryPoly).properties.count;
                      if (!iso) return;
                      showLocalTip(iso, count);
                      if (interactive) onHoverCountry?.(iso);
                    }
                  : undefined
              }
              onPointClick={
                interactive && onSelectCountry
                  ? (d: object) => {
                      const code = (d as GlobePoint)?.code;
                      if (code) onSelectCountry(code);
                    }
                  : undefined
              }
              onPolygonClick={
                interactive && onSelectCountry
                  ? (d: object) => {
                      const iso = (d as CountryPoly).properties.iso2;
                      if (iso) onSelectCountry(iso);
                    }
                  : undefined
              }
            />
          ) : (
            <div className="flex h-full items-center justify-center text-[12px] text-admin-text-dim">
              {t("geo.globe.loading")}
            </div>
          )}
        </Suspense>
      )}
    </div>
  );

  if (!chrome) {
    return <div className={`bg-transparent ${className}`}>{stage}</div>;
  }

  return (
    <AdminCard className={`relative h-full overflow-visible ${className}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-admin-text">
          {title ?? t("geo.globe.title")}
        </h3>
        <span className="text-[11px] text-admin-text-muted">{t("geo.globe.hint")}</span>
      </div>
      {stage}
    </AdminCard>
  );
}
