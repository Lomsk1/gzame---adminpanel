import { createBrowserRouter } from "react-router";
import LoginPage from "./pages/login/login";
import HomePage from "./pages/home/home";
import RootLayout from "./components/layout/root";
import { loginAction } from "./features/auth/auth.actions";
import { requireAdmin } from "./features/auth/auth.utils";
import { adminOnlyLoader } from "./features/auth/role-access";
import UsersPage from "./pages/users/users";
import SignupIpIntelPage from "./pages/users/ip-intel";
import CountryChangesPage from "./pages/users/country-changes";
import { dashboardLoader } from "./features/stats/dashboard.loaders";
import { signupIpIntelLoader } from "./features/users/signup-ip.loaders";
import AIGeminiPage from "./pages/ai/ai";
import { geminiAction } from "./features/ai/ai.actions";
import DeviPromptPage from "./pages/ai/devi-prompt/page";
import { deviPromptPageLoader } from "./features/devi-prompt/devi-prompt.loaders";
import DeviPerformancePage from "./pages/ai/devi-performance/page";
import { deviRuntimePageLoader } from "./features/devi-runtime/devi-runtime.loaders";
import { AIInstructionLoader } from "./features/ai/ai.loaders";
import AIGeminiLogsPage from "./pages/ai/log/ai-logs";
import { userStatsLoader } from "./features/stats/user.loaders";
import LevelConfigPage from "./pages/level/page";
import { levelConfigLoader } from "./features/level/level.loaders";
import { levelConfigActions } from "./features/level/level.actions";
import QuestionPage from "./pages/question/page";
import { questionsLoader } from "./features/questions/questions.loaders";
import { questionsAction } from "./features/questions/question.actions";
import AnswersPage from "./pages/answer/page";
import { answersLoader } from "./features/answers/answers.loaders";
import QuestsPage from "./pages/quest/page";
import { questsLoader } from "./features/quests/quests.loaders";
import { questTemplateAction } from "./features/quests/quests.actions";
import ActiveQuestsPage from "./pages/quest-daily/page";
import { questsDailyLoader } from "./features/quests-daily/quest-daily.loaders";
import AdminChatPage from "./pages/chat/page";
import { chatsRoomsLoader } from "./features/chat/chats.loaders";
import { GlobalRouteError } from "./components/error/element";
import { chatActions } from "./features/chat/chat.actions";
import SpecialistsPage from "./pages/specialists/page";
import SpecialistFormPage from "./pages/specialists/form-page";
import {
  specialistFormPageLoader,
  specialistsPageLoader,
} from "./features/specialists/specialists.loaders";
import { specialistsPageAction } from "./features/specialists/specialists-page.actions";
import BookingHealthPage from "./pages/specialists/booking-health";
import { bookingHealthPageLoader } from "./features/specialists/booking-health.loaders";
import NotificationBroadcastPage from "./pages/notification-broadcast/page";
import GrowthPage from "./pages/growth/page";
import RiskPage from "./pages/risk/page";
import LifecyclePage from "./pages/lifecycle/page";
import AppVersionPage from "./pages/app-version/page";
import { appVersionPageLoader } from "./features/app-version/app-version.loaders";
import LegalTermsPage from "./pages/legal/page";
import { legalTermsPageLoader } from "./features/legal/legal-terms.loaders";
import SystemChecksPage from "./pages/system-checks/page";
import JobsPage from "./pages/jobs/page";
import AnalyticsPage from "./pages/analytics/page";
import AuditLogPage from "./pages/audit-log/page";
import OpsInboxPage from "./pages/ops-inbox/page";
import { opsInboxPageLoader } from "./features/ops-inbox/ops-inbox.loaders";
import ModerationPage from "./pages/moderation/page";
import SupportInboxPage from "./pages/support/page";
import WikiPage from "./pages/wiki/page";
import { wikiPageLoader } from "./features/wiki/wiki.loaders";
import { wikiPageAction } from "./features/wiki/wiki.actions";
import BlogPage from "./pages/blog/page";
import { blogPageLoader } from "./features/blog/blog.loaders";
import { blogPageAction } from "./features/blog/blog.actions";
import AiMemoryPage from "./pages/ai/memory/page";
import { aiMemoryLoader } from "./features/ai-memory/ai-memory.loaders";
import AiOverviewPage from "./pages/ai/overview/page";
import { aiOverviewLoader } from "./features/ai-overview/ai-overview.loaders";
import AiExpensesPage from "./pages/ai/expenses/page";
import { aiExpensesLoader } from "./features/ai-expenses/ai-expenses.loaders";
import PaymentsPage from "./pages/payments/page";
import { paymentsPageLoader } from "./features/payments/payments.loaders";
import ReportsPage from "./pages/reports/page";
import { reportsPageLoader } from "./features/reports/reports.loaders";


export const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
    action: loginAction,
    errorElement: <GlobalRouteError />,
  },
  {
    path: "/",
    element: <RootLayout />,
    errorElement: <GlobalRouteError />,
    loader: async () => {
      return await requireAdmin();
    },
    children: [
      {
        index: true,
        element: <HomePage />,
        loader: adminOnlyLoader(dashboardLoader)
      },
      {
        path: 'users',
        element: <UsersPage />,
        loader: userStatsLoader
      },
      {
        path: 'users/ip-intel',
        element: <SignupIpIntelPage />,
        loader: signupIpIntelLoader,
      },
      {
        path: "users/country-changes",
        element: <CountryChangesPage />,
      },
      {
        path: "ai",
        children: [
          {
            path: "overview",
            element: <AiOverviewPage />,
            loader: adminOnlyLoader(aiOverviewLoader),
          },
          {
            path: "expenses",
            element: <AiExpensesPage />,
            loader: adminOnlyLoader(aiExpensesLoader),
          },
          {
            path: "devi-prompt",
            element: <DeviPromptPage />,
            loader: adminOnlyLoader(deviPromptPageLoader),
          },
          {
            path: "devi-performance",
            element: <DeviPerformancePage />,
            loader: adminOnlyLoader(deviRuntimePageLoader),
          },
          {
            path: "memory",
            element: <AiMemoryPage />,
            loader: adminOnlyLoader(aiMemoryLoader),
          },
          {
            index: true,
            element: <AIGeminiPage />,
            action: geminiAction,
            loader: adminOnlyLoader(AIInstructionLoader),
          },
          {
            path: "logs",
            element: <AIGeminiLogsPage />,
            loader: adminOnlyLoader(async () => null),
          },
        ],
      },
      {
        path: 'levels',
        element: <LevelConfigPage />,
        loader: adminOnlyLoader(levelConfigLoader),
        action: levelConfigActions
      },
      {
        path: 'questions',
        element: <QuestionPage />,
        loader: adminOnlyLoader(questionsLoader),
        action: questionsAction
      },
      {
        path: "answers",
        element: <AnswersPage />,
        loader: adminOnlyLoader(answersLoader)
      },
      {
        path: "quests",
        element: <QuestsPage />,
        loader: adminOnlyLoader(questsLoader),
        action: questTemplateAction
      },
      {
        path: "daily-quests",
        element: <ActiveQuestsPage />,
        loader: adminOnlyLoader(questsDailyLoader)
      },
      {
        path: "rooms",
        element: <AdminChatPage />,
        loader: chatsRoomsLoader,
        action: chatActions
      },
      {
        path: "specialists",
        element: <SpecialistsPage />,
        loader: adminOnlyLoader(specialistsPageLoader),
        action: specialistsPageAction,
      },
      {
        path: "specialists/booking",
        element: <BookingHealthPage />,
        loader: adminOnlyLoader(bookingHealthPageLoader),
      },
      {
        path: "specialists/new",
        element: <SpecialistFormPage />,
        loader: adminOnlyLoader(specialistFormPageLoader),
      },
      {
        path: "specialists/:id/edit",
        element: <SpecialistFormPage />,
        loader: adminOnlyLoader(specialistFormPageLoader),
      },
      {
        path: "payments",
        element: <PaymentsPage />,
        loader: adminOnlyLoader(paymentsPageLoader),
      },
      {
        path: "reports",
        element: <ReportsPage />,
        loader: adminOnlyLoader(reportsPageLoader),
      },
      {
        path: "ops-inbox",
        element: <OpsInboxPage />,
        loader: adminOnlyLoader(opsInboxPageLoader),
      },
      {
        path: "moderation",
        element: <ModerationPage />,
      },
      {
        path: "support",
        element: <SupportInboxPage />,
      },
      {
        path: "growth",
        element: <GrowthPage />,
        loader: adminOnlyLoader(async () => null),
      },
      {
        path: "risk",
        element: <RiskPage />,
      },
      {
        path: "lifecycle",
        element: <LifecyclePage />,
        loader: adminOnlyLoader(async () => null),
      },
      {
        path: "notification-broadcast",
        element: <NotificationBroadcastPage />,
        loader: adminOnlyLoader(async () => null),
      },
      {
        path: "system-checks",
        element: <SystemChecksPage />,
        loader: adminOnlyLoader(async () => null),
      },
      {
        path: "jobs",
        element: <JobsPage />,
      },
      {
        path: "analytics",
        element: <AnalyticsPage />,
      },
      {
        path: "audit-log",
        element: <AuditLogPage />,
      },
      {
        path: "legal",
        element: <LegalTermsPage />,
        loader: adminOnlyLoader(legalTermsPageLoader),
      },
      {
        path: "app-version",
        element: <AppVersionPage />,
        loader: adminOnlyLoader(appVersionPageLoader),
      },
      {
        path: "wiki",
        element: <WikiPage />,
        loader: adminOnlyLoader(wikiPageLoader),
        action: wikiPageAction,
      },
      {
        path: "blog",
        element: <BlogPage />,
        loader: adminOnlyLoader(blogPageLoader),
        action: blogPageAction,
      },
    ]
  },
]);
