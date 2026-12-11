"use client";

// ============================================
// ResultEditor — who won each game, and the points that earns
// ============================================
// Tap the winner of each game. Once the series is decided, SAVE RESULT writes
// its points to the leaderboard as one save (voidable whole from the points
// ledger) and the match goes final. Before that, saving keeps the games
// recorded so far and the match shows as live; Block 2's game 3 spin opens
// once games 1 and 2 are in at 1-1.

import { useMemo, useState } from "react";
import { useAction } from "@/lib/vo/use-action";
import { saveResult } from "@/lib/vo/actions/matches";
import { playOrder } from "@/lib/vo/draft";
import { resolvePointsInput, signed } from "@/lib/vo/points";
import { matchLabel, readResult, resultAwards, seriesFormat, seriesState } from "@/lib/vo/results";
import type { VoDraft, VoEarner, VoGame, VoMatch, VoTeam } from "@/lib/vo/types";
import { Notice, PixelButton, TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

export function ResultEditor({
  match,
  draft,
  teamById,
  games,
  earners,
  onDone,
}: {
  match: VoMatch;
  draft: VoDraft | undefined;
  teamById: Map<string, VoTeam>;
  games: VoGame[];
  earners: VoEarner[];
  onDone: () => void;
}) {
  const action = useAction();
  const stored = readResult(match.result);
  const [winners, setWinners] = useState<(string | null)[]>(stored.games ?? []);
  const a = match.team_a_id!;
  const b = match.team_b_id!;
  const format = seriesFormat(match.block)!;
  const state = seriesState(match.block, winners, a, b);
  const slots = Math.max(state.gamesInPlay, winners.length, 1);

  const gameNames = useMemo(() => {
    const byId = new Map(games.map((g) => [g.id, g.name]));
    const order = draft ? playOrder(draft.steps) : [];
    return (n: number) => byId.get(order.find((p) => p.game === n)?.gameId ?? "") ?? null;
  }, [draft, games]);

  const preview = useMemo(() => {
    const totals = new Map<string, number>();
    for (const award of resultAwards(match.block, winners, a, b, matchLabel(match), gameNames)) {
      const r = resolvePointsInput({ earnerKey: award.earnerKey }, earners);
      if (r.ok) totals.set(award.teamId, (totals.get(award.teamId) ?? 0) + r.values.amount);
    }
    return totals;
  }, [match, winners, a, b, gameNames, earners]);

  const setGame = (i: number, teamId: string | null) => {
    const next = [...winners];
    while (next.length <= i) next.push(null);
    next[i] = next[i] === teamId ? null : teamId;
    // Clearing a game clears the ones after it, so there's never a gap.
    if (!next[i]) next.length = i;
    setWinners(next);
  };

  const dirty = JSON.stringify(winners) !== JSON.stringify(stored.games ?? []);

  return (
    <div className="space-y-4 bg-void p-4 ring-2 ring-inset ring-hairline">
      <p className="font-pixel text-[8px] leading-none text-dust">
        {format.firstTo === null ? `ALL ${format.games} PLAYED` : format.games === 1 ? "ONE GAME" : `BEST OF ${format.games}`}
      </p>
      <ol className="space-y-2">
        {Array.from({ length: Math.min(slots, format.games) }, (_, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <span className="font-pixel w-28 shrink-0 text-[8px] leading-snug text-dust">
              GAME {i + 1}
              {gameNames(i + 1) ? <span className="block text-bone">{gameNames(i + 1)!.toUpperCase()}</span> : null}
            </span>
            {[a, b].map((id) => {
              const t = teamById.get(id);
              const on = winners[i] === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setGame(i, id)}
                  disabled={i > 0 && !winners[i - 1]}
                  className={cn(
                    "pixel-press flex min-h-11 items-center gap-2 px-3 py-2 text-sm ring-2 ring-inset disabled:opacity-30",
                    on ? "bg-signal text-void ring-signal" : "bg-panel text-bone ring-hairline hover:ring-signal"
                  )}
                >
                  <TeamSwatch color={t?.color ?? "#000"} />
                  {t?.name ?? "?"}
                  {on && <span className="font-pixel text-[8px]">WON</span>}
                </button>
              );
            })}
          </li>
        ))}
      </ol>

      <div className="font-pixel flex flex-wrap items-center gap-x-6 gap-y-2 text-[9px] leading-relaxed">
        <span className="text-bone">
          {teamById.get(a)?.name.toUpperCase()} {state.winsA} - {state.winsB} {teamById.get(b)?.name.toUpperCase()}
        </span>
        {state.decided ? (
          <span className="text-signal">
            POINTS:{" "}
            {[a, b].map((id) => `${teamById.get(id)?.name.toUpperCase()} ${signed(preview.get(id) ?? 0)}`).join("  ")}
          </span>
        ) : (
          <span className="text-dust">NOT DECIDED</span>
        )}
      </div>

      {state.problem && <Notice>{state.problem}</Notice>}
      {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
      {stored.pointsBatchId && (
        <Notice tone="info">
          Points already awarded. Saving a change replaces them.
        </Notice>
      )}

      <div className="flex flex-wrap gap-2">
        <PixelButton
          disabled={!!state.problem || action.pending || (!dirty && (!state.decided || !!stored.pointsBatchId))}
          loading={action.pending}
          onClick={() =>
            action.run((confirm) => saveResult(match.id, winners, confirm)).then((r) => {
              if (r.ok && r.data.decided) onDone();
            })
          }
        >
          {state.decided ? "SAVE RESULT + POINTS" : "SAVE SO FAR"}
        </PixelButton>
        <PixelButton variant="ghost" onClick={onDone}>
          CLOSE
        </PixelButton>
      </div>
    </div>
  );
}
