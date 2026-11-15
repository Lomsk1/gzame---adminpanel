import type { CountryStatRow } from "../../types/stats/dashboard";
import { getCountryName } from "../../lib/countries";
import { downloadBlob } from "../../helper/admin-error";

function knownRows(rows: CountryStatRow[]): CountryStatRow[] {
  return rows
    .filter((r) => r._id && r._id !== "UNKNOWN")
    .slice()
    .sort((a, b) => b.count - a.count || a._id.localeCompare(b._id));
}

function unknownCount(rows: CountryStatRow[]): number {
  return rows
    .filter((r) => !r._id || r._id === "UNKNOWN")
    .reduce((s, r) => s + r.count, 0);
}

function csvEscape(value: string | number): string {
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function stamp(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Combined declared + IP country analytics CSV. */
export function downloadSignupsByCountryCsv(
  declared: CountryStatRow[],
  ip: CountryStatRow[],
): void {
  const declaredMap = new Map(
    knownRows(declared).map((r) => [r._id.toUpperCase(), r.count]),
  );
  const ipMap = new Map(
    knownRows(ip).map((r) => [r._id.toUpperCase(), r.count]),
  );

  const codes = Array.from(
    new Set([...declaredMap.keys(), ...ipMap.keys()]),
  ).sort((a, b) => {
    const da = declaredMap.get(a) ?? 0;
    const ia = ipMap.get(a) ?? 0;
    const db = declaredMap.get(b) ?? 0;
    const ib = ipMap.get(b) ?? 0;
    return db + ib - (da + ia) || a.localeCompare(b);
  });

  const declaredTotal = [...declaredMap.values()].reduce((s, n) => s + n, 0);
  const ipTotal = [...ipMap.values()].reduce((s, n) => s + n, 0);

  const lines: string[] = [
    [
      "country_code",
      "country_name",
      "declared_users",
      "declared_share_pct",
      "ip_users",
      "ip_share_pct",
    ].join(","),
  ];

  for (const code of codes) {
    const d = declaredMap.get(code) ?? 0;
    const i = ipMap.get(code) ?? 0;
    const dPct =
      declaredTotal > 0 ? ((d / declaredTotal) * 100).toFixed(1) : "0.0";
    const iPct = ipTotal > 0 ? ((i / ipTotal) * 100).toFixed(1) : "0.0";
    lines.push(
      [
        csvEscape(code),
        csvEscape(getCountryName(code)),
        d,
        dPct,
        i,
        iPct,
      ].join(","),
    );
  }

  lines.push("");
  lines.push(
    [
      "UNKNOWN",
      "Unknown / missing",
      unknownCount(declared),
      "",
      unknownCount(ip),
      "",
    ].join(","),
  );
  lines.push(
    ["TOTAL_KNOWN", "", declaredTotal, "100", ipTotal, "100"].join(","),
  );

  const bom = "\uFEFF";
  downloadBlob(
    new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    }),
    `gzame-signups-by-country-${stamp()}.csv`,
  );
}
