import { useAdminT } from "../../store/locale/locale";

export type GeoMode = "declared" | "ip";

type Props = {
  mode: GeoMode;
  onChange: (mode: GeoMode) => void;
};

export function GeoModeToggle({ mode, onChange }: Props) {
  const { t } = useAdminT();
  return (
    <div className="inline-flex rounded-lg border border-admin-border bg-admin-elevated p-0.5">
      {(["declared", "ip"] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            mode === m
              ? "bg-admin-primary text-white"
              : "text-admin-text-dim hover:text-admin-text"
          }`}
        >
          {m === "declared"
            ? t("geo.mode.declared")
            : t("geo.mode.ip")}
        </button>
      ))}
    </div>
  );
}
