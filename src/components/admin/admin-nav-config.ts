import type { LucideIcon } from "lucide-react";
import {
  Flag,
  LayoutDashboard,
  BookOpen,
  Brain,
  Sparkles,
  ScrollText,
  Users,
  TrendingUp,
  HelpCircle,
  Sprout,
  Shield,
  Megaphone,
  ClipboardList,
  Target,
  CalendarDays,
  MessageSquare,
  Stethoscope,
  CreditCard,
  AlertTriangle,
  Rocket,
  Wand2,
  Cpu,
  Newspaper,
  Activity,
  CalendarClock,
  ShieldCheck,
  ShieldAlert,
  Inbox,
  LifeBuoy,
  LineChart,
  Timer,
  Gauge,
  Coins,
  FileText,
} from "lucide-react";
import type { AdminMessages } from "../../i18n/translations";
import { canOpenPath } from "../../features/auth/role-access";

/** Exact pathname match (avoid parent routes lighting up child routes). */
export const NAV_EXACT_MATCH = new Set([
  "/",
  "/ai",
  "/specialists",
  "/users",
]);

export type NavLinkDef = {
  to: string;
  labelKey: keyof AdminMessages;
  icon: LucideIcon;
};

export type NavGroupDef = {
  labelKey: keyof AdminMessages;
  links: NavLinkDef[];
};

/**
 * Sidebar order: operations first (specialists / subscriptions), then users,
 * product content, AI tooling, growth systems.
 */
export const ADMIN_NAV_GROUPS: NavGroupDef[] = [
  {
    labelKey: "nav.groups.overview",
    links: [
      { to: "/", labelKey: "nav.dashboard", icon: LayoutDashboard },
      { to: "/analytics", labelKey: "nav.analytics", icon: LineChart },
      { to: "/growth", labelKey: "nav.growth", icon: Sprout },
    ],
  },
  {
    labelKey: "nav.groups.specialists",
    links: [
      { to: "/specialists", labelKey: "nav.specialists", icon: Stethoscope },
      { to: "/specialists/booking", labelKey: "nav.bookingHealth", icon: CalendarClock },
    ],
  },
  {
    labelKey: "nav.groups.marketplace",
    links: [
      { to: "/payments", labelKey: "nav.payments", icon: CreditCard },
      { to: "/ops-inbox", labelKey: "nav.opsInbox", icon: Inbox },
      { to: "/reports", labelKey: "nav.reports", icon: AlertTriangle },
    ],
  },
  {
    labelKey: "nav.groups.users",
    links: [
      { to: "/users", labelKey: "nav.users", icon: Users },
      { to: "/users/ip-intel", labelKey: "nav.ipIntel", icon: Flag },
      { to: "/levels", labelKey: "nav.levels", icon: TrendingUp },
      { to: "/lifecycle", labelKey: "nav.lifecycle", icon: Megaphone },
    ],
  },
  {
    labelKey: "nav.groups.community",
    links: [
      { to: "/risk", labelKey: "nav.risk", icon: Shield },
      { to: "/moderation", labelKey: "nav.moderation", icon: ShieldAlert },
      { to: "/support", labelKey: "nav.support", icon: LifeBuoy },
      { to: "/rooms", labelKey: "nav.chat", icon: MessageSquare },
    ],
  },
  {
    labelKey: "nav.groups.ai",
    links: [
      // Hub first, then DEVI tools together, then knowledge/memory, then oracle/ops.
      { to: "/ai/overview", labelKey: "nav.aiOverview", icon: Cpu },
      { to: "/ai/expenses", labelKey: "nav.aiExpenses", icon: Coins },
      { to: "/ai/devi-prompt", labelKey: "nav.deviPrompt", icon: Wand2 },
      { to: "/ai/devi-performance", labelKey: "nav.deviRuntime", icon: Gauge },
      { to: "/wiki", labelKey: "nav.wiki", icon: BookOpen },
      { to: "/ai/memory", labelKey: "nav.aiMemory", icon: Brain },
      { to: "/ai", labelKey: "nav.aiOracle", icon: Sparkles },
      { to: "/ai/logs", labelKey: "nav.aiLogs", icon: ScrollText },
    ],
  },
  {
    labelKey: "nav.groups.psychometry",
    links: [
      { to: "/questions", labelKey: "nav.questions", icon: HelpCircle },
      { to: "/answers", labelKey: "nav.answers", icon: ClipboardList },
    ],
  },
  {
    labelKey: "nav.groups.quests",
    links: [
      { to: "/quests", labelKey: "nav.quests", icon: Target },
      { to: "/daily-quests", labelKey: "nav.dailyQuests", icon: CalendarDays },
    ],
  },
  {
    labelKey: "nav.groups.content",
    links: [{ to: "/blog", labelKey: "nav.blog", icon: Newspaper }],
  },
  {
    labelKey: "nav.groups.system",
    links: [
      { to: "/system-checks", labelKey: "nav.systemChecks", icon: Activity },
      { to: "/jobs", labelKey: "nav.jobs", icon: Timer },
      { to: "/audit-log", labelKey: "nav.auditLog", icon: ShieldCheck },
      { to: "/legal", labelKey: "nav.legal", icon: FileText },
      { to: "/app-version", labelKey: "nav.appVersion", icon: Rocket },
    ],
  },
];

export function navGroupsForRole(role: unknown): NavGroupDef[] {
  return ADMIN_NAV_GROUPS.map((g) => ({ ...g, links: g.links.filter((l) => canOpenPath(role, l.to)) })).filter(
    (g) => g.links.length > 0,
  );
}

export const ADMIN_PANEL_CLASS =
  "rounded-xl border border-admin-border bg-admin-card shadow-[var(--shadow-admin)]";
