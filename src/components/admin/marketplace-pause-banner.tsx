import { PauseCircle } from "lucide-react";
import { useAdminT } from "../../store/locale/locale";
import { useProductFlags } from "../../store/product/productFlags";

export function MarketplacePauseBanner({ parked }: { parked?: boolean }) {
  const { t } = useAdminT();
  const enabled = useProductFlags((s) => s.marketplacePaymentsEnabled);
  const loaded = useProductFlags((s) => s.loaded);
  if (!loaded || enabled) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-100">
      <PauseCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        {parked ? t("marketplace.pause.parked") : t("marketplace.pause.banner")}
      </p>
    </div>
  );
}
