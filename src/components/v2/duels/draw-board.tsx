"use client";

// ============================================
// DrawBoard — Wednesday's duel draw
// ============================================
// Pool A down one side, who each drew from Pool B beside them. While a draw
// is unboxing, its pair (and the automatic last one) stays hidden until the
// reel stops, so no screen spoils it. Admins get the controls.

import { useState } from "react";
import { drawState, type Pair } from "@/lib/vo/duels";
import type { DuelsData } from "@/lib/vo/queries";
import { drawNext, resetDraw, setDrawPairs } from "@/lib/vo/actions/duels";
import { useAction } from "@/lib/vo/use-action";
import { UnboxReel, useSpinPending } from "@/components/v2/unbox-reel";
import { duelView } from "@/components/v2/duels/duel-view";
import { FieldLabel, Notice, Panel, PixelButton, PixelSelect, TeamSwatch } from "@/components/v2/ui";

export function DrawBoard({ data, admin = false }: { data: DuelsData; admin?: boolean }) {
  const latest = data.drawSpins[0] ?? null;
  const pending = useSpinPending(latest);
  const state = drawState(data.teams, data.duels);
  const hiddenSpin = pending ? latest?.id : null;
  const pairs = state.pairs.filter((p) => {
    const m = data.duels.find((x) => x.team_a_id === p.a || x.team_b_id === p.a);
    return !m || !hiddenSpin || duelView(data, m).drawSpinId !== hiddenSpin;
  });
  const team = (id: string) => data.teams.find((t) => t.id === id);
  const action = useAction();
  const [manual, setManual] = useState(false);

  return (
    <Panel title="THE DRAW">
      {state.problem ? (
        <Notice tone="info">{state.problem}</Notice>
      ) : (
        <div className="space-y-5">
          <ul className="space-y-2">
            {state.poolA.map((a) => {
              const pair = pairs.find((p) => p.a === a.id);
              const b = pair ? team(pair.b) : undefined;
              return (
                <li key={a.id} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 bg-void px-3 py-3 ring-2 ring-inset ring-hairline">
                  <span className="flex min-w-0 items-center gap-2 text-sm text-bone">
                    <TeamSwatch color={a.color} />
                    <span className="truncate">{a.name}</span>
                  </span>
                  <span className="font-pixel text-[9px] text-signal">VS</span>
                  <span className="flex min-w-0 items-center justify-end gap-2 text-right text-sm">
                    {b ? (
                      <>
                        <span className="truncate text-bone">{b.name}</span>
                        <TeamSwatch color={b.color} />
                      </>
                    ) : (
                      <span className="font-pixel text-[9px] text-dust/60">? ? ?</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>

          {latest && (pending || state.nextA) && <UnboxReel key={latest.id} spin={latest} />}

          {admin && (
            <div className="space-y-3">
              {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
              <div className="flex flex-wrap gap-2">
                {state.nextA && (
                  <PixelButton loading={action.pending} disabled={pending} onClick={() => action.run(() => drawNext())}>
                    {pending ? "DRAWING..." : `DRAW FOR ${state.nextA.name.toUpperCase()}`}
                  </PixelButton>
                )}
                <PixelButton variant="outline" onClick={() => setManual((m) => !m)}>
                  {manual ? "CLOSE" : "SET BY HAND"}
                </PixelButton>
                {state.pairs.length > 0 && (
                  <PixelButton variant="danger" loading={action.pending} onClick={() => action.run((c) => resetDraw(c))}>
                    RESET DRAW
                  </PixelButton>
                )}
              </div>
              {manual && <ManualPairs data={data} onDone={() => setManual(false)} />}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

function ManualPairs({ data, onDone }: { data: DuelsData; onDone: () => void }) {
  const state = drawState(data.teams, data.duels);
  const [pick, setPick] = useState<Record<string, string>>(() => Object.fromEntries(state.pairs.map((p) => [p.a, p.b])));
  const action = useAction();
  const chosen = Object.values(pick).filter(Boolean);
  const complete = state.poolA.every((a) => pick[a.id]) && new Set(chosen).size === chosen.length;

  return (
    <div className="space-y-3 bg-void p-3 ring-2 ring-inset ring-hairline">
      {state.poolA.map((a) => (
        <div key={a.id}>
          <FieldLabel htmlFor={`pair-${a.id}`}>{a.name.toUpperCase()} VS</FieldLabel>
          <PixelSelect id={`pair-${a.id}`} value={pick[a.id] ?? ""} onChange={(e) => setPick((p) => ({ ...p, [a.id]: e.target.value }))}>
            <option value="">Pick a Pool B team</option>
            {state.poolB.map((b) => (
              <option key={b.id} value={b.id} disabled={chosen.includes(b.id) && pick[a.id] !== b.id}>
                {b.name}
              </option>
            ))}
          </PixelSelect>
        </div>
      ))}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      <PixelButton
        disabled={!complete}
        loading={action.pending}
        onClick={async () => {
          const pairs: Pair[] = state.poolA.map((a) => ({ a: a.id, b: pick[a.id] }));
          const r = await action.run((c) => setDrawPairs(pairs, c));
          if (r.ok) onDone();
        }}
      >
        SAVE PAIRS
      </PixelButton>
    </div>
  );
}
