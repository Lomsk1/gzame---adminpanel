import { useEffect, useMemo, useState } from "react";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";
import { AdminCard } from "../admin";
import { countryToFlag, getCountryName } from "../../lib/countries";
import { useAdminT } from "../../store/locale/locale";

type Mode = "declared" | "ip";

type Payload = {
  mode: Mode;
  minN: number;
  countries: Array<{
    code: string;
    total: number;
    themes: Array<{ id: string; count: number }>;
  }>;
  rankings: Array<{ theme: string; count: number }>;
  suppressedCells: number;
};

export function PainThemesByCountryCard() {
  const { t } = useAdminT();
  const [mode, setMode] = useState<Mode>("declared");
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void axiosAuth
      .get<{ data: Payload }>(`/api/v1/stats/users/pain-themes-by-country?mode=${mode}`)
      .then((res) => {
        if (!cancelled) {
          setData(res.data.data);
          setSelected(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(adminErrorMessage(err, "Failed to load pain themes"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const selectedRow = useMemo(
    () => data?.countries.find((c) => c.code === selected) ?? null,
    [data, selected],
  );

  return (
    <AdminCard className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-admin-text">{t("users.charts.painThemes")}</h3>
          <p className="text-[10px] text-admin-text-dim">
            k-anonymity n≥{data?.minN ?? 5}
            {data ? ` · suppressed ${data.suppressedCells}` : ""}
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-admin-border p-0.5">
          {(["declared", "ip"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-md px-2.5 py-1 text-[10px] font-bold uppercase ${
                mode === m
                  ? "bg-admin-primary/20 text-admin-primary"
                  : "text-admin-text-dim hover:text-admin-text"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-admin-text-dim">Loading…</p>
      ) : error ? (
        <p className="text-xs text-admin-error">{error}</p>
      ) : !data?.countries.length ? (
        <p className="text-xs text-admin-text-dim">No cells above threshold yet.</p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
            {data.countries.slice(0, 40).map((row) => (
              <button
                key={row.code}
                type="button"
                onClick={() => setSelected(row.code)}
                className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                  selected === row.code
                    ? "border-admin-primary/50 bg-admin-primary/10"
                    : "border-admin-border/60 hover:border-admin-primary/30"
                }`}
              >
                <span className="font-semibold text-admin-text">
                  {countryToFlag(row.code)} {getCountryName(row.code)}
                </span>
                <span className="font-mono text-admin-text-dim">{row.total}</span>
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-admin-text-dim">
              {selectedRow
                ? `${getCountryName(selectedRow.code)} themes`
                : "Global rankings (n≥threshold)"}
            </p>
            <ul className="space-y-1">
              {(selectedRow?.themes ?? data.rankings.slice(0, 12)).map((item) => {
                const id = "id" in item ? item.id : item.theme;
                const count = item.count;
                return (
                  <li
                    key={id}
                    className="flex items-center justify-between rounded-md bg-admin-bg/50 px-2 py-1 text-xs"
                  >
                    <span className="font-mono text-admin-text">{id}</span>
                    <span className="text-admin-text-dim">{count}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </AdminCard>
  );
}
