import { useMemo, useState } from "react";
import type { CountryStatRow } from "../../types/stats/dashboard";
import { countryToFlag, getCountryName } from "../../lib/countries";
import { useAdminT } from "../../store/locale/locale";

type Props = {
  rows: CountryStatRow[];
  totalUsers: number;
  activeCode?: string;
  hoveredCode?: string | null;
  onHover?: (code: string | null) => void;
  onSelect?: (code: string) => void;
  maxHeight?: number | string;
  compact?: boolean;
  className?: string;
};

export function CountryRankList({
  rows,
  totalUsers,
  activeCode = "",
  hoveredCode = null,
  onHover,
  onSelect,
  maxHeight = 480,
  compact = false,
  className = "",
}: Props) {
  const { t } = useAdminT();
  const [query, setQuery] = useState("");

  const known = useMemo(
    () =>
      rows
        .filter((r) => r._id && r._id !== "UNKNOWN")
        .slice()
        .sort((a, b) => b.count - a.count),
    [rows],
  );

  const knownTotal = useMemo(
    () => known.reduce((sum, r) => sum + r.count, 0),
    [known],
  );
  const maxCount = Math.max(1, known[0]?.count ?? 1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return known;
    return known.filter((r) => {
      const code = r._id.toUpperCase();
      const name = getCountryName(code).toLowerCase();
      return code.toLowerCase().includes(q) || name.includes(q);
    });
  }, [known, query]);

  const unknownCount = rows
    .filter((r) => !r._id || r._id === "UNKNOWN")
    .reduce((sum, r) => sum + r.count, 0);

  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <div className="sticky top-0 z-10 space-y-2 border-b border-admin-border/50 bg-admin-card pb-2">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] font-semibold text-admin-text">
            {t("geo.rank.summary", {
              countries: known.length,
              users: knownTotal || totalUsers,
            })}
          </p>
          {unknownCount > 0 ? (
            <p className="text-[10px] text-admin-text-muted">
              {t("geo.rank.unknown", { count: unknownCount })}
            </p>
          ) : null}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("geo.rank.search")}
          className="w-full rounded-lg border border-admin-border bg-admin-elevated px-2.5 py-1.5 text-[11px] text-admin-text outline-none placeholder:text-admin-text-muted focus:border-admin-primary"
        />
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto pr-0.5"
        style={{ maxHeight }}
      >
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-[11px] text-admin-text-dim">
            {t("geo.rank.empty")}
          </p>
        ) : (
          <ul className={compact ? "space-y-0.5 py-1" : "space-y-1 py-1.5"}>
            {filtered.map((row) => {
              const code = row._id.toUpperCase();
              const pct =
                knownTotal > 0
                  ? Math.round((row.count / knownTotal) * 1000) / 10
                  : 0;
              const barPct = Math.max(4, (row.count / maxCount) * 100);
              const isActive = activeCode.toUpperCase() === code;
              const isHovered = hoveredCode?.toUpperCase() === code;
              return (
                <li key={code}>
                  <button
                    type="button"
                    onMouseEnter={() => onHover?.(code)}
                    onMouseLeave={() => onHover?.(null)}
                    onClick={() => onSelect?.(code)}
                    className={`w-full rounded-md px-2 py-1.5 text-left transition-[background-color,box-shadow,transform] duration-200 ease-out ${
                      onSelect ? "cursor-pointer" : "cursor-default"
                    } ${
                      isActive
                        ? "bg-admin-primary/15 ring-1 ring-admin-primary/40"
                        : isHovered
                          ? "bg-admin-elevated shadow-[inset_0_0_0_1px_rgba(94,234,212,0.25)]"
                          : "hover:bg-admin-elevated/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-[11px] font-medium text-admin-text">
                        {countryToFlag(code)} {getCountryName(code)}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-admin-text-dim">
                        {row.count.toLocaleString()}
                        <span className="text-admin-text-muted"> · {pct}%</span>
                      </span>
                    </div>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-admin-border/50">
                      <div
                        className="h-full rounded-full bg-admin-primary/80"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
