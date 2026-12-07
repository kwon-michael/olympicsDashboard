import { create } from "zustand";
import type { User } from "@/lib/types";

// Client-only UI state. Event state does not live here: it lives in the
// database and every screen reads it through useLive (lib/vo/live.ts).
interface AppState {
  /** The signed-in user's profile, hydrated by AuthProvider. */
  user: User | null;
  setUser: (user: User | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));
