import type { LoaderFunctionArgs } from "react-router";
import axiosAuth from "../../helper/axios";
import type {
  AmbassadorRow,
  RecruitRow,
} from "../../components/payments/ambassador-network-panel";

export type PaymentsOverview = {
  bookingsByStatus: Record<string, number>;
  bookingVolume: {
    orderCents: number;
    serviceFeeCents: number;
    totalChargeCents: number;
    platformFeeCents: number;
    count: number;
  };
  subscriptionsByStatus: Record<string, number>;
  subscribedUsers: number;
  trialUsers?: number;
  graceUsers?: number;
  specialistSaasByStatus?: Record<string, number>;
  marketplace_payments_enabled?: boolean;
  stripeSpecialists: Array<{ _id: string; count: number; withConnect: number }>;
  ambassadors: number;
  referredSpecialists: number;
  ambassadorAccruals?: Record<string, { count: number; totalCents: number }>;
  recentBookings: Array<Record<string, unknown>>;
  payoutOps?: {
    portalSpecialists: number;
    connectRail: number;
    platformRail: number;
    walletAvailableCents: number;
    clearedDueCents: number;
    missingPayoutDetails: number;
    dueCount: number;
  };
};

export type AdminBooking = {
  _id: string;
  status: string;
  scheduled_at: string;
  service_snapshot: { title: string; price_cents: number; currency: string };
  total_charge_cents?: number;
  service_fee_cents?: number;
  specialist_id?: { _id?: string; name?: string; kyc_status?: string };
  user_id?: { _id?: string; nickname?: string; email?: string };
  dispute_reason?: string;
  dispute_evidence_urls?: string[];
  dispute_specialist_evidence_urls?: string[];
  dispute_specialist_note?: string;
  dispute_resolved_at?: string;
  dispute_resolution?: string;
  dispute_frozen?: boolean;
  dispute_refund_cents?: number;
  payout_status?: "pending" | "sent" | "paid" | "failed";
  payout_failure_reason?: string;
};

export type AmbassadorsNetworkPayload = {
  ambassadors: AmbassadorRow[];
  recruits: RecruitRow[];
};

const emptyBookings = { data: [] as AdminBooking[], total: 0, page: 1, limit: 50 };
const emptyList = { data: [] as Record<string, unknown>[], total: 0, page: 1, limit: 50 };
const emptyAmbassadors: AmbassadorsNetworkPayload = { ambassadors: [], recruits: [] };

/** Overview is always loaded (KPI strip on every tab); other payloads are tab-scoped. */
export const paymentsPageLoader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  const tab = url.searchParams.get("tab") || "overview";
  const page = url.searchParams.get("page") || "1";
  const status = url.searchParams.get("status") || "";
  const specialistId = url.searchParams.get("specialistId") || "";

  const needsBookings = tab === "bookings";
  const needsSubscriptions = tab === "subscriptions";
  const needsAmbassadors = tab === "ambassadors";
  const needsAccruals = tab === "accruals";
  const needsSpecialistSubs = tab === "subscriptions";
  const needsReferrals = tab === "ambassadors";
  const needsReferralAccruals = tab === "ambassadors" || tab === "accruals";

  const [overviewRes, bookingsRes, subscriptionsRes, specialistSubsRes, ambassadorsRes, accrualsRes, referralsRes, referralAccrualsRes] =
    await Promise.all([
      axiosAuth
        .get<{ data: PaymentsOverview }>("/api/v1/stats/payments/overview")
        .then((r) => r.data.data)
        .catch(() => null),
      needsBookings
        ? axiosAuth
            .get<{ data: AdminBooking[]; total: number; page: number; limit: number }>(
              `/api/v1/stats/payments/bookings?page=${page}&limit=50${status ? `&status=${status}` : ""}${specialistId ? `&specialistId=${specialistId}` : ""}`,
            )
            .then((r) => r.data)
            .catch(() => emptyBookings)
        : Promise.resolve(emptyBookings),
      needsSubscriptions
        ? axiosAuth
            .get<{ data: Record<string, unknown>[]; total: number; page: number; limit: number }>(
              `/api/v1/stats/payments/subscriptions?page=${page}&limit=50${status ? `&status=${status}` : ""}`,
            )
            .then((r) => r.data)
            .catch(() => emptyList)
        : Promise.resolve(emptyList),
      needsSpecialistSubs
        ? axiosAuth
            .get<{ data: Record<string, unknown>[]; total: number; page: number; limit: number }>(
              `/api/v1/stats/payments/specialist-subscriptions?page=${page}&limit=50`,
            )
            .then((r) => r.data)
            .catch(() => emptyList)
        : Promise.resolve(emptyList),
      needsAmbassadors
        ? axiosAuth
            .get<{ data: AmbassadorsNetworkPayload }>("/api/v1/stats/payments/ambassadors")
            .then((r) => r.data.data)
            .catch(() => emptyAmbassadors)
        : Promise.resolve(emptyAmbassadors),
      needsAccruals
        ? axiosAuth
            .get<{ data: Record<string, unknown>[]; total: number }>(
              `/api/v1/stats/payments/ambassador-accruals?page=${page}&limit=50`,
            )
            .then((r) => r.data)
            .catch(() => emptyList)
        : Promise.resolve(emptyList),
      needsReferrals
        ? axiosAuth
            .get<{ data: Record<string, unknown> }>("/api/v1/specialists/admin/referrals")
            .then((r) => r.data.data)
            .catch(() => null)
        : Promise.resolve(null),
      needsReferralAccruals
        ? axiosAuth
            .get<{ data: Record<string, unknown>[]; total: number; page: number; limit: number }>(
              `/api/v1/stats/payments/referral-accruals?page=${page}&limit=50`,
            )
            .then((r) => r.data)
            .catch(() => emptyList)
        : Promise.resolve(emptyList),
    ]);

  return {
    tab,
    overview: overviewRes,
    bookings: bookingsRes,
    subscriptions: subscriptionsRes,
    specialistSubscriptions: specialistSubsRes,
    ambassadors: ambassadorsRes,
    accruals: accrualsRes,
    referrals: referralsRes,
    referralAccruals: referralAccrualsRes,
  };
};
