import { create } from "zustand";
import axiosAuth from "../../helper/axios";

type ProductFlagsState = {
  loaded: boolean;
  marketplacePaymentsEnabled: boolean;
  load: () => Promise<void>;
};

export const useProductFlags = create<ProductFlagsState>((set, get) => ({
  loaded: false,
  marketplacePaymentsEnabled: false,
  load: async () => {
    if (get().loaded) return;
    try {
      const res = await axiosAuth.get<{
        data?: { snapshot?: { marketplace_payments_enabled?: boolean } };
      }>("/api/v1/stats/dashboard");
      set({
        loaded: true,
        marketplacePaymentsEnabled: Boolean(res.data?.data?.snapshot?.marketplace_payments_enabled),
      });
    } catch {
      set({ loaded: true, marketplacePaymentsEnabled: false });
    }
  },
}));

export function marketplacePaused(): boolean {
  return !useProductFlags.getState().marketplacePaymentsEnabled;
}
