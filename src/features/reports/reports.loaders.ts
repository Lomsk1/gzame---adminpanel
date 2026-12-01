import type { LoaderFunctionArgs } from "react-router";
import axiosAuth from "../../helper/axios";
import { adminErrorMessage } from "../../helper/admin-error";

export type ReportQueue = "open" | "resolved" | "all";

export type ReportListItem = {
  _id: string;
  status: string;
  scheduled_at: string;
  dispute_reason?: string;
  dispute_evidence_urls?: string[];
  dispute_specialist_evidence_urls?: string[];
  dispute_specialist_note?: string;
  dispute_reported_at?: string;
  dispute_resolved_at?: string;
  dispute_resolution?: string;
  dispute_resolution_note?: string;
  dispute_admin_notes?: string;
  dispute_refund_cents?: number;
  dispute_info_request_message?: string;
  dispute_info_requested_at?: string;
  dispute_awaiting_client_info?: boolean;
  dispute_client_followups?: Array<{
    message: string;
    evidence_urls?: string[];
    created_at: string;
  }>;
  total_charge_cents?: number;
  service_snapshot: { title: string; price_cents: number; currency: string };
  specialist_id?: { _id: string; name?: string; kyc_status?: string };
  user_id?: { _id: string; nickname?: string; email?: string };
};

export type ReportsOverview = {
  open: number;
  resolvedToday: number;
  withEvidence: number;
  totalResolved: number;
};

export type ReportsLoaderData = {
  queue: ReportQueue;
  search: string;
  page: number;
  total: number;
  limit: number;
  overview: ReportsOverview;
  reports: ReportListItem[];
  selectedId: string;
  requestedId: string;
  detail: { booking: ReportListItem; deviPack: Record<string, unknown> | null } | null;
  detailMissing: boolean;
  loadError: string | null;
};

export const reportsPageLoader = async ({ request }: LoaderFunctionArgs): Promise<ReportsLoaderData> => {
  const url = new URL(request.url);
  const queue = (url.searchParams.get("queue") || "open") as ReportQueue;
  const page = url.searchParams.get("page") || "1";
  const search = url.searchParams.get("search") || "";
  const requestedId = url.searchParams.get("id") || "";

  let loadError: string | null = null;
  let overview: ReportsOverview = { open: 0, resolvedToday: 0, withEvidence: 0, totalResolved: 0 };
  let listRes: { data: ReportListItem[]; total: number; page: number; limit: number } = {
    data: [],
    total: 0,
    page: 1,
    limit: 30,
  };

  const [overviewSettled, listSettled] = await Promise.allSettled([
    axiosAuth.get<{ data: ReportsOverview }>("/api/v1/stats/reports/overview"),
    axiosAuth.get<{ data: ReportListItem[]; total: number; page: number; limit: number }>(
      `/api/v1/stats/reports?queue=${queue}&page=${page}&limit=30${search ? `&search=${encodeURIComponent(search)}` : ""}`,
    ),
  ]);

  if (overviewSettled.status === "fulfilled") {
    overview = overviewSettled.value.data.data;
  } else {
    loadError = adminErrorMessage(overviewSettled.reason, "Failed to load reports overview");
  }

  if (listSettled.status === "fulfilled") {
    listRes = listSettled.value.data;
  } else {
    loadError = adminErrorMessage(listSettled.reason, "Failed to load report queue");
  }

  const activeId = requestedId || listRes.data[0]?._id || "";
  let detail: ReportsLoaderData["detail"] = null;
  let detailMissing = false;

  if (activeId) {
    try {
      const res = await axiosAuth.get<{
        data: { booking: ReportListItem; deviPack: Record<string, unknown> | null };
      }>(`/api/v1/stats/reports/${activeId}`);
      detail = res.data.data;
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404 || requestedId) {
        detailMissing = Boolean(requestedId);
      } else if (!loadError) {
        loadError = adminErrorMessage(err, "Failed to load report detail");
      }
    }
  }

  return {
    queue,
    search,
    page: listRes.page,
    total: listRes.total,
    limit: listRes.limit,
    overview,
    reports: listRes.data,
    selectedId: detail?.booking?._id || (!detailMissing ? activeId : ""),
    requestedId,
    detail,
    detailMissing,
    loadError,
  };
};
