import type { ReportListItem } from "../../features/reports/reports.loaders";

export function formatReportEur(cents: number, currency = "EUR") {
  const code = (currency || "EUR").toUpperCase();
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
    }).format(cents / 100);
  } catch {
    return `${code} ${(cents / 100).toFixed(2)}`;
  }
}

export function reportCurrency(booking: ReportListItem) {
  return booking.service_snapshot?.currency || "EUR";
}

export function reportTotalCents(booking: ReportListItem) {
  return booking.total_charge_cents ?? booking.service_snapshot.price_cents;
}

/** Report can still receive admin resolution / info requests. */
export function isReportActionable(booking: ReportListItem) {
  return booking.status === "disputed" && !booking.dispute_resolved_at && !booking.dispute_resolution;
}
