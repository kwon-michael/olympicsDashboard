import { describe, expect, it } from "vitest";
import { readResult, resultAwards, seriesState, trimWinners } from "@/lib/vo/results";
import { resolvePointsInput } from "@/lib/vo/points";
import { DEFAULT_EARNERS } from "@/lib/vo/defaults";
import type { MatchBlock } from "@/lib/vo/types";

const A = "team-a";
const B = "team-b";

/** The points each team ends up with, as the ledger would total them. */
function totals(block: MatchBlock, winners: (string | null)[]) {
  const sum: Record<string, number> = { [A]: 0, [B]: 0 };
  for (const a of resultAwards(block, winners, A, B, "Test")) {
    const r = resolvePointsInput({ earnerKey: a.earnerKey, note: a.note }, DEFAULT_EARNERS);
    if (!r.ok) throw new Error(r.error);
    sum[a.teamId] += r.values.amount;
  }
  return sum;
}

describe("duel results", () => {
  it("4-1: +3 a duel, +6 for the series, no sweep", () => {
    expect(totals("duel", [A, A, B, A, A])).toEqual({ [A]: 4 * 3 + 6, [B]: 3 });
  });

  it("5-0: +3 a duel, +6 for the series, +2 for the sweep", () => {
    expect(totals("duel", [B, B, B, B, B])).toEqual({ [A]: 0, [B]: 15 + 6 + 2 });
  });

  it("3-2: the series goes to the team with three", () => {
    expect(totals("duel", [B, B, A, A, A])).toEqual({ [A]: 9 + 6, [B]: 6 });
  });

  it("plays all five even when it's decided early", () => {
    const s = seriesState("duel", [A, A, A], A, B);
    expect(s.decided).toBe(false);
    expect(s.gamesInPlay).toBe(4);
    expect(resultAwards("duel", [A, A, A], A, B, "x")).toEqual([]);
  });

  it("notes which game each duel point is for", () => {
    const awards = resultAwards("duel", [A, A, B, A, A], A, B, "Duel Night, round 1", (n) => (n === 3 ? "Chess" : null));
    expect(awards[2]).toEqual({ teamId: B, earnerKey: "duel_win", note: "Duel Night, round 1, game 3: Chess" });
  });
});

describe("block 2 results", () => {
  it("2-0: +2 a game, +8 for the series, +2 for the sweep", () => {
    expect(totals("block2", [A, A])).toEqual({ [A]: 4 + 8 + 2, [B]: 0 });
  });

  it("2-1: the loser keeps its game point", () => {
    expect(totals("block2", [A, B, A])).toEqual({ [A]: 4 + 8, [B]: 2 });
  });

  it("isn't over at 1-1, and refuses a game 3 after 2-0", () => {
    expect(seriesState("block2", [A, B], A, B)).toMatchObject({ decided: false, gamesInPlay: 3 });
    expect(seriesState("block2", [A, A, B], A, B).problem).toMatch(/over after game 2/);
  });
});

describe("block 1 results", () => {
  it("winner +10, loser +3", () => {
    expect(totals("block1", [B])).toEqual({ [A]: 3, [B]: 10 });
  });
});

describe("bad results", () => {
  it("refuses a winner from outside the match, a gap, and too many games", () => {
    expect(seriesState("duel", ["someone"], A, B).problem).toMatch(/isn't one of the two teams/);
    expect(seriesState("block2", [A, null, B], A, B).problem).toMatch(/Record game 2 before game 3/);
    // Duels are played at once, so they can be called in any order.
    expect(seriesState("duel", [A, null, B], A, B).problem).toBe(null);
    expect(seriesState("block1", [A, B], A, B).problem).toMatch(/at most 1 game/);
    expect(resultAwards("duel", [A, null, B, A, A], A, B, "x")).toEqual([]);
  });

  it("reads stored results defensively and trims trailing blanks", () => {
    expect(readResult(null)).toEqual({});
    expect(readResult({ games: [A, 3, ""], pointsBatchId: 7 })).toEqual({ games: [A, null, null], pointsBatchId: null });
    expect(trimWinners([A, null, B, null, null])).toEqual([A, null, B]);
  });
});
