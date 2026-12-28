"use client";

// ============================================
// /duels — Duel Night: the draw, the pairings and their lineups
// ============================================

import { StandingsTabs } from "@/components/v2/standings-tabs";
import { useDuels } from "@/components/v2/duels/use-duels";
import { DrawBoard } from "@/components/v2/duels/draw-board";
import { DuelCard } from "@/components/v2/duels/duel-card";
import { LoadingBlock, PageHeading } from "@/components/v2/ui";

export default function DuelsPage() {
  const { data, views, isLoading } = useDuels();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <StandingsTabs />
      <PageHeading kicker="FRIDAY" title="DUEL NIGHT" />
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
    </div>
  );
}
