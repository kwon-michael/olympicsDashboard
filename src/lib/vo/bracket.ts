// ============================================
// The Virtualympics — Finals Day bracket (pure)
// ============================================
// Saturday's double elimination, worked out entirely from two things: the
// six seeds (fixed when the admin seeds the bracket) and the results entered
// so far. Nothing downstream is ever stored as a decision: who plays whom
// next is recomputed from the results every time, so correcting a result
// re-routes everything after it.
//
//   Opening (Group Krillion)   3 v 6, 4 v 5. Seeds 1 and 2 have a bye.
//   Winners (Smash & Kart)     1 v winner of 4-5, 2 v winner of 3-6.
//   Losers (Pico Park)         the four losers so far, three timed runs; the
//                              slowest each run is out, the last one through.
//   Grand Final (Jeopardy)     both Winners Round winners and the Losers
//                              Bracket survivor. Highest score wins.

export type HeadToHeadId = "opening-1" | "opening-2" | "winners-1" | "winners-2";
export type NodeId = HeadToHeadId | "losers" | "grand";
export const HEAD_TO_HEAD: HeadToHeadId[] = ["opening-1", "opening-2", "winners-1", "winners-2"];
export const NODE_IDS: NodeId[] = [...HEAD_TO_HEAD, "losers", "grand"];
export const RUNS = 3;

/** Which round each node is in, and the game it's played on (vo_games ids). */
export const NODE_INFO: Record<NodeId, { round: "opening" | "winners" | "losers" | "grand"; slot: number; gameId: string }> = {
  "opening-1": { round: "opening", slot: 1, gameId: "group-krillion" },
  "opening-2": { round: "opening", slot: 2, gameId: "group-krillion" },
  "winners-1": { round: "winners", slot: 1, gameId: "smash-kart" },
  "winners-2": { round: "winners", slot: 2, gameId: "smash-kart" },
  losers: { round: "losers", slot: 1, gameId: "pico-park" },
  grand: { round: "grand", slot: 1, gameId: "jeopardy" },
};

/** Seconds per team, per run. */
export type RunTimes = Record<string, number | null>;

export interface BracketInputs {
  /** Team ids, seed 1 first. Six of them, or null before seeding. */
  seeds: string[] | null;
  winners: Partial<Record<HeadToHeadId, string | null>>;
  runs: RunTimes[];
  scores: Record<string, number | null>;
}

export interface HeadToHead {
  id: HeadToHeadId;
  /** Two slots; null = still to be decided upstream. */
  teams: [string | null, string | null];
  winner: string | null;
  loser: string | null;
}

export interface LosersRun {
  /** Teams running in this run (everyone not yet out). */
  teams: string[];
  times: RunTimes;
  /** The slowest team, once every time is in and the slowest is clear. */
  out: string | null;
  problem: string | null;
}

export interface Bracket {
  seeded: boolean;
  h2h: Record<HeadToHeadId, HeadToHead>;
  losers: {
    /** Opening losers, then Winners Round losers. */
    teams: (string | null)[];
    runs: LosersRun[];
    /** Who's through to the Grand Final. */
    survivor: string | null;
  };
  grand: {
    teams: (string | null)[];
    scores: Record<string, number | null>;
    winner: string | null;
    problem: string | null;
  };
  champion: string | null;
  /**
   * First, second and third, from the Grand Final's scores, once every score
   * is in and first place is clear. Teams level on score share a place.
   */
  podium: { teamId: string; place: number; score: number }[] | null;
}

function headToHead(id: HeadToHeadId, a: string | null, b: string | null, picked: string | null | undefined): HeadToHead {
  const valid = !!a && !!b && (picked === a || picked === b);
  const winner = valid ? picked! : null;
  return { id, teams: [a, b], winner, loser: winner ? (winner === a ? b : a) : null };
}

const isTime = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

export function computeBracket(inputs: BracketInputs): Bracket {
  const s = inputs.seeds && inputs.seeds.length === 6 ? inputs.seeds : null;
  const seed = (n: number) => (s ? s[n - 1] : null);
  const w = inputs.winners;

  const o1 = headToHead("opening-1", seed(3), seed(6), w["opening-1"]);
  const o2 = headToHead("opening-2", seed(4), seed(5), w["opening-2"]);
  const w1 = headToHead("winners-1", seed(1), o2.winner, w["winners-1"]);
  const w2 = headToHead("winners-2", seed(2), o1.winner, w["winners-2"]);

  // Losers Bracket: the four losers so far, three runs.
  const losersTeams = [o1.loser, o2.loser, w1.loser, w2.loser];
  const runs: LosersRun[] = [];
  let remaining: string[] | null = losersTeams.every(Boolean) ? (losersTeams as string[]) : null;
  for (let r = 0; r < RUNS; r++) {
    if (!remaining) break;
    const entered = inputs.runs[r] ?? {};
    const times: RunTimes = Object.fromEntries(remaining.map((t) => [t, isTime(entered[t]) ? entered[t]! : null]));
    let out: string | null = null;
    let problem: string | null = null;
    if (remaining.every((t) => times[t] !== null)) {
      const slowest = Math.max(...remaining.map((t) => times[t]!));
      const at = remaining.filter((t) => times[t] === slowest);
      if (at.length === 1) out = at[0];
      else problem = "Tie for slowest. Change a time to break it.";
    }
    runs.push({ teams: remaining, times, out, problem });
    remaining = out ? remaining.filter((t) => t !== out) : null;
  }
  const survivor = runs.length === RUNS && runs[RUNS - 1].out ? runs[RUNS - 1].teams.find((t) => t !== runs[RUNS - 1].out) ?? null : null;

  // Grand Final.
  const grandTeams = [w1.winner, w2.winner, survivor];
  const scores: Record<string, number | null> = {};
  let winner: string | null = null;
  let problem: string | null = null;
  if (grandTeams.every(Boolean)) {
    // Jeopardy scores can go negative, so any finite number counts.
    for (const t of grandTeams as string[]) {
      const v = inputs.scores[t];
      scores[t] = typeof v === "number" && Number.isFinite(v) ? v : null;
    }
    const all = grandTeams as string[];
    if (all.every((t) => scores[t] !== null)) {
      const best = Math.max(...all.map((t) => scores[t]!));
      const at = all.filter((t) => scores[t] === best);
      if (at.length === 1) winner = at[0];
      else problem = "Tie for the top score. Change a score to break it.";
    }
  }

  return {
    seeded: !!s,
    h2h: { "opening-1": o1, "opening-2": o2, "winners-1": w1, "winners-2": w2 },
    losers: { teams: losersTeams, runs, survivor },
    grand: { teams: grandTeams, scores, winner, problem },
    champion: winner,
    podium: winner ? placings(grandTeams as string[], scores) : null,
  };
}

function placings(teams: string[], scores: Record<string, number | null>) {
  const sorted = [...teams].sort((a, b) => scores[b]! - scores[a]!);
  return sorted.map((teamId) => {
    const score = scores[teamId]!;
    // Standard competition ranking: level scores share the higher place.
    const place = sorted.findIndex((t) => scores[t] === score) + 1;
    return { teamId, place, score };
  });
}

/**
 * The inputs that still apply once `inputs` is computed: winners of matches
 * whose teams changed, and times or scores for teams no longer there, are
 * dropped. The server saves this, so a correction upstream clears exactly
 * the results it invalidates.
 */
export function prune(inputs: BracketInputs): BracketInputs {
  const b = computeBracket(inputs);
  const winners: BracketInputs["winners"] = {};
  for (const id of HEAD_TO_HEAD) if (b.h2h[id].winner) winners[id] = b.h2h[id].winner;
  const runs = b.losers.runs.map((r) => Object.fromEntries(Object.entries(r.times).filter(([, v]) => v !== null)) as RunTimes);
  while (runs.length && Object.keys(runs[runs.length - 1]).length === 0) runs.pop();
  const scores = Object.fromEntries(Object.entries(b.grand.scores).filter(([, v]) => v !== null));
  return { seeds: inputs.seeds, winners, runs, scores };
}

/** How many entered results `next` drops compared with `prev` (after pruning). */
export function droppedResults(prev: BracketInputs, next: BracketInputs): number {
  const count = (i: BracketInputs) =>
    Object.values(i.winners).filter(Boolean).length +
    i.runs.reduce((n, r) => n + Object.values(r).filter((v) => v !== null).length, 0) +
    Object.values(i.scores).filter((v) => v !== null).length;
  return Math.max(0, count(prev) - count(next));
}

/** An empty bracket for these seeds. */
export function emptyInputs(seeds: string[] | null): BracketInputs {
  return { seeds, winners: {}, runs: [], scores: {} };
}

// ---- Stored rows ----

export interface StoredNode {
  id: string;
  team_ids: string[];
  winner_team_id: string | null;
  data: Record<string, unknown>;
}

/** Inputs back out of the vo_bracket_nodes rows. */
export function readInputs(nodes: StoredNode[]): BracketInputs {
  const get = (id: NodeId) => nodes.find((n) => n.id === id);
  const o1 = get("opening-1");
  const o2 = get("opening-2");
  const w1 = get("winners-1");
  const w2 = get("winners-2");
  const seeds =
    o1?.team_ids.length === 2 && o2?.team_ids.length === 2 && w1?.team_ids[0] && w2?.team_ids[0]
      ? [w1.team_ids[0], w2.team_ids[0], o1.team_ids[0], o2.team_ids[0], o2.team_ids[1], o1.team_ids[1]]
      : null;
  const winners: BracketInputs["winners"] = {};
  for (const id of HEAD_TO_HEAD) {
    const n = get(id);
    if (n?.winner_team_id) winners[id] = n.winner_team_id;
  }
  const losers = get("losers");
  const runs = Array.isArray(losers?.data?.runs) ? (losers!.data.runs as RunTimes[]) : [];
  const grand = get("grand");
  const scores = (grand?.data?.scores && typeof grand.data.scores === "object" ? grand.data.scores : {}) as Record<string, number | null>;
  return { seeds, winners, runs, scores };
}

/** The six rows to save for these inputs: inputs plus who's in each node. */
export function toRows(inputs: BracketInputs) {
  const b = computeBracket(inputs);
  const goes: Record<NodeId, [string | null, string | null]> = {
    "opening-1": ["winners-2", "losers"],
    "opening-2": ["winners-1", "losers"],
    "winners-1": ["grand", "losers"],
    "winners-2": ["grand", "losers"],
    losers: ["grand", null],
    grand: [null, null],
  };
  const now = new Date().toISOString();
  return NODE_IDS.map((id) => {
    const info = NODE_INFO[id];
    const base = { id, round: info.round, slot: info.slot, winner_goes_to: goes[id][0], loser_goes_to: goes[id][1], updated_at: now };
    if (id === "losers") {
      return {
        ...base,
        team_ids: b.losers.teams.filter((t): t is string => !!t),
        winner_team_id: b.losers.survivor,
        data: { runs: inputs.runs, out: b.losers.runs.map((r) => r.out) },
      };
    }
    if (id === "grand") {
      return { ...base, team_ids: b.grand.teams.filter((t): t is string => !!t), winner_team_id: b.grand.winner, data: { scores: inputs.scores } };
    }
    const h = b.h2h[id];
    // A Winners Round node keeps its seed first even before its opponent is
    // known, which is how readInputs finds seeds 1 and 2 again.
    return { ...base, team_ids: h.teams.filter((t): t is string => !!t), winner_team_id: h.winner, data: {} };
  });
}

/** Seed order from the standings: rank, then the teams' own order. */
export function seedsFromStandings(rows: { team: { id: string }; rank: number }[]): string[] {
  return [...rows].sort((a, b) => a.rank - b.rank).map((r) => r.team.id);
}
