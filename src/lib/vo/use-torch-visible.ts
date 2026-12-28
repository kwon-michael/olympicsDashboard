"use client";

import { useAppStore } from "@/lib/store";
import { useLive } from "@/lib/vo/live";
import { SETTINGS } from "@/lib/vo/queries";

/** False while an admin has Torch Run hidden, unless you're an admin. */
export function useTorchVisible(): boolean {
  const role = useAppStore((s) => s.user?.role);
  const { data: settings } = useLive(SETTINGS.key, SETTINGS.tables, SETTINGS.fetch);
  return !settings?.torch_hidden || role === "admin";
}
