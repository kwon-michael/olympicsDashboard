"use client";

// ============================================
// AgreeReveal — Block 1's result, shown to everyone
// ============================================
// Once both captains are locked in: each team's choice flips over, then the
// verdict (same game, or the third one), then the game being played lights up
// while the others are struck off. It plays out on any screen that was open
// when the step settled; anyone arriving later sees the finished result.

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { DraftStep, VoGame, VoTeam } from "@/lib/vo/types";
import { TeamSwatch } from "@/components/v2/ui";
import { cn } from "@/lib/utils";

/** A step settled longer ago than this shows as a result, not a show. */
const FRESH_MS = 30_000;

export function AgreeReveal({
  step,
  games,
  teams,
}: {
  step: DraftStep;
  /** Every game that was on offer, including the ones not played. */
  games: VoGame[];
  /** The two teams, high seed first. */
  teams: (VoTeam | undefined)[];
}) {
  const reduceMotion = useReducedMotion();
  const [fresh] = useState(() => !!step.acted_at && Date.now() - Date.parse(step.acted_at) < FRESH_MS);
  const animate = fresh && !reduceMotion;
  // 0: the choices flip over; 1: the verdict; 2: the game being played.
  const [stage, setStage] = useState(animate ? 0 : 2);

  useEffect(() => {
    if (!animate) return;
    const a = setTimeout(() => setStage(1), 1600);
    const b = setTimeout(() => setStage(2), 3200);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [animate]);

  const choices = step.choices ?? {};
  const picks = teams.filter(Boolean).map((t) => ({ team: t!, gameId: choices[t!.id] }));
  const same = picks.length === 2 && picks[0].gameId === picks[1].gameId;
  const name = (id: string | null | undefined) => games.find((g) => g.id === id)?.name ?? "?";

  return (
    <section className="pixel-box crt-screen m-1 space-y-6 bg-panel px-4 py-6 sm:px-6">
      <p className="font-pixel text-center text-[9px] leading-none text-dust sm:text-[10px]">
        {step.game ? `GAME ${step.game}` : "THE GAME"}
      </p>

      {/* Each team's choice, flipped over in turn. */}
      <div className="grid gap-3 sm:grid-cols-2">
        {picks.map((p, i) => (
          <motion.div
            key={p.team.id}
            initial={animate ? { rotateX: 90, opacity: 0 } : false}
            animate={{ rotateX: 0, opacity: 1 }}
            transition={{ delay: 0.2 + i * 0.5, duration: 0.45 }}
            className="bg-void px-4 py-4 text-center"
            style={{ boxShadow: `inset 0 -4px 0 ${p.team.color}` }}
          >
            <p className="font-pixel flex items-center justify-center gap-2 text-[8px] leading-none text-dust">
              <TeamSwatch color={p.team.color} />
              {p.team.name.toUpperCase()} CHOSE
            </p>
            <p className="mt-3 text-base text-bone sm:text-lg">{name(p.gameId)}</p>
          </motion.div>
        ))}
      </div>

      {/* The verdict. */}
      <motion.p
        initial={false}
        animate={stage >= 1 ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.6 }}
        transition={{ type: "spring", stiffness: 300, damping: 14 }}
        className={cn(
          "font-pixel text-center text-xs leading-relaxed sm:text-sm",
          same ? "text-signal" : "text-[#F2C14E]"
        )}
      >
        {same ? "SAME CHOICE" : "NO MATCH: THE THIRD GAME IT IS"}
      </motion.p>

      {/* The game being played, and the ones that aren't. */}
      <div className="grid gap-3 sm:grid-cols-3">
        {games.map((g) => {
          const played = g.id === step.game_id;
          return (
            <motion.div
              key={g.id}
              initial={false}
              animate={
                stage < 2
                  ? { opacity: 0.85, scale: 1 }
                  : played
                    ? { opacity: 1, scale: 1.06 }
                    : { opacity: 0.25, scale: 0.92 }
              }
              transition={{ duration: 0.5, delay: stage === 2 && played ? 0.35 : 0 }}
              className={cn(
                "flex min-h-24 flex-col items-center justify-center gap-2 px-3 py-4 text-center ring-2 ring-inset",
                stage === 2 && played
                  ? "bg-signal text-void ring-signal [box-shadow:0_0_32px_4px_rgba(22,186,159,0.45)]"
                  : "bg-void text-bone ring-hairline",
                stage === 2 && !played && "line-through decoration-2"
              )}
            >
              <span className={cn(stage === 2 && played ? "text-lg sm:text-xl" : "text-sm")}>{g.name}</span>
              {stage === 2 && played && <span className="font-pixel pixel-blink text-[9px] leading-none">NOW PLAYING</span>}
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
