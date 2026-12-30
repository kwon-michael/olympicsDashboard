// ============================================
// Match results, and the points they're worth
// ============================================
// Pure functions. A match's result is the winner of each game, in order, kept
// in vo_matches.result.games. From that alone this module works out the score,
// whether the series is over, who won it, and the ledger entries it earns:
//
//   Block 1   one game.          Winner +10, loser +3.
//   Block 2   best of three.     +2 per game won, series winner +8, +2 more at 2-0.
//   Duel      all five played.   +3 per duel won, 3+ duels wins the series (+6),
//                                and +2 more at 5-0.
//
// The amounts come from the earners in the config (by key), so changing a value
// in the control panel changes what a result is worth.

import type { MatchBlock } from "@/lib/vo/types";

/** What vo_matches.result holds. Every field is optional: older rows are `{}`. */
export interface MatchResultData {
  /** Game winners, game 1 first. null = not played or not recorded yet. */
  games?: (string | null)[];
  /** The save the result's points went in, so a correction can void it. */
  pointsBatchId?: string | null;
  /** Who recorded each game's winner, and when, game 1 first. */
  calls?: (GameCall | null)[];
}

export interface GameCall {
  by: string;
  name: string;
  at: string;
}

export interface SeriesFormat {
  /** The most games the series can have. */
  games: number;
  /** Wins that end it early; null when every game is played regardless. */
  firstTo: number | null;
}

export const SERIES_FORMAT: Partial<Record<MatchBlock, SeriesFormat>> = {
  block1: { games: 1, firstTo: 1 },
  block2: { games: 3, firstTo: 2 },
  duel: { games: 5, firstTo: null },
};

export function seriesFormat(block: MatchBlock): SeriesFormat | null {
  return SERIES_FORMAT[block] ?? null;
}

export interface SeriesState {
  winsA: number;
  winsB: number;
  /** True once the result can't change by playing more games. */
  decided: boolean;
  winner: string | null;
  loser: string | null;
  /** How many game slots the result form should show right now. */
  gamesInPlay: number;
  /** Why the winners can't be saved as they are, if they can't. */
  problem: string | null;
}

/**
 * Read a series from its game winners. Game winners must be one of the two
 * teams, recorded in order, and stop once the series is over (no game 3 after
 * a 2-0).
 */
export function seriesState(
  block: MatchBlock,
  winners: (string | null)[],
  teamA: string,
  teamB: string
): SeriesState {
  const format = seriesFormat(block) ?? { games: winners.length || 1, firstTo: null };
  let winsA = 0;
  let winsB = 0;
  let problem: string | null = null;
  let endedAt: number | null = null;
  let gap = false;

  winners.forEach((w, i) => {
    if (problem) return;
    if (i >= format.games) {
      if (w) problem = `This series has at most ${format.games} game${format.games === 1 ? "" : "s"}.`;
      return;
    }
    if (!w) {
      gap = true;
      return;
    }
    if (w !== teamA && w !== teamB) {
      problem = `Game ${i + 1}'s winner isn't one of the two teams.`;
      return;
    }
    // Duels are all played at once, so they can come in any order; a series
    // that can end early has to go in order.
    if (gap && format.firstTo !== null) {
      problem = `Record game ${i} before game ${i + 1}.`;
      return;
    }
    if (endedAt !== null) {
      problem = `The series was over after game ${endedAt}: game ${i + 1} doesn't count.`;
      return;
    }
    if (w === teamA) winsA++;
    else winsB++;
    if (format.firstTo !== null && (winsA === format.firstTo || winsB === format.firstTo)) endedAt = i + 1;
  });

  const played = winsA + winsB;
  const decided =
    !problem &&
    (format.firstTo !== null
      ? winsA === format.firstTo || winsB === format.firstTo
      : played === format.games && winsA !== winsB);
  const winner = decided ? (winsA > winsB ? teamA : teamB) : null;
  const loser = decided ? (winner === teamA ? teamB : teamA) : null;
  const gamesInPlay = decided ? played : Math.min(format.games, played + 1);

  return { winsA, winsB, decided, winner, loser, gamesInPlay, problem };
}

/** One entry the result earns, before it's turned into a ledger row. */
export interface ResultAward {
  teamId: string;
  earnerKey: string;
  /** Which game it's for, if it's per game ("Game 2: Chess"). */
  note: string;
}

/**
 * The ledger entries a decided series earns. `gameName(n)` names game n for
 * the notes ("Game 2: Chess"); `label` names the match ("Block 2, round 1").
 * Empty if the series isn't decided.
 */
export function resultAwards(
  block: MatchBlock,
  winners: (string | null)[],
  teamA: string,
  teamB: string,
  label: string,
  gameName: (n: number) => string | null = () => null
): ResultAward[] {
  const s = seriesState(block, winners, teamA, teamB);
  if (!s.decided || !s.winner || !s.loser) return [];
  const forGame = (i: number) => {
    const name = gameName(i + 1);
    return `${label}, game ${i + 1}${name ? `: ${name}` : ""}`;
  };
  const awards: ResultAward[] = [];

  switch (block) {
    case "block1":
      awards.push({ teamId: s.winner, earnerKey: "b1_match_win", note: label });
      awards.push({ teamId: s.loser, earnerKey: "b1_match_loss", note: label });
      break;
    case "block2":
      winners.forEach((w, i) => {
        if (w) awards.push({ teamId: w, earnerKey: "b2_game_win", note: forGame(i) });
      });
      awards.push({ teamId: s.winner, earnerKey: "b2_series_win", note: label });
      if (Math.min(s.winsA, s.winsB) === 0) awards.push({ teamId: s.winner, earnerKey: "b2_sweep", note: label });
      break;
    case "duel":
      winners.forEach((w, i) => {
        if (w) awards.push({ teamId: w, earnerKey: "duel_win", note: forGame(i) });
      });
      awards.push({ teamId: s.winner, earnerKey: "duel_series_win", note: label });
      if (Math.min(s.winsA, s.winsB) === 0) awards.push({ teamId: s.winner, earnerKey: "duel_sweep", note: label });
      break;
    default:
      // Finals Day has its own bracket and scoring (phase 5).
      break;
  }
  return awards;
}

/** "Block 2, round 1": how a match is named in notes and the audit log. */
export function matchLabel(m: { block: MatchBlock; round: number }): string {
  const name = { block1: "Block 1", block2: "Block 3 squads", duel: "Block 2 duels", finals: "Finals" }[m.block];
  return `${name}, round ${m.round}`;
}

/** Reads vo_matches.result safely: anything unexpected comes back empty. */
export function readResult(result: unknown): MatchResultData {
  if (!result || typeof result !== "object") return {};
  const r = result as Record<string, unknown>;
  return {
    games: Array.isArray(r.games) ? r.games.map((g) => (typeof g === "string" && g ? g : null)) : [],
    pointsBatchId: typeof r.pointsBatchId === "string" ? r.pointsBatchId : null,
    ...(Array.isArray(r.calls) ? { calls: r.calls.map(readCall) } : {}),
  };
}

function readCall(c: unknown): GameCall | null {
  if (!c || typeof c !== "object") return null;
  const x = c as Record<string, unknown>;
  return typeof x.by === "string" && typeof x.at === "string"
    ? { by: x.by, name: typeof x.name === "string" ? x.name : "", at: x.at }
    : null;
}

/**
 * Who called each game after a save: a game whose winner changed is put down
 * to `who` (or cleared, if it no longer has one); the rest keep their caller.
 */
export function nextCalls(
  before: (string | null)[],
  after: (string | null)[],
  calls: (GameCall | null)[],
  who: GameCall
): (GameCall | null)[] {
  const n = Math.max(after.length, calls.length);
  const out: (GameCall | null)[] = [];
  for (let i = 0; i < n; i++) {
    const was = before[i] ?? null;
    const now = after[i] ?? null;
    out.push(!now ? null : now !== was ? who : (calls[i] ?? who));
  }
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
}

/** Drop trailing empty games, so [A, null, null] is stored as [A]. */
export function trimWinners(winners: (string | null)[]): (string | null)[] {
  const out = [...winners];
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
}
