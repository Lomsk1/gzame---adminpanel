import { create } from "zustand";

interface GlobalLoadingState {
  /** In-flight API requests (excluding `silent` ones). */
  pending: number;
  start: () => void;
  done: () => void;
}

export const useGlobalLoadingStore = create<GlobalLoadingState>((set) => ({
  pending: 0,
  start: () => set((s) => ({ pending: s.pending + 1 })),
  done: () => set((s) => ({ pending: Math.max(0, s.pending - 1) })),
}));
