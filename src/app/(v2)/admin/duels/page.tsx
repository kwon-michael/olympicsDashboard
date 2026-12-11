"use client";

// ============================================
// /admin/duels — the draw, Block 2 from it, and the duel lineups
// ============================================

import { useDuels } from "@/components/v2/duels/use-duels";
import { DrawBoard } from "@/components/v2/duels/draw-board";
import { Block2Setup } from "@/components/v2/duels/block2-setup";
import { DuelAdmin } from "@/components/v2/duels/duel-admin";
import { LoadingBlock, PageHeading, Panel } from "@/components/v2/ui";

export default function AdminDuelsPage() {
  const { data, views, isLoading } = useDuels();

  return (
    <>
      <PageHeading kicker="CONTROL PANEL" title="DUELS" />
      {isLoading || !data ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <DrawBoard data={data} admin />
            <Block2Setup data={data} />
          </div>
          <Panel title="LINEUPS">
            {views.length === 0 ? (
              <p className="text-sm text-dust">No duels yet.</p>
            ) : (
              <div className="grid gap-8 lg:grid-cols-2">
                {views.map((v, i) => (
                  <DuelAdmin key={v.match.id} view={v} title={`DUEL ${i + 1}`} />
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
