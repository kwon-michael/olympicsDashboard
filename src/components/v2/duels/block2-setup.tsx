"use client";

// ============================================
// Block2Setup — the squad games' matches (Block 3, Fri), from the draw (admin)
// ============================================
// Shows exactly what will be created before anything is saved: each team's
// two other-pool opponents it didn't draw, one per round.

import { useState } from "react";
import { block2Matches, drawState } from "@/lib/vo/duels";
import type { DuelsData } from "@/lib/vo/queries";
import { createBlock2 } from "@/lib/vo/actions/duels";
import { useAction } from "@/lib/vo/use-action";
import { FieldLabel, Notice, Panel, PixelButton, PixelInput, TeamSwatch } from "@/components/v2/ui";

/** Friday 8 Jan 2027, in the admin's own time zone. */
const DEFAULT_TIMES: Record<number, string> = { 1: "2027-01-08T19:30", 2: "2027-01-08T21:00" };

export function Block2Setup({ data }: { data: DuelsData }) {
  const state = drawState(data.teams, data.duels);
  const preview = state.nextA || state.problem ? [] : block2Matches(state.pairs);
  const rounds = [...new Set(preview.map((m) => m.round))];
  const [times, setTimes] = useState<Record<number, string>>(DEFAULT_TIMES);
  const action = useAction();
  const [saved, setSaved] = useState<number | null>(null);
  const team = (id: string) => data.teams.find((t) => t.id === id);

  return (
    <Panel title="SQUAD GAMES (BLOCK 3) FROM THE DRAW">
      {preview.length === 0 ? (
        <p className="text-sm text-dust">Finish the draw first.</p>
      ) : (
        <div className="space-y-5">
          {rounds.map((r) => (
            <div key={r} className="space-y-2">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <p className="font-pixel text-[9px] leading-none text-bone">ROUND {r}</p>
                <div className="w-56">
                  <FieldLabel htmlFor={`b2-time-${r}`}>START</FieldLabel>
                  <PixelInput
                    id={`b2-time-${r}`}
                    type="datetime-local"
                    value={times[r] ?? ""}
                    onChange={(e) => setTimes((t) => ({ ...t, [r]: e.target.value }))}
                  />
                </div>
              </div>
              <ul className="space-y-2">
                {preview
                  .filter((m) => m.round === r)
                  .map((m) => (
                    <li key={`${m.a}-${m.b}`} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 bg-void px-3 py-2.5 text-sm ring-2 ring-inset ring-hairline">
                      {[m.a, m.b].map((id, i) => (
                        <span key={id} className={i ? "order-3 flex items-center justify-end gap-2 text-right text-bone" : "flex items-center gap-2 text-bone"}>
                          <TeamSwatch color={team(id)?.color ?? "#1D1710"} />
                          {team(id)?.name}
                        </span>
                      ))}
                      <span className="font-pixel order-2 text-[9px] text-signal">VS</span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}

          {data.block2.length > 0 && <Notice tone="warn">{data.block2.length} squad matches already exist. Saving replaces them.</Notice>}
          {saved !== null && <Notice tone="info" onDismiss={() => setSaved(null)}>{saved} matches created.</Notice>}
          {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
          <PixelButton
            loading={action.pending}
            onClick={async () => {
              const r = await action.run((c) =>
                createBlock2(
                  rounds.map((round) => ({ round, scheduledAt: times[round] ? new Date(times[round]).toISOString() : null })),
                  c
                )
              );
              if (r.ok) setSaved(r.data.created);
            }}
          >
            CREATE SQUAD MATCHES
          </PixelButton>
        </div>
      )}
    </Panel>
  );
}
