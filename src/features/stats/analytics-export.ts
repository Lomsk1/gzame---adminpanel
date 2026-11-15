import { downloadBlob } from "../../helper/admin-error";

function esc(v: string | number): string {
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadAnalyticsCsv(opts: {
  from: string;
  to: string;
  revenueSeries: Array<Record<string, string | number>>;
  retentionSeries: Array<Record<string, string | number>>;
  cohorts: Array<{ cohort: string; size: number; weeks: (number | null)[] }>;
}): void {
  const lines: string[] = [];
  lines.push(`# gzame analytics ${opts.from} → ${opts.to}`);
  lines.push("");
  lines.push("## revenue_series");
  if (opts.revenueSeries[0]) {
    const keys = Object.keys(opts.revenueSeries[0]);
    lines.push(keys.join(","));
    for (const row of opts.revenueSeries) {
      lines.push(keys.map((k) => esc(row[k] ?? "")).join(","));
    }
  }
  lines.push("");
  lines.push("## retention_series");
  if (opts.retentionSeries[0]) {
    const keys = Object.keys(opts.retentionSeries[0]);
    lines.push(keys.join(","));
    for (const row of opts.retentionSeries) {
      lines.push(keys.map((k) => esc(row[k] ?? "")).join(","));
    }
  }
  lines.push("");
  lines.push("## cohorts");
  const maxW = Math.max(0, ...opts.cohorts.map((c) => c.weeks.length));
  lines.push(
    ["cohort", "size", ...Array.from({ length: maxW }, (_, i) => `w${i}`)].join(
      ",",
    ),
  );
  for (const c of opts.cohorts) {
    lines.push(
      [
        esc(c.cohort),
        c.size,
        ...c.weeks.map((v) => (v == null ? "" : (v * 100).toFixed(1))),
      ].join(","),
    );
  }

  downloadBlob(
    new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    }),
    `gzame-analytics-${opts.from}_${opts.to}.csv`,
  );
}
