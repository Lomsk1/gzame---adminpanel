export type MarketplaceSuggestionCode =
  | "no_stripe"
  | "no_open_slots"
  | "no_priced_service"
  | "no_timed_service"
  | "bad_timezone"
  | "inactive_with_recent_demand"
  | "high_dispute_rate"
  | "missing_profile"
  | "must_change_password"
  | "trial_expired"
  | "subscription_inactive";

export type MarketplaceSuggestion = {
  code: MarketplaceSuggestionCode;
  severity: "critical" | "warning" | "info";
  specialistId?: string;
  specialistName?: string;
  title: string;
  count?: number;
  hrefHint: "booking_health" | "directory" | "payouts" | "detail";
};

export type MarketplaceLeaderboardRow = {
  specialistId: string;
  name: string;
  bookings: number;
  gmvCents: number;
  platformFeeCents: number;
  isActive: boolean;
  portal_enabled: boolean;
  stripe_connected: boolean;
  open_slots_next_14: number;
  issues: string[];
  avgRating: number | null;
  reviewCount: number;
};

export type MarketplaceAnalyticsData = {
  range: { from: string; to: string; bucket: string };
  summary: {
    bookingsTotal: number;
    bookingsByStatus: Record<string, number>;
    gmvCents: number;
    platformFeeCents: number;
    avgRating: number | null;
    reviewCount: number;
    readiness: {
      total: number;
      portal: number;
      unhealthy: number;
      badTimezone: number;
      noSlots: number;
      noStripe: number;
      trialActive?: number;
      saasActive?: number;
      trialExpiring7d?: number;
      inviteFailed?: number;
      passwordGate?: number;
      marketplace_payments_enabled?: boolean;
    };
    marketplace_payments_enabled?: boolean;
  };
  series: Array<{ bucket: string; bookings: number; gmvCents: number }>;
  leaderboard: MarketplaceLeaderboardRow[];
  suggestions: MarketplaceSuggestion[];
  /** specialistId → booking-health issue codes */
  issueIndex?: Record<string, string[]>;
};

export type MarketplaceAnalyticsResponse = {
  status: string;
  data: MarketplaceAnalyticsData;
};

export type SpecialistAdminStatsData = {
  specialistId: string;
  range: { from: string; to: string; bucket: string };
  summary: {
    bookingsTotal: number;
    bookingsByStatus: Record<string, number>;
    gmvCents: number;
    platformFeeCents: number;
    avgRating: number | null;
    reviewCount: number;
    disputeRate90d: number;
  };
  series: Array<{ bucket: string; bookings: number; gmvCents: number }>;
  lastBooking: {
    status: string;
    created_at: string;
    scheduled_at?: string;
    total_charge_cents: number;
  } | null;
  readiness: {
    _id: string;
    name: string;
    issues: string[];
    healthy: boolean;
    open_slots_next_14: number;
    stripe_connected: boolean;
    portal_enabled: boolean;
    dispute_rate_90d?: number;
  } | null;
};

export type SpecialistAdminStatsResponse = {
  status: string;
  data: SpecialistAdminStatsData;
};
