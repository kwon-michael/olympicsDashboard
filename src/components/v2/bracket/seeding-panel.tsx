"use client";

// ============================================
// SeedingPanel — set the Finals seeds (admin)
// ============================================
// Starts from the current seeds if the bracket has them, else from the final
// standings (tied teams are flagged: the tiebreakers are the admin's call).
// Move teams up or down, then SEED BRACKET.

import { useState } from "react";
import { readInputs, seedsFromStandings } from "@/lib/vo/bracket";
import { computeStandings } from "@/lib/vo/points";
import type { BracketData } from "@/lib/vo/queries";
import { resetBracket, seedBracket } from "@/lib/vo/actions/bracket";
import { useAction } from "@/lib/vo/use-action";
import { Notice, Panel, PixelButton, TeamSwatch } from "@/components/v2/ui";

export function SeedingPanel({ data }: { data: BracketData }) {
  const standings = computeStandings(data.teams, data.entries);
  const current = readInputs(data.nodes).seeds;
  const fromStandings = seedsFromStandings(standings);
  const [order, setOrder] = useState<string[]>(() => current ?? fromStandings);
  const action = useAction();
  const row = (id: string) => standings.find((s) => s.team.id === id);
  const changed = !current || order.some((id, i) => current[i] !== id);

  const move = (i: number, by: number) =>
    setOrder((o) => {
      const next = [...o];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });

  if (data.teams.length !== 6) return <Panel title="SEEDS"><Notice tone="info">The bracket needs exactly six teams.</Notice></Panel>;

  return (
    <Panel
      title="SEEDS"
      actions={
        <PixelButton size="sm" variant="ghost" onClick={() => setOrder(fromStandings)}>
          FROM STANDINGS
        </PixelButton>
      }
    >
      <ol className="space-y-2">
        {order.map((id, i) => {
          const r = row(id);
          return (
            <li key={id} className="flex items-center gap-3 bg-void px-3 py-2.5 ring-2 ring-inset ring-hairline">
              <span className="font-pixel w-4 text-[10px] text-signal">{i + 1}</span>
              <TeamSwatch color={r?.team.color ?? "#1D1710"} />
              <span className="min-w-0 flex-1 truncate text-sm text-bone">{r?.team.name}</span>
              <span className="text-xs text-dust tabular-nums">
                {r?.total ?? 0} PTS{r?.tied && <span className="font-pixel ml-2 text-[7px] text-[#F2C14E]">TIED</span>}
              </span>
              <span className="flex gap-1">
                <button className="font-pixel px-2 py-1 text-[9px] text-bone ring-2 ring-inset ring-hairline disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                  ^
                </button>
                <button className="font-pixel px-2 py-1 text-[9px] text-bone ring-2 ring-inset ring-hairline disabled:opacity-30" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                  v
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 space-y-3">
        {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <PixelButton loading={action.pending} disabled={!changed} onClick={() => action.run((c) => seedBracket(order, c))}>
            {current ? (changed ? "RE-SEED BRACKET" : "SEEDED") : "SEED BRACKET"}
          </PixelButton>
          {current && (
            <PixelButton variant="danger" loading={action.pending} onClick={() => action.run((c) => resetBracket(c))}>
              RESET BRACKET
            </PixelButton>
          )}
        </div>
      </div>
    </Panel>
  );
}
