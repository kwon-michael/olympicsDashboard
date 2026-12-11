"use client";

// ============================================
// SecretPick — locking in a choice: Block 1's secret choice, or a Block 2
// pick, for a captain (or an admin for them)
// ============================================
// Pick a game, LOCK IN, and a countdown (10s, or 5s on duels) starts during which the
// choice can be taken back. When it runs out the choice is stamped LOCKED and
// the screen waits for the other captain. Once both are locked the server
// settles the step and every screen plays the reveal (AgreeReveal).
//
// The countdown runs on the server's clock from the stored lock-in time, so a
// reload mid-countdown picks up where it was, and the server refuses a late
// take-back whatever this screen shows.

import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { LIVE_KEY } from "@/lib/vo/live";
import { useAction } from "@/lib/vo/use-action";
import { lockInChoice, revokeChoice, settleSecretStep } from "@/lib/vo/actions/drafts";
import { finalAt } from "@/lib/vo/draft";
import { useServerNow } from "@/lib/vo/use-server-clock";
import type { VoDraftSecret, VoGame, VoTeam } from "@/lib/vo/types";
import { Notice, Panel, PixelButton, TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

/** How often a waiting screen asks the server to settle the step. */
const SETTLE_POLL_MS = 3000;

export function SecretPick({
  draftId,
  games,
  team,
  opponent,
  mine,
  theirs,
  isAdmin,
  disabledReason,
  actions,
  pickLabel,
  revokeMs,
}: {
  draftId: string;
  /** The games on offer. */
  games: VoGame[];
  /** The team choosing on this screen. */
  team: VoTeam;
  opponent: VoTeam | undefined;
  mine: VoDraftSecret | undefined;
  /** The other team's lock-in: admins only (captains can't read it). */
  theirs: VoDraftSecret | undefined;
  isAdmin: boolean;
  /** Why choosing isn't open right now (paused, frozen…), if it isn't. */
  disabledReason: string | null;
  actions?: ReactNode;
  /**
   * For a ban or pick (not a secret choice): what's being chosen, e.g.
   * "PICK GAME 1". There's no other team to wait for: it settles once final.
   */
  pickLabel?: string;
  /** How long a lock-in can be taken back for (lockInMs of the template). */
  revokeMs: number;
}) {
  const action = useAction();
  const queryClient = useQueryClient();
  // Show the new state the moment the server accepts it, rather than waiting
  // for the realtime update to come round.
  const refresh = () => queryClient.invalidateQueries({ queryKey: [LIVE_KEY] });
  const reduceMotion = useReducedMotion();
  const [selected, setSelected] = useState<string | null>(null);

  const lockAt = mine ? finalAt(mine, revokeMs) : null;
  const now = useServerNow(lockAt);
  const phase: "choosing" | "countdown" | "locked" = !mine ? "choosing" : now < lockAt! ? "countdown" : "locked";
  const msLeft = lockAt ? Math.max(lockAt - now, 0) : revokeMs;
  const chosen = games.find((g) => g.id === (mine?.game_id ?? selected));

  // Locked and waiting: ask the server to settle now, and every few seconds,
  // in case the other screen that would have asked has gone away.
  const locked = phase === "locked";
  useEffect(() => {
    if (!locked) return;
    const settle = () => {
      settleSecretStep(draftId).catch(() => {});
    };
    settle();
    const timer = setInterval(settle, SETTLE_POLL_MS);
    return () => clearInterval(timer);
  }, [locked, draftId]);

  // The stamp animates only when the lock happens on screen, not on a reload
  // long after.
  const [stampFresh] = useState(() => phase !== "locked");

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <TeamSwatch color={team.color} />
          {pickLabel
            ? `${isAdmin ? team.name.toUpperCase() : "YOUR TEAM"}: ${pickLabel}`
            : isAdmin
              ? `${team.name.toUpperCase()}'S CHOICE`
              : "YOUR CHOICE"}
        </span>
      }
      actions={actions}
      edge={phase === "choosing" ? undefined : team.color}
    >
      <div className="space-y-5">
        {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}

        {phase === "choosing" && (
          <>
            <div className={cn("grid gap-2", games.length % 3 === 0 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
              {games.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  disabled={!!disabledReason}
                  onClick={() => setSelected(g.id)}
                  aria-pressed={selected === g.id}
                  className={cn(
                    "pixel-press flex min-h-20 items-center justify-center px-3 py-4 text-center text-sm ring-2 ring-inset disabled:opacity-40",
                    selected === g.id
                      ? "bg-signal text-void ring-signal"
                      : "bg-void text-bone ring-hairline hover:ring-signal"
                  )}
                >
                  {g.name}
                </button>
              ))}
            </div>
            {disabledReason ? (
              <p className="font-pixel text-center text-[9px] leading-relaxed text-dust">{disabledReason.toUpperCase()}</p>
            ) : (
              <PixelButton
                size="lg"
                className="w-full"
                disabled={!selected}
                loading={action.pending}
                onClick={() => selected && action.run(() => lockInChoice(draftId, team.id, selected)).then(refresh)}
              >
                {chosen ? `LOCK IN ${chosen.name.toUpperCase()}` : "PICK A GAME"}
              </PixelButton>
            )}
          </>
        )}

        {phase === "countdown" && chosen && (
          <div className="space-y-4 text-center">
            <p className="font-pixel text-[9px] leading-none text-dust">LOCKING IN</p>
            <p className="text-lg text-bone sm:text-xl">{chosen.name}</p>
            <motion.p
              key={Math.ceil(msLeft / 1000)}
              initial={reduceMotion ? false : { scale: 1.6, opacity: 0.3 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className={cn(
                "font-pixel text-5xl leading-none tabular-nums sm:text-6xl",
                msLeft <= 3000 ? "text-[#F07050]" : "text-signal"
              )}
            >
              {Math.ceil(msLeft / 1000)}
            </motion.p>
            {/* The bar empties as the window closes. */}
            <div className="h-3 w-full bg-hairline">
              <div
                className={cn("h-full", msLeft <= Math.min(3000, revokeMs / 2) ? "bg-[#E4572E]" : "bg-signal")}
                style={{ width: `${(msLeft / revokeMs) * 100}%` }}
              />
            </div>
            <PixelButton
              variant="outline"
              size="lg"
              className="w-full"
              loading={action.pending}
              onClick={() => action.run(() => revokeChoice(draftId, team.id)).then(refresh)}
            >
              TAKE IT BACK
            </PixelButton>
          </div>
        )}

        {phase === "locked" && chosen && (
          <div className="space-y-5 text-center">
            <div className="relative flex min-h-28 items-center justify-center bg-void px-4 py-6" style={{ boxShadow: `inset 0 0 0 4px ${team.color}` }}>
              <p className="text-lg text-bone sm:text-xl">{chosen.name}</p>
              <motion.span
                initial={stampFresh && !reduceMotion ? { scale: 3, opacity: 0, rotate: -20 } : false}
                animate={{ scale: 1, opacity: 1, rotate: -8 }}
                transition={{ type: "spring", stiffness: 420, damping: 16 }}
                className="font-pixel absolute right-3 top-3 border-4 border-[#E4572E] px-2 py-1.5 text-[11px] leading-none text-[#F07050] sm:text-sm"
              >
                LOCKED
              </motion.span>
            </div>
            {pickLabel ? (
              <p className="font-pixel pixel-blink text-center text-[10px] leading-relaxed text-bone sm:text-xs">REVEALING...</p>
            ) : (
              <OpponentStatus opponent={opponent} theirs={theirs} isAdmin={isAdmin} now={now} revokeMs={revokeMs} />
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}

function OpponentStatus({
  opponent,
  theirs,
  isAdmin,
  now,
  revokeMs,
}: {
  opponent: VoTeam | undefined;
  theirs: VoDraftSecret | undefined;
  isAdmin: boolean;
  now: number;
  revokeMs: number;
}) {
  const name = (opponent?.name ?? "The other team").toUpperCase();
  // Captains can't see the other choice, so to them the other team is picking
  // until the reveal. Admins can see where it's at.
  let text = `${name} IS STILL PICKING`;
  if (isAdmin && theirs) text = now < finalAt(theirs, revokeMs) ? `${name} IS LOCKING IN` : "SETTLING...";
  return (
    <p className="font-pixel flex items-center justify-center gap-2 text-[10px] leading-relaxed text-bone sm:text-xs">
      {opponent && <TeamSwatch color={opponent.color} />}
      <span className="pixel-blink">{text}</span>
    </p>
  );
}
