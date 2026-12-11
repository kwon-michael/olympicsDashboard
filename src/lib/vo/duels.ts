// ============================================
// The Virtualympics — duel flow rules (pure)
// ============================================
// Wednesday's draw pairs each Pool A team with one Pool B team; Block 2 then
// gives every team the two other-pool teams it didn't draw. After a duel
// draft, each captain assigns their players to the five games (blind until
// the admin reveals), and the higher seed gets one swap.
//
// No database here: the server actions (actions/duels.ts) load the rows,
// ask these functions, and write.

import type { VoMatch, VoTeam } from "@/lib/vo/types";

// ---- The draw ----

export interface Pair {
  a: string;
  b: string;
}

export interface DrawState {
  poolA: VoTeam[];
  poolB: VoTeam[];
  /** Pairs drawn so far, in Pool A order. */
  pairs: Pair[];
  /** The next Pool A team to draw for, or null once every team is paired. */
  nextA: VoTeam | null;
  /** Pool B teams still free. */
  freeB: VoTeam[];
  /** A problem with the pools themselves, if the draw can't run. */
  problem: string | null;
}

const bySort = (x: VoTeam, y: VoTeam) => x.sort_order - y.sort_order || x.name.localeCompare(y.name);

/** Where the draw stands, from the teams' pools and the duel matches so far. */
export function drawState(teams: VoTeam[], duelMatches: Pick<VoMatch, "team_a_id" | "team_b_id" | "status">[]): DrawState {
  const poolA = teams.filter((t) => t.pool === "A").sort(bySort);
  const poolB = teams.filter((t) => t.pool === "B").sort(bySort);
  const live = duelMatches.filter((m) => m.status !== "cancelled");

  const pairs: Pair[] = [];
  for (const a of poolA) {
    const m = live.find((x) => x.team_a_id === a.id || x.team_b_id === a.id);
    if (!m) continue;
    const other = m.team_a_id === a.id ? m.team_b_id : m.team_a_id;
    if (other && poolB.some((b) => b.id === other)) pairs.push({ a: a.id, b: other });
  }
  const pairedA = new Set(pairs.map((p) => p.a));
  const pairedB = new Set(pairs.map((p) => p.b));

  let problem: string | null = null;
  if (poolA.length === 0 || poolB.length === 0) problem = "Set every team's pool under SETUP first.";
  else if (poolA.length !== poolB.length) problem = `The pools need the same number of teams (A has ${poolA.length}, B has ${poolB.length}).`;

  return {
    poolA,
    poolB,
    pairs,
    nextA: problem ? null : (poolA.find((a) => !pairedA.has(a.id)) ?? null),
    freeB: poolB.filter((b) => !pairedB.has(b.id)),
    problem,
  };
}

/** A full set of pairs is a perfect matching: every A once, every B once. */
export function checkPairs(pairs: Pair[], poolA: string[], poolB: string[]): string | null {
  if (pairs.length !== poolA.length || poolA.length !== poolB.length) return "Pair every Pool A team with one Pool B team.";
  const as = new Set(pairs.map((p) => p.a));
  const bs = new Set(pairs.map((p) => p.b));
  if (as.size !== pairs.length || bs.size !== pairs.length) return "Each team can only be drawn once.";
  if (!pairs.every((p) => poolA.includes(p.a) && poolB.includes(p.b))) return "Each pair needs one Pool A team and one Pool B team.";
  return null;
}

// ---- Block 2 ----

export interface Block2Match {
  round: number;
  a: string;
  b: string;
}

/**
 * Every team plays the other-pool teams it didn't draw, one per round. With
 * the pairs in order (a0-b0, a1-b1, a2-b2), round r is a_i against
 * b_(i+r): a rotation, so no one meets their duel opponent and no pair meets
 * twice.
 */
export function block2Matches(pairs: Pair[]): Block2Match[] {
  const n = pairs.length;
  const out: Block2Match[] = [];
  for (let r = 1; r < n; r++) {
    for (let i = 0; i < n; i++) out.push({ round: r, a: pairs[i].a, b: pairs[(i + r) % n].b });
  }
  return out;
}

// ---- Lineups ----

/** game id → player id */
export type Assignments = Record<string, string>;

/** Each game exactly one of the team's players, each player at most once. */
export function checkLineup(gameIds: string[], teamPlayerIds: string[], assignments: Assignments): string | null {
  if (gameIds.length === 0) return "The draft hasn't set the games yet.";
  if (teamPlayerIds.length < gameIds.length) return `The team needs ${gameIds.length} players for this.`;
  const extra = Object.keys(assignments).filter((g) => !gameIds.includes(g));
  if (extra.length) return "That lineup names a game that isn't in this duel.";
  const missing = gameIds.filter((g) => !assignments[g]);
  if (missing.length) return "Put a player on every game.";
  const players = gameIds.map((g) => assignments[g]);
  if (!players.every((p) => teamPlayerIds.includes(p))) return "Only this team's players can be in its lineup.";
  if (new Set(players).size !== players.length) return "Each player can only play one game.";
  return null;
}

/** The two players on games x and y trade places. */
export function swapGames(assignments: Assignments, x: string, y: string): Assignments {
  return { ...assignments, [x]: assignments[y], [y]: assignments[x] };
}

export interface SwapRules {
  revealed: boolean;
  windowOpen: boolean;
  locked: boolean;
  isHighSeed: boolean;
  tokenUsed: boolean;
}

/** Why the swap token can't be used right now, or null if it can. */
export function checkSwap(r: SwapRules, gameIds: string[], x: string, y: string): string | null {
  if (!r.isHighSeed) return "Only the higher seed has a swap.";
  if (r.tokenUsed) return "The swap has already been used.";
  if (r.locked) return "The lineups are locked.";
  if (!r.revealed) return "The swap opens after the lineups are revealed.";
  if (!r.windowOpen) return "The swap window isn't open.";
  if (x === y || !gameIds.includes(x) || !gameIds.includes(y)) return "Pick two different games from this duel.";
  return null;
}

/** Where a duel's lineups are up to, for labels. */
export type LineupPhase = "drafting" | "building" | "revealed" | "locked";

export function lineupPhase(d: { lineups_revealed_at: string | null; lineups_locked_at: string | null }, draftDone: boolean): LineupPhase {
  if (d.lineups_locked_at) return "locked";
  if (d.lineups_revealed_at) return "revealed";
  return draftDone ? "building" : "drafting";
}
