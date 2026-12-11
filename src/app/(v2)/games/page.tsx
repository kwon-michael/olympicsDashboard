"use client";

// ============================================
// /games — the rulebook (locked until the rules are written)
// ============================================
// Public. For now a locked stage: every game is a sealed cartridge. When the
// rules are ready, each cartridge opens to that game's rules.

import { PixelIcon } from "@/components/v2/pixel-icons";
import { useLive } from "@/lib/vo/live";
import { EVENT_INFO } from "@/lib/vo/queries";
import type { GameCategory } from "@/lib/vo/types";

const SHELVES: { category: GameCategory; label: string }[] = [
  { category: "block1", label: "BLOCK 1 · MAIN GAMES" },
  { category: "block2", label: "BLOCK 2 · SQUAD GAMES" },
  { category: "duel", label: "BLOCK 3 · DUELS" },
  { category: "finals", label: "FINALS DAY" },
];

const HAZARD = {
  backgroundImage:
    "repeating-linear-gradient(-45deg, var(--color-gold) 0 14px, var(--color-void) 14px 28px)",
};

export default function GamesPage() {
  const { data } = useLive(EVENT_INFO.key, EVENT_INFO.tables, EVENT_INFO.fetch);
  const games = (data?.games ?? []).filter((g) => g.active);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      {/* The locked banner */}
      <div className="h-3" style={HAZARD} aria-hidden />
      <div className="flex flex-col items-center gap-5 border-x-4 border-gold/60 bg-void px-4 py-12 text-center">
        <PixelIcon name="lock" className="h-14 w-14 text-gold sm:h-16 sm:w-16" />
        <p className="font-pixel text-[9px] leading-none text-gold">STAGE LOCKED</p>
        <h1 className="text-lg leading-tight text-bone sm:text-3xl">THE RULEBOOK</h1>
        <p className="font-pixel pixel-blink text-[9px] leading-none text-dust sm:text-[10px]">
          STILL BEING WRITTEN. CHECK BACK SOON
        </p>
      </div>
      <div className="h-3" style={HAZARD} aria-hidden />

      {/* Sealed cartridges, one per game */}
      <div className="mt-12 flex flex-col gap-10">
        {SHELVES.map((shelf) => {
          // The surprise finals games aren't readable by the public, so their
          // cartridges are drawn as ??? whether or not the rows came back.
          const list =
            shelf.category === "finals"
              ? [
                  ...[1, 2, 3].map((n) => ({ id: `surprise-${n}`, name: "???" })),
                  ...games.filter((g) => g.id === "jeopardy"),
                ]
              : games.filter((g) => g.category === shelf.category);
          if (list.length === 0) return null;
          return (
            <section key={shelf.category}>
              <p className="font-pixel mb-4 text-[8px] leading-none text-dust">{shelf.label}</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {list.map((g) => (
                  <div
                    key={g.id}
                    className="relative flex min-h-28 flex-col justify-between border-2 border-dashed border-dust/30 bg-panel p-3 opacity-70"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold uppercase leading-tight text-dust">
                        {g.name}
                      </p>
                      <PixelIcon name="lock" className="h-4 w-4 shrink-0 text-dust/70" />
                    </div>
                    <div className="space-y-1.5" aria-hidden>
                      <div className="h-1.5 w-full bg-hairline" />
                      <div className="h-1.5 w-4/5 bg-hairline" />
                      <div className="h-1.5 w-3/5 bg-hairline" />
                    </div>
                    <span className="font-pixel absolute bottom-2 right-2 -rotate-6 border-2 border-gold/70 px-1.5 py-1 text-[7px] leading-none text-gold/90">
                      SOON
                    </span>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
