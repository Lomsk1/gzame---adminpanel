import { useEffect } from "react";
import { Navigate, Outlet, useLocation, useNavigation } from "react-router";
import useUserStore from "../../store/user/user";
import { canOpenPath, MODERATOR_HOME } from "../../features/auth/role-access";
import LoaderMain from "../loader/main-loader";
import { GlobalLoader } from "../loader/global-loader";
import MainSidebar from "../navigation/sidebar/sidebar";
import NavBarMain from "../navigation/navbar/nav";
import { Toaster } from "sonner";
import { useAdminLocaleStore } from "../../store/locale/locale";
import { useProductFlags } from "../../store/product/productFlags";
import { MarketplacePauseBanner } from "../admin/marketplace-pause-banner";

function AdminLocaleDocumentSync() {
  const locale = useAdminLocaleStore((s) => s.locale);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return null;
}

export default function RootLayout() {
  const navigation = useNavigation();
  const location = useLocation();
  const role = useUserStore((s) => s.user?.role);
  const isRefreshing = navigation.state === "loading" && !navigation.location;
  const loadFlags = useProductFlags((s) => s.load);

  useEffect(() => {
    void loadFlags();
  }, [loadFlags]);

  if (isRefreshing) return <LoaderMain />;
  if (role && !canOpenPath(role, location.pathname)) return <Navigate to={MODERATOR_HOME} replace />;

  return (
    <div className="flex min-h-screen bg-admin-bg text-admin-text selection:bg-admin-primary/30 font-sans">
      <AdminLocaleDocumentSync />
      <GlobalLoader />
      <MainSidebar />

      <div className="flex flex-col flex-1 min-w-0">
        <NavBarMain />

        <main className="flex-1 overflow-y-auto admin-page-enter">
          <div className="px-4 pt-4 sm:px-6">
            <MarketplacePauseBanner />
          </div>
          <Outlet />
        </main>
      </div>

      <Toaster
        theme="dark"
        toastOptions={{
          className:
            "bg-admin-panel! border! border-admin-border! text-admin-text! font-sans!",
        }}
      />
    </div>
  );
}
