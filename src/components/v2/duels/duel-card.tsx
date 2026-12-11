"use client";

// ============================================
// DuelCard — one Duel Night pairing: the five games and who plays each
// ============================================
// Lineups show only where this viewer may see them (RLS decides: their own
// team's as a captain, both as an admin, both for everyone after the reveal).
// When the reveal lands, both sides flip over game by game on every screen
// that was open; anyone arriving later just sees them.

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import type { DuelView } from "@/components/v2/duels/duel-view";
import { PHASE_LABEL } from "@/components/v2/duels/duel-view";
import { TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

const FRESH_MS = 30_000;

export function DuelCard({ view, title }: { view: DuelView; title?: string }) {
  const reduceMotion = useReducedMotion();
  const revealedAt = view.draft?.lineups_revealed_at ?? null;
  const [fresh] = useState(() => !!revealedAt && Date.now() - Date.parse(revealedAt) < FRESH_MS);
  // A reveal that happens while the card is open is fresh too.
  const [seenHidden] = useState(() => !revealedAt);
  const animate = !reduceMotion && (fresh || (seenHidden && !!revealedAt));

  const [high, low] = view.sides;
  const lineups = [view.lineup(high?.id), view.lineup(low?.id)];
  const swapped = (view.token?.used && (view.token.detail?.games as string[] | undefined)) || [];
  const player = (side: 0 | 1, gameId: string) => {
    const team = view.sides[side];
    const id = lineups[side]?.assignments?.[gameId];
    return id ? (team?.players.find((p) => p.id === id)?.name ?? "?") : null;
  };

  return (
    <section className="pixel-box m-1 bg-panel">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-hairline px-4 py-3">
        <p className="font-pixel text-[9px] leading-none text-dust">{title ?? "DUEL"}</p>
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "font-pixel px-2 py-1.5 text-[7px] leading-none ring-2 ring-inset",
              view.phase === "locked" ? "bg-signal text-void ring-signal" : view.phase === "revealed" ? "text-signal ring-signal" : "text-dust ring-hairline"
            )}
          >
            {PHASE_LABEL[view.phase]}
          </span>
          {view.draft && (
            <Link href={`/draft/${view.draft.id}`} className="font-pixel text-[9px] text-signal hover:underline">
              DRAFT &gt;
            </Link>
          )}
        </div>
      </header>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 pt-4">
        {[high, low].map((t, i) => (
          <div key={t?.id ?? i} className={cn("min-w-0", i === 1 && "order-3 text-right")}>
            <p className={cn("flex items-center gap-2 text-sm text-bone sm:text-base", i === 1 && "justify-end")}>
              <TeamSwatch color={t?.color ?? "#1D1710"} />
              <span className="truncate">{t?.name ?? "TBD"}</span>
            </p>
            {view.draft && (
              <p className="font-pixel mt-1.5 text-[7px] leading-none text-dust">{i === 0 ? "HIGH SEED" : "LOW SEED"}</p>
            )}
          </div>
        ))}
        <p className="font-pixel order-2 text-[10px] text-signal">VS</p>
      </div>

      <div className="p-4">
        {view.games.length === 0 ? (
          <p className="text-sm text-dust">{view.draft ? "Games still being drafted." : "No draft yet."}</p>
        ) : (
          <ol className="space-y-2">
            {view.games.map((g, row) => {
              const wasSwapped = swapped.includes(g.id);
              return (
                <li
                  key={g.id}
                  className={cn("grid grid-cols-[1fr_auto_1fr] items-center gap-3 bg-void px-3 py-2.5 ring-2 ring-inset", wasSwapped ? "ring-[#F2C14E]" : "ring-hairline")}
                >
                  {([0, 1] as const).map((side) => {
                    const name = player(side, g.id);
                    return (
                      <motion.span
                        key={`${side}-${name ?? "hidden"}`}
                        initial={animate && name && view.phase !== "building" ? { rotateX: 90, opacity: 0 } : false}
                        animate={{ rotateX: 0, opacity: 1 }}
                        transition={{ delay: 0.3 + row * 0.35 + side * 0.15, duration: 0.35 }}
                        className={cn(
                          "min-w-0 truncate text-sm",
                          side === 1 && "order-3 text-right",
                          name ? (view.phase === "building" ? "text-dust" : "text-bone") : "font-pixel text-[9px] text-dust/60"
                        )}
                      >
                        {name ?? "? ? ?"}
                      </motion.span>
                    );
                  })}
                  <span className="order-2 text-center">
                    <span className="font-pixel block text-[7px] leading-none text-dust">GAME {g.game}</span>
                    <span className="mt-1 block max-w-[9rem] truncate text-xs text-signal">{g.name}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        {swapped.length === 2 && (
          <p className="font-pixel mt-3 text-[8px] leading-relaxed text-[#F2C14E]">
            SWAP USED: {view.games.find((g) => g.id === swapped[0])?.name} &lt;&gt; {view.games.find((g) => g.id === swapped[1])?.name}
          </p>
        )}
      </div>
    </section>
  );
}
