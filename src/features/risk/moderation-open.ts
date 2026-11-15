/** Normalize moderation overview `open` counts (see overview-ops-strip). */
export function moderationOpenTotal(data: {
  open?: number | Record<string, number>;
  status?: { open?: number };
  openCount?: number;
  pending?: number;
} | null | undefined): number | null {
  const d = data;
  if (!d) return null;
  if (typeof d.status?.open === "number") return d.status.open;
  if (typeof d.open === "number") return d.open;
  if (d.open && typeof d.open === "object") {
    return Object.values(d.open).reduce((sum, n) => sum + (Number(n) || 0), 0);
  }
  if (typeof d.openCount === "number") return d.openCount;
  if (typeof d.pending === "number") return d.pending;
  return null;
}
