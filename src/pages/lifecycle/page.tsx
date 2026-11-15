import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { LineChart, Megaphone } from "lucide-react";
import { AdminPageHeader, AdminPageShell } from "../../components/admin";
import { useAdminT } from "../../store/locale/locale";
import type { AdminMessages } from "../../i18n/translations";
import { BroadcastWorkspace } from "../../features/notification-broadcast/broadcast-workspace";

type Tab = "analytics" | "compose";

const TABS: { id: Tab; labelKey: keyof AdminMessages; icon: typeof LineChart }[] = [
  { id: "analytics", labelKey: "lifecycle.analytics", icon: LineChart },
  { id: "compose", labelKey: "lifecycle.compose", icon: Megaphone },
];

export default function LifecyclePage() {
  const { t } = useAdminT();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = searchParams.get("tab") === "compose" ? "compose" : "analytics";

  const section = useMemo(() => (tab === "compose" ? "compose" : "history"), [tab]);

  const setTab = (next: Tab) => {
    const p = new URLSearchParams(searchParams);
    if (next === "analytics") p.delete("tab");
    else p.set("tab", next);
    setSearchParams(p, { replace: true });
  };

  return (
    <AdminPageShell className="space-y-5">
      <AdminPageHeader
        title={t("pages.lifecycle.title")}
        description={t("pages.lifecycle.subtitle")}
        icon={<Megaphone className="h-5 w-5" />}
        actions={
          <div className="flex rounded-lg border border-admin-border bg-admin-panel p-0.5">
            {TABS.map(({ id, labelKey, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === id ? "bg-admin-primary text-white" : "text-admin-text-dim hover:text-admin-text"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t(labelKey)}
              </button>
            ))}
          </div>
        }
      />

      <BroadcastWorkspace
        section={section}
        embedded
        onOpenCompose={() => setTab("compose")}
      />
    </AdminPageShell>
  );
}
