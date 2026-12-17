/** Category for specialists (e.g. "Coach", "Therapist") - title in en/ka/ru/ja */
export interface SpecialistCategory {
  _id: string;
  title: { en: string; ka: string; ru?: string; ja?: string };
  created_at?: string;
  updated_at?: string;
}

export interface SpecialistCategoryListResponse {
  status: string;
  data: SpecialistCategory[];
  total?: number;
}

/** Specialist - avatar, name, bio, categories, link, booking, order, tags, specialty, isActive */
export interface Specialist {
  _id: string;
  avatar?: string;
  name: string;
  bio: string;
  categories: SpecialistCategory[] | string[];
  link: string;
  booking: string;
  /** Display/promotion order (lower = higher). */
  order?: number;
  tags?: string[];
  specialty?: string;
  isActive?: boolean;
  portal_enabled?: boolean;
  invite_code?: string;
  /** Stable code this specialist shares to recruit other specialists. */
  referral_code?: string;
  suggested_spheres?: string[];
  /** Admin: see all client Life Map spheres + custom areas regardless of share. */
  full_client_access?: boolean;
  kyc_status?: 'none' | 'pending' | 'verified' | 'rejected';
  trust_tier?: 'T0' | 'T1' | 'T2';
  reserve_pct?: number;
  dispute_rate_90d?: number;
  services?: {
    title: string;
    duration_minutes: number;
    price_cents?: number;
    currency?: string;
    description?: string;
    featured?: boolean;
  }[];
  monthly_client_limit?: number;
  /** ISO 3166-1 alpha-2 country codes. */
  countries?: string[];
  /** Languages the specialist works in (en, ka, ru, ja). */
  languages?: string[];
  user_id?: string;
  /** Portal plan state (admin view). provider "admin" = complimentary grant. */
  specialistSubscriptionStatus?: string;
  specialistSubscriptionProvider?: "stripe" | "apple" | "google" | "admin" | "none";
  specialistSubscriptionExpiresAt?: string | null;
  trialStartedAt?: string | null;
  trialEndsAt?: string | null;
  portal_user_email?: string;
  invite_delivery_status?: string | null;
  must_change_password?: boolean;
  stripe_connect_account_id?: string;
  booking_availability?: {
    timezone?: string;
    rest_minutes?: number;
    slot_minutes?: number;
    min_notice_hours?: number;
    weekly?: Array<{ day: number; enabled: boolean; start: string; end: string }>;
  };
  booking_blocked_ranges?: Array<{ start: string; end: string; reason?: string }>;
  /** @deprecated Always treat as true — every specialist can recruit. */
  is_ambassador?: boolean;
  ambassador_country_code?: string;
  ambassador_referral_code?: string;
  referred_by_specialist_id?: string;
  referred_by_specialist?: { _id: string; name: string };
  legal_name?: string;
  entity_type?: string;
  tax_id?: string;
  tax_country?: string;
  address_line1?: string;
  address_city?: string;
  address_postal_code?: string;
  address_country?: string;
  /** Auto = derive from country; force Connect or platform (manual N26/Wise). */
  payout_rail_override?: "auto" | "connect" | "platform";
  payout_method?: "none" | "bank" | "wise" | "payoneer" | "other";
  payout_details?: {
    account_holder?: string;
    iban?: string;
    bank_name?: string;
    routing_number?: string;
    account_number?: string;
    account_type?: "checking" | "savings";
    wise_email?: string;
    payoneer_email?: string;
    other?: string;
    currency?: string;
  };
  created_at?: string;
  updated_at?: string;
}

export interface SpecialistListResponse {
  status: string;
  data: Specialist[];
  total?: number;
}
