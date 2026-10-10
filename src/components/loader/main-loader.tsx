import { useAdminT } from "../../store/locale/locale";

export default function LoaderMain() {
  const { t } = useAdminT();
  return (
    <div className="flex min-h-screen w-screen items-center justify-center bg-admin-bg font-sans text-admin-text">
      <div className="admin-fade-in flex flex-col items-center gap-4">
        <div className="relative h-12 w-12">
          <span className="absolute inset-0 rounded-full border-2 border-admin-border" />
          <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-admin-primary border-r-admin-accent" />
          <span className="absolute inset-[14px] animate-pulse rounded-full bg-admin-primary/70 shadow-[0_0_16px_rgba(45,212,191,0.6)]" />
        </div>
        <span className="text-sm font-semibold text-admin-text-dim">{t("common.loading")}</span>
      </div>
    </div>
  );
}
