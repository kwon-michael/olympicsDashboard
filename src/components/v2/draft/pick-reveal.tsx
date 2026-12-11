"use client";

// ============================================
// PickReveal — a locked-in pick, announced to everyone
// ============================================
// When a lock-in ban or pick settles (Block 2), every screen that's open gets
// the moment: the team, what it's choosing, then the game slammed in. It
// clears itself after a few seconds; the draft order keeps the record.

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { DraftStep, VoGame, VoTeam } from "@/lib/vo/types";
import { TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

/** How long after a pick settles it stays on screen. */
const SHOW_MS = 12_000;

/** The newest lock-in pick still fresh enough to announce, if any. */
export function freshPick(steps: DraftStep[]): DraftStep | null {
  const done = steps.filter((s) => (s.type === "pick" || s.type === "ban") && s.status === "done" && s.acted_at && !s.overridden_by);
  const last = done.sort((a, b) => Date.parse(b.acted_at!) - Date.parse(a.acted_at!))[0];
  return last && Date.now() - Date.parse(last.acted_at!) < SHOW_MS ? last : null;
}

export function PickReveal({ step, game, team }: { step: DraftStep; game: VoGame | undefined; team: VoTeam | undefined }) {
  const reduceMotion = useReducedMotion();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const left = SHOW_MS - (Date.now() - Date.parse(step.acted_at ?? ""));
    const timer = setTimeout(() => setVisible(false), Math.max(left, 0));
    return () => clearTimeout(timer);
  }, [step.acted_at]);

  if (!visible) return null;
  const ban = step.type === "ban";
  const what = ban ? "BANS" : step.game ? `PICKS GAME ${step.game}` : "PICKS";

  return (
    <section className="pixel-box crt-screen m-1 bg-panel px-4 py-8 text-center sm:px-6" aria-live="polite">
      <motion.p
        initial={reduceMotion ? false : { y: -16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.35 }}
        className="font-pixel flex items-center justify-center gap-2 text-[10px] leading-none text-dust sm:text-xs"
      >
        {team && <TeamSwatch color={team.color} />}
        {(team?.name ?? "A team").toUpperCase()} {what}
      </motion.p>
      <motion.p
        initial={reduceMotion ? false : { scale: 2.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.9, type: "spring", stiffness: 380, damping: 15 }}
        className={cn(
          "mx-auto mt-5 inline-block px-5 py-4 text-xl sm:text-3xl",
          ban
            ? "bg-void text-[#F07050] line-through decoration-4 ring-4 ring-inset ring-[#E4572E]"
            : "bg-signal text-void [box-shadow:0_0_40px_6px_rgba(22,186,159,0.45)]"
        )}
      >
        {game?.name ?? "?"}
      </motion.p>
    </section>
  );
}
