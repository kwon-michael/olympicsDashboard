"use client";

// ============================================
// /games — the rulebook
// ============================================
// Public. Every game is a cartridge; pick one and its rules open below its
// shelf. The words live in lib/vo/rules.ts. A game with no rules there, and
// the surprise Finals Day games, stay locked.

import { useState } from "react";
import { PixelIcon } from "@/components/v2/pixel-icons";
import { PageHeading, Panel } from "@/components/v2/ui";
import { useLive } from "@/lib/vo/live";
import { EVENT_INFO } from "@/lib/vo/queries";
import { FALL_GUYS, RULES, type GameRules } from "@/lib/vo/rules";
import type { GameCategory, VoEarner } from "@/lib/vo/types";

const SHELVES: { category: GameCategory; label: string }[] = [
  { category: "block1", label: "BLOCK 1 · MAIN GAMES" },
  { category: "block2", label: "BLOCK 2 · SQUAD GAMES" },
  { category: "duel", label: "BLOCK 3 · DUELS + FALL GUYS" },
  { category: "finals", label: "FINALS DAY" },
];

interface Cartridge {
  id: string;
  name: string;
  rules: GameRules | null;
}

function signed(n: number) {
  return n > 0 ? `+${n}` : `${n}`;
}

function Locked({ name }: { name: string }) {
  return (
    <div className="relative flex min-h-24 flex-col justify-between border-2 border-dashed border-dust/30 bg-panel p-3 opacity-70">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold uppercase leading-tight text-dust">{name}</p>
        <PixelIcon name="lock" className="h-4 w-4 shrink-0 text-dust/70" />
      </div>
      <span className="font-pixel absolute bottom-2 right-2 -rotate-6 border-2 border-gold/70 px-1.5 py-1 text-[7px] leading-none text-gold/90">
        SOON
      </span>
    </div>
  );
}

function Rules({ game, earners }: { game: Cartridge; earners: Map<string, VoEarner> }) {
  const rules = game.rules!;
  const bonuses = (rules.bonuses ?? []).map((k) => earners.get(k)).filter((e): e is VoEarner => !!e?.active);
  return (
    <Panel title={game.name.toUpperCase()} className="mt-4" edge="var(--color-signal-deep)">
      <p className="font-pixel text-[8px] leading-relaxed text-signal sm:text-[9px]">{rules.format}</p>
      <p className="mt-4 text-sm text-bone">
        <span className="font-pixel mr-2 text-[8px] text-gold">TO WIN</span>
        {rules.win}
      </p>
      <ul className="mt-4 space-y-2 text-sm leading-relaxed text-dust">
        {rules.rules.map((r) => (
          <li key={r} className="flex gap-2">
            <span className="text-signal-deep" aria-hidden>
              ▸
            </span>
            {r}
          </li>
        ))}
      </ul>
      {bonuses.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {bonuses.map((b) => (
            <span key={b.key} className="border-2 border-hairline px-2 py-1 text-xs text-bone">
              <span className="text-gold">{signed(b.points)}</span> {b.label.replace(/^[A-Za-z ]+: /, "")}
            </span>
          ))}
        </div>
      )}
    </Panel>
  );
}

export default function GamesPage() {
  const { data } = useLive(EVENT_INFO.key, EVENT_INFO.tables, EVENT_INFO.fetch);
  const games = (data?.games ?? []).filter((g) => g.active);
  const earners = new Map((data?.earners ?? []).map((e) => [e.key, e]));
  const [open, setOpen] = useState<string | null>(null);

  const shelf = (category: GameCategory): (Cartridge | { id: string; name: string; mystery: true })[] => {
    const list: Cartridge[] = games
      .filter((g) => g.category === category && (category !== "finals" || g.id === "jeopardy"))
      .map((g) => ({ id: g.id, name: g.name, rules: RULES[g.id] ?? null }));
    if (category === "duel") list.push({ id: "fall-guys", name: FALL_GUYS.name, rules: FALL_GUYS });
    // The surprise finals games aren't readable by the public, so they're
    // drawn as ??? whether or not the rows came back.
    if (category === "finals") return [...[1, 2, 3].map((n) => ({ id: `surprise-${n}`, name: "???", mystery: true as const })), ...list];
    return list;
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeading kicker="THE RULEBOOK" title="HOW EVERY GAME IS PLAYED" />

      <div className="flex flex-col gap-10">
        {SHELVES.map(({ category, label }) => {
          const list = shelf(category);
          if (list.length === 0) return null;
          const chosen = list.find((g) => g.id === open && !("mystery" in g) && g.rules) as Cartridge | undefined;
          return (
            <section key={category}>
              <p className="font-pixel mb-4 text-[8px] leading-none text-dust">{label}</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {list.map((g) => {
                  if ("mystery" in g || !g.rules) return <Locked key={g.id} name={g.name} />;
                  const on = g.id === open;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      aria-expanded={on}
                      onClick={() => setOpen(on ? null : g.id)}
                      className={`flex min-h-24 flex-col justify-between border-2 p-3 text-left transition-colors ${
                        on ? "border-signal bg-signal/10" : "border-hairline bg-panel hover:border-dust"
                      }`}
                    >
                      <p className="text-sm font-semibold uppercase leading-tight text-bone">{g.name}</p>
                      <p className="font-pixel text-[7px] leading-none text-dust">{on ? "▾ CLOSE" : "▸ RULES"}</p>
                    </button>
                  );
                })}
              </div>
              {chosen && <Rules game={chosen} earners={earners} />}
            </section>
          );
        })}
      </div>
    </div>
  );
}
