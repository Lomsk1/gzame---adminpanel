export type SignupIpFlag =
  | "MULTI_ACCOUNT"
  | "HIGH_VOLUME"
  | "ALL_PENDING"
  | "LOW_VERIFICATION"
  | "FRESH_BURST";

export type SignupIpCluster = {
  /** Short hash prefix (cluster id). Legacy field name kept for older UI. */
  ip: string;
  clusterId?: string;
  count: number;
  activeCount: number;
  blockedCount: number;
  inactiveCount: number;
  pendingPsychotypeCount: number;
  unverifiedEmailCount: number;
  earliestSignup: string;
  latestSignup: string;
  flags: SignupIpFlag[];
  nicknames: string[];
  emails: string[];
};

export type SignupIpClustersSummary = {
  totalGroups: number;
  sharedIpGroups: number;
  highVolumeGroups: number;
  freshBurstGroups: number;
  maxAccountsOnIp: number;
  totalAccountsInGroups: number;
};

export type SignupIpClustersResponse = {
  status: string;
  result: number;
  total: number;
  page: number;
  limit: number;
  summary: SignupIpClustersSummary;
  data: SignupIpCluster[];
};

export type SignupIpPeerUser = {
  _id: string;
  nickname: string;
  email: string;
  status: "active" | "blocked" | "inactive" | string;
  psychotype?: string;
  subPsychotype?: string;
  currentLevel: number;
  currentStreakDays: number;
  email_activation: boolean;
  isSubscribed?: boolean;
  created_at: string;
  role?: string;
  /** @deprecated Cluster id alias from API. */
  signup_ip?: string;
  signup_ip_cluster?: string;
};

export type SignupIpPeersResponse = {
  status: string;
  result: number;
  flags: SignupIpFlag[];
  data: SignupIpPeerUser[];
};
