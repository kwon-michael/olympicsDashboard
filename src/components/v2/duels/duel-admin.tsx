"use client";

// ============================================
// DuelAdmin — one duel's lineup controls (admin)
// ============================================

import { useState } from "react";
import type { DuelView } from "@/components/v2/duels/duel-view";
import { DuelCard } from "@/components/v2/duels/duel-card";
import { LineupBuilder } from "@/components/v2/duels/lineup-builder";
import { hideLineups, restoreSwap, revealLineups, setLineupsLocked, setSwapWindow } from "@/lib/vo/actions/duels";
import { useAction } from "@/lib/vo/use-action";
import { Notice, PixelButton, TeamSwatch } from "@/components/v2/ui";

export function DuelAdmin({ view, title }: { view: DuelView; title: string }) {
  const action = useAction();
  const [editing, setEditing] = useState(false);
  const d = view.draft;
  const ready = view.sides.map((t) => !!view.lineup(t?.id)?.submitted_at);

  return (
    <div className="space-y-3">
      <DuelCard view={view} title={title} />
      {d && view.draftDone && (
        <div className="space-y-3 px-1">
          <div className="flex flex-wrap gap-4">
            {view.sides.map((t, i) => (
              <span key={t?.id ?? i} className="font-pixel flex items-center gap-2 text-[8px] leading-none text-dust">
                <TeamSwatch color={t?.color ?? "#1D1710"} />
                {ready[i] ? <span className="text-signal">LINEUP IN</span> : "WAITING"}
              </span>
            ))}
          </div>
          {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
          <div className="flex flex-wrap gap-2">
            {view.phase === "building" && (
              <PixelButton size="sm" loading={action.pending} disabled={!ready.every(Boolean)} onClick={() => action.run(() => revealLineups(d.id))}>
                REVEAL
              </PixelButton>
            )}
            {view.phase === "revealed" && (
              <>
                <PixelButton size="sm" variant={d.swap_window_open ? "outline" : "primary"} loading={action.pending} onClick={() => action.run(() => setSwapWindow(d.id, !d.swap_window_open))}>
                  {d.swap_window_open ? "CLOSE SWAP WINDOW" : "OPEN SWAP WINDOW"}
                </PixelButton>
                <PixelButton size="sm" loading={action.pending} onClick={() => action.run(() => setLineupsLocked(d.id, true))}>
                  LOCK
                </PixelButton>
                <PixelButton size="sm" variant="ghost" loading={action.pending} onClick={() => action.run((c) => hideLineups(d.id, c))}>
                  HIDE AGAIN
                </PixelButton>
              </>
            )}
            {view.phase === "locked" && (
              <PixelButton size="sm" variant="outline" loading={action.pending} onClick={() => action.run((c) => setLineupsLocked(d.id, false, c))}>
                UNLOCK
              </PixelButton>
            )}
            {view.token?.used && view.phase !== "locked" && (
              <PixelButton size="sm" variant="ghost" loading={action.pending} onClick={() => action.run(() => restoreSwap(d.id))}>
                GIVE SWAP BACK
              </PixelButton>
            )}
            <PixelButton size="sm" variant="ghost" onClick={() => setEditing((e) => !e)}>
              {editing ? "CLOSE" : "EDIT LINEUPS"}
            </PixelButton>
          </div>
          {d.swap_window_open && !view.token?.used && <Notice tone="warn">Swap window open for {view.sides[0]?.name}.</Notice>}
          {editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              {view.sides.map(
                (t) =>
                  t && (
                    <div key={t.id} className="bg-void p-3 ring-2 ring-inset ring-hairline">
                      <p className="font-pixel mb-3 flex items-center gap-2 text-[9px] leading-none text-bone">
                        <TeamSwatch color={t.color} />
                        {t.name.toUpperCase()}
                      </p>
                      <LineupBuilder view={view} team={t} isAdmin />
                    </div>
                  )
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
