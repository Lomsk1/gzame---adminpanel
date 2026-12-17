export interface RecentAnswer {
  _id: string;
  user_id: {
    _id: string;
    nickname: string;
  };
  finalPsychotype: string;
  subPsychotype?: string;
  geminiVote: string;
  created_at: string;
}

export type CountryStatRow = {
  _id: string;
  count: number;
};

export type GeoSummary = {
  known: number;
  unknown: number;
  countries: number;
};

export interface DashboardStats {
  vitalSigns: {
    _id: string | null;
    avgStreak: number;
    globalEnergy: number;
    totalAwakened: number;
    questSuccess: number;
  };
  psychotypeBalance: PsychotypeBalance[];
  funnelData: {
    name: string;
    value: number;
  }[];
  recentAnswers: RecentAnswer[];
  snapshot?: {
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
    subscribers: number;
    freeUsers?: number;
    trialUsers?: number;
    trialExpiredUnpaid?: number;
    graceUsers?: number;
    marketplace_payments_enabled?: boolean;
    specialists: number;
    dau: number;
    wau: number;
    mau: number;
    stickiness: number;
  };
  growthSeries?: { bucket: string; signups: number }[];
  geo?: {
    declared: CountryStatRow[];
    ip: CountryStatRow[];
    declaredSummary: GeoSummary;
    ipSummary: GeoSummary;
  };
  subscriptionMix?: CountryStatRow[];
}

export interface DashboardAPIResponse {
  status: "success";
  data: DashboardStats;
}

export interface PsychotypeBalance {
  subject: string;
  primary: number;
  secondary: number;
}
