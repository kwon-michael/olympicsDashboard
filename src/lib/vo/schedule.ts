// ============================================
// The week's match schedule: who plays whom, and when
// ============================================
// Pure, so it can be tested and shared by the admin page and the server.
//
// Block 1: each pool of 3 plays a round robin, one match per pool per round.
// Block 2: each team plays 2 of the 3 teams in the other pool. The third
// pairing is left for the Wednesday duel draw ("a team you haven't played").

import type { MatchBlock } from "@/lib/vo/types";

export type ScheduleBlock = Extract<MatchBlock, "block1" | "block2">;

export interface ScheduleSlot {
  block: ScheduleBlock;
  round: number;
  /** Local date, YYYY-MM-DD. */
  date: string;
  /** Local time, HH:MM (24h). */
  time: string;
}

/** The default week. Admins can change any time before creating it. */
export const DEFAULT_SLOTS: ScheduleSlot[] = [
  { block: "block1", round: 1, date: "2027-01-04", time: "19:30" },
  { block: "block1", round: 2, date: "2027-01-05", time: "19:30" },
  { block: "block1", round: 3, date: "2027-01-05", time: "21:00" },
  { block: "block2", round: 1, date: "2027-01-07", time: "19:30" },
  { block: "block2", round: 2, date: "2027-01-07", time: "21:00" },
];

export interface PlannedMatch {
  block: ScheduleBlock;
  round: number;
  teamAId: string;
  teamBId: string;
}

/** Block 1 round robin inside a pool of 3: [first, second] index pairs per round. */
const ROUND_ROBIN: [number, number][] = [
  [0, 1],
  [1, 2],
  [0, 2],
];

/**
 * Every Block 1 and Block 2 match, from the two pools (3 teams each, in team
 * order). Throws if the pools aren't 3 and 3.
 */
export function planWeek(poolA: string[], poolB: string[]): PlannedMatch[] {
  if (poolA.length !== 3 || poolB.length !== 3) throw new Error("Each pool needs exactly 3 teams.");
  const out: PlannedMatch[] = [];
  ROUND_ROBIN.forEach(([x, y], i) => {
    for (const pool of [poolA, poolB]) {
      out.push({ block: "block1", round: i + 1, teamAId: pool[x], teamBId: pool[y] });
    }
  });
  // Two of the three ways to pair the pools off; the third is the duel draw's.
  for (const shift of [0, 1]) {
    poolA.forEach((a, i) => {
      out.push({ block: "block2", round: shift + 1, teamAId: a, teamBId: poolB[(i + shift) % 3] });
    });
  }
  return out;
}

/** True if two matches are the same two teams, either way round. */
export function samePair(a: { teamAId: string; teamBId: string }, b: { teamAId: string; teamBId: string }): boolean {
  return (a.teamAId === b.teamAId && a.teamBId === b.teamBId) || (a.teamAId === b.teamBId && a.teamBId === b.teamAId);
}

/** A slot's start as an ISO string, read in the browser's own time zone. */
export function slotStart(slot: Pick<ScheduleSlot, "date" | "time">): string | null {
  const t = new Date(`${slot.date}T${slot.time}`).getTime();
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/** Admins suggested in the manager box. */
export const MANAGER_SUGGESTIONS = ["Derek", "Cat"];
