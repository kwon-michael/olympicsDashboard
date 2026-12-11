"use client";

// The DUELS query for whoever is looking (lineups depend on who that is),
// plus the duels that aren't still hidden behind a draw that's unboxing.

import { useAppStore } from "@/lib/store";
import { useLive } from "@/lib/vo/live";
import { DUELS } from "@/lib/vo/queries";
import { useSpinPending } from "@/components/v2/unbox-reel";
import { duelView } from "@/components/v2/duels/duel-view";

export function useDuels() {
  const user = useAppStore((s) => s.user);
  const query = useLive(DUELS.key(user?.id ?? "public"), DUELS.tables, DUELS.fetch);
  const latest = query.data?.drawSpins[0] ?? null;
  const pending = useSpinPending(latest);
  const data = query.data;
  const views = data
    ? data.duels
        .map((m) => duelView(data, m))
        .filter((v) => !(pending && latest && v.drawSpinId === latest.id))
    : [];
  return { ...query, user, views };
}
