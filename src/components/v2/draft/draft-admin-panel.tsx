"use client";

// ============================================
// DraftAdminPanel — the admin's controls under a draft board
// ============================================
// Admins can also act on any team's turn straight from the board's game
// buttons. This panel is for running the draft and fixing it: start, pause,
// lock, swap seeds, undo, re-spin, set a step by hand, change a done step,
// reset. Each is logged with who did it.

import { useState } from "react";
import Link from "next/link";
import { useAction } from "@/lib/vo/use-action";
import { availableGames, currentStep } from "@/lib/vo/draft";
import {
  overrideDoneStep,
  resetDraft,
  respinStep,
  setCurrentStep,
  setDraftStatus,
  swapSeeds,
  undoStep,
} from "@/lib/vo/actions/drafts";
import type { DraftData } from "@/lib/vo/queries";
import { FieldLabel, Notice, Panel, PixelButton, PixelSelect } from "@/components/v2/ui";

export function DraftAdminPanel({
  data,
  spinPending,
}: {
  data: DraftData;
  spinPending: boolean;
}) {
  const { draft, pool } = data;
  const action = useAction();
  const v = draft.version;
  const step = currentStep(draft);
  const done = draft.steps.filter((s) => s.status === "done");
  const last = done[done.length - 1];
  const open = draft.status !== "locked";
  const left = availableGames(draft.steps, pool);

  const [setGame, setSetGame] = useState("");
  const [overrideIdx, setOverrideIdx] = useState("");
  const [overrideGame, setOverrideGame] = useState("");

  const status = (move: Parameters<typeof setDraftStatus>[2]) => action.run(() => setDraftStatus(draft.id, v, move));

  return (
    <Panel title="ADMIN" edge="#F2C14E">
      <div className="space-y-5">
        {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}

        <div className="flex flex-wrap gap-2">
          {draft.status === "pending" && (
            <PixelButton loading={action.pending} onClick={() => status("start")}>
              START DRAFT
            </PixelButton>
          )}
          {draft.status === "in_progress" && (
            <PixelButton variant="outline" disabled={action.pending} onClick={() => status("pause")}>
              PAUSE
            </PixelButton>
          )}
          {draft.status === "paused" && (
            <PixelButton disabled={action.pending} onClick={() => status("resume")}>
              RESUME
            </PixelButton>
          )}
          {open ? (
            <PixelButton variant="outline" disabled={action.pending} onClick={() => status("lock")}>
              LOCK
            </PixelButton>
          ) : (
            <PixelButton variant="outline" disabled={action.pending} onClick={() => status("unlock")}>
              UNLOCK
            </PixelButton>
          )}
          {done.length === 0 && open && (
            <PixelButton variant="outline" disabled={action.pending} onClick={() => action.run(() => swapSeeds(draft.id, v))}>
              SWAP SEEDS
            </PixelButton>
          )}
          {done.length > 0 && open && (
            <PixelButton variant="outline" disabled={action.pending || spinPending} onClick={() => action.run(() => undoStep(draft.id, v))}>
              UNDO LAST MOVE
            </PixelButton>
          )}
          {last?.type === "random" && open && (
            <PixelButton
              variant="outline"
              disabled={action.pending || spinPending}
              onClick={() => {
                if (window.confirm("Open this game again? The current result is replaced (it stays in the log).")) {
                  action.run(() => respinStep(draft.id, v));
                }
              }}
            >
              RE-OPEN
            </PixelButton>
          )}
          <PixelButton variant="danger" disabled={action.pending} onClick={() => action.run((confirm) => resetDraft(draft.id, v, confirm))}>
            RESET
          </PixelButton>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {/* Set the current step by hand. */}
          {step && open && draft.status !== "pending" && (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (setGame) action.run(() => setCurrentStep(draft.id, v, setGame)).then((r) => r.ok && setSetGame(""));
              }}
            >
              <FieldLabel htmlFor="set-step">SET STEP {step.index + 1}</FieldLabel>
              <div className="flex gap-2">
                <PixelSelect id="set-step" value={setGame} onChange={(e) => setSetGame(e.target.value)}>
                  <option value="">Pick a game</option>
                  {left.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </PixelSelect>
                <PixelButton size="sm" type="submit" disabled={!setGame || action.pending}>
                  SET
                </PixelButton>
              </div>
            </form>
          )}

          {/* Change a done step. */}
          {done.length > 0 && open && (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (overrideIdx !== "" && overrideGame) {
                  action
                    .run(() => overrideDoneStep(draft.id, v, Number(overrideIdx), overrideGame))
                    .then((r) => r.ok && setOverrideGame(""));
                }
              }}
            >
              <FieldLabel htmlFor="override-step">CHANGE A DONE STEP</FieldLabel>
              <div className="flex flex-col gap-2 sm:flex-row">
                <PixelSelect id="override-step" value={overrideIdx} onChange={(e) => setOverrideIdx(e.target.value)}>
                  <option value="">Step</option>
                  {done.map((s) => (
                    <option key={s.index} value={s.index}>
                      {s.index + 1}: {s.type} {s.game ? `game ${s.game}` : ""} ({pool.find((g) => g.id === s.game_id)?.name})
                    </option>
                  ))}
                </PixelSelect>
                <PixelSelect value={overrideGame} onChange={(e) => setOverrideGame(e.target.value)}>
                  <option value="">New game</option>
                  {[...left, ...pool.filter((g) => g.id === draft.steps[Number(overrideIdx)]?.game_id)].map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </PixelSelect>
                <PixelButton size="sm" type="submit" disabled={overrideIdx === "" || !overrideGame || action.pending}>
                  CHANGE
                </PixelButton>
              </div>
            </form>
          )}
        </div>

        <Link href="/admin/matches" className="font-pixel inline-block text-[9px] text-signal hover:underline">
          ENTER RESULTS &gt;
        </Link>
      </div>
    </Panel>
  );
}
