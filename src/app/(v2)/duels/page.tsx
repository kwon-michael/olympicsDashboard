"use client";

// ============================================
// /duels — Duel Night: the draw, the pairings and their lineups
// ============================================

import { StandingsPage } from "@/components/v2/standings-page";
import { useDuels } from "@/components/v2/duels/use-duels";
import { DrawBoard } from "@/components/v2/duels/draw-board";
import { DuelCard } from "@/components/v2/duels/duel-card";
import { LoadingBlock } from "@/components/v2/ui";

export default function DuelsPage() {
  const { data, views, isLoading } = useDuels();

  return (
    <StandingsPage kicker="WED – THU · BLOCK 2" title="DUELS" sub="Drawn live on Wednesday. Play yours by Thursday at 11 PM.">
      {isLoading || !data ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-6">
          <DrawBoard data={data} />
          {views.length > 0 && (
            <div className="grid gap-6 lg:grid-cols-3">
              {views.map((v, i) => (
                <DuelCard key={v.match.id} view={v} title={`DUEL ${i + 1}`} />
              ))}
            </div>
          )}
        </div>
      )}
    </StandingsPage>
  );
}
