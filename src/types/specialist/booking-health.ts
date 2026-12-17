export type BookingHealthIssue =
  | "inactive"
  | "portal_off"
  | "no_stripe"
  | "no_priced_service"
  | "no_timed_service"
  | "no_weekly_hours"
  | "bad_timezone"
  | "no_open_slots"
  | "slot_error"
  | "payments_paused"
  | "must_change_password"
  | "trial_expired"
  | "subscription_inactive";

export type BookingHealthWeekly = {
  day: number;
  enabled: boolean;
  start: string;
  end: string;
};

export type BookingHealthRow = {
  _id: string;
  name: string;
  isActive: boolean;
  portal_enabled: boolean;
  stripe_connected: boolean;
  timezone: string;
  timezone_canonical: string;
  timezone_valid: boolean;
  timezone_needs_fix: boolean;
  rest_minutes: number;
  /** @deprecated use rest_minutes */
  slot_minutes?: number;
  min_notice_hours: number;
  enabled_days: string[];
  weekly: BookingHealthWeekly[];
  blocked_ranges_count: number;
  blocked_ranges: Array<{ start: string; end: string; reason?: string }>;
  services: Array<{
    title: string;
    duration_minutes: number;
    price_cents?: number;
    currency?: string;
  }>;
  open_slots_next_14: number;
  slot_error: string | null;
  issues: BookingHealthIssue[];
  healthy: boolean;
  must_change_password?: boolean;
  invite_delivery_status?: string | null;
  trialStartedAt?: string | null;
  trialEndsAt?: string | null;
  specialistSubscriptionStatus?: string;
};

export type BookingHealthResponse = {
  status: string;
  data: {
    summary: {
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
    specialists: BookingHealthRow[];
  };
};
