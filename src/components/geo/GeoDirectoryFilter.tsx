import { useMemo, useState } from "react";
import type { CountryStatRow } from "../../types/stats/dashboard";
import { AdminCard } from "../admin";
import { useAdminT } from "../../store/locale/locale";
import { GeoModeToggle, type GeoMode } from "./geo-mode-toggle";
import { CountryRankList } from "./CountryRankList";

type Props = {
  declared: CountryStatRow[];
  ip: CountryStatRow[];
  totalUsers: number;
  activeCountry?: string;
  activeIpCountry?: string;
  onSelectCountry: (code: string) => void;
  onSelectIpCountry: (code: string) => void;
};

function knownCount(rows: CountryStatRow[]): number {
  return rows.filter((r) => r._id && r._id !== "UNKNOWN").length;
}

export function GeoDirectoryFilter({
  declared,
  ip,
  totalUsers,
  activeCountry = "",
  activeIpCountry = "",
  onSelectCountry,
  onSelectIpCountry,
}: Props) {
  const { t } = useAdminT();
  const [geoMode, setGeoMode] = useState<GeoMode>(
    activeIpCountry ? "ip" : "declared",
  );

  const effectiveMode = useMemo(() => {
    const d = knownCount(declared);
    const i = knownCount(ip);
    if (geoMode === "declared" && d === 0 && i > 0) return "ip" as const;
    if (geoMode === "ip" && i === 0 && d > 0) return "declared" as const;
    return geoMode;
  }, [geoMode, declared, ip]);

  const rows = effectiveMode === "ip" ? ip : declared;
  const active =
    effectiveMode === "ip" ? activeIpCountry : activeCountry;

  return (
    <AdminCard className="!p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-admin-text">
            {t("geo.directoryFilter.title")}
          </h3>
          <p className="text-[11px] text-admin-text-dim">
            {t("geo.directoryFilter.subtitle")}
          </p>
        </div>
        <GeoModeToggle mode={effectiveMode} onChange={setGeoMode} />
      </div>
      <CountryRankList
        rows={rows}
        totalUsers={totalUsers}
        activeCode={active}
        onSelect={(code) => {
          if (effectiveMode === "ip") onSelectIpCountry(code);
          else onSelectCountry(code);
        }}
        maxHeight={420}
        compact
      />
    </AdminCard>
  );
}
