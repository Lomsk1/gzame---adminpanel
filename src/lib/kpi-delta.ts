/** Compare last N points vs previous N in a series (e.g. signup sparkline). */
export function seriesDeltaPct(values: number[], window = 7): number | null {
  if (values.length < window * 2) return null;
  const recent = values.slice(-window).reduce((a, b) => a + b, 0);
  const prev = values.slice(-window * 2, -window).reduce((a, b) => a + b, 0);
  if (prev === 0) return recent === 0 ? 0 : 100;
  return Math.round(((recent - prev) / prev) * 1000) / 10;
}

export function formatDeltaPct(pct: number | null): string | undefined {
  if (pct == null || Number.isNaN(pct)) return undefined;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct}%`;
}
