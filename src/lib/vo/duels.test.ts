import { describe, expect, it } from "vitest";
import { block2Matches, checkLineup, checkPairs, checkSwap, drawState, swapGames, type Pair } from "./duels";
import type { VoTeam } from "./types";

const team = (id: string, pool: "A" | "B" | null, sort: number): VoTeam =>
  ({ id, name: id.toUpperCase(), pool, sort_order: sort, color: "#fff", seed: null, seed_locked: false }) as VoTeam;

const TEAMS = [team("a1", "A", 1), team("b1", "B", 2), team("a2", "A", 3), team("b2", "B", 4), team("a3", "A", 5), team("b3", "B", 6)];
const PAIRS: Pair[] = [
  { a: "a1", b: "b2" },
  { a: "a2", b: "b3" },
  { a: "a3", b: "b1" },
];

describe("the duel draw", () => {
  it("draws Pool A in order, from the free Pool B teams", () => {
    const s = drawState(TEAMS, [{ team_a_id: "a1", team_b_id: "b2", status: "scheduled" }]);
    expect(s.pairs).toEqual([{ a: "a1", b: "b2" }]);
    expect(s.nextA?.id).toBe("a2");
    expect(s.freeB.map((t) => t.id)).toEqual(["b1", "b3"]);
  });

  it("ignores cancelled duels", () => {
    const s = drawState(TEAMS, [{ team_a_id: "a1", team_b_id: "b2", status: "cancelled" }]);
    expect(s.pairs).toEqual([]);
    expect(s.nextA?.id).toBe("a1");
  });

  it("refuses uneven or unset pools", () => {
    expect(drawState(TEAMS.slice(0, 3), []).problem).toMatch(/same number/);
    expect(drawState([team("x", null, 1)], []).problem).toMatch(/pool/);
  });

  it("accepts only a perfect matching", () => {
    const A = ["a1", "a2", "a3"];
    const B = ["b1", "b2", "b3"];
    expect(checkPairs(PAIRS, A, B)).toBeNull();
    expect(checkPairs(PAIRS.slice(0, 2), A, B)).toMatch(/every/);
    expect(checkPairs([PAIRS[0], { a: "a2", b: "b2" }, PAIRS[2]], A, B)).toMatch(/once/);
    expect(checkPairs([{ a: "a1", b: "a2" }, { a: "a2", b: "b3" }, { a: "a3", b: "b1" }], A, B)).toMatch(/one Pool A/);
  });

  it("any random draw is a perfect matching", () => {
    for (let run = 0; run < 50; run++) {
      const free = ["b1", "b2", "b3"];
      const pairs = ["a1", "a2", "a3"].map((a) => ({ a, b: free.splice(Math.floor(Math.random() * free.length), 1)[0] }));
      expect(checkPairs(pairs, ["a1", "a2", "a3"], ["b1", "b2", "b3"])).toBeNull();
    }
  });
});

describe("Block 2 from the draw", () => {
  it("gives every team its two other-pool opponents, no rematches, one game a round", () => {
    const ms = block2Matches(PAIRS);
    expect(ms).toHaveLength(6);
    const key = (x: string, y: string) => [x, y].sort().join("-");
    const seen = new Set(ms.map((m) => key(m.a, m.b)));
    expect(seen.size).toBe(6);
    for (const p of PAIRS) expect(seen.has(key(p.a, p.b))).toBe(false);
    for (const t of ["a1", "a2", "a3", "b1", "b2", "b3"]) {
      const mine = ms.filter((m) => m.a === t || m.b === t);
      expect(mine).toHaveLength(2);
      expect(new Set(mine.map((m) => m.round))).toEqual(new Set([1, 2]));
    }
  });
});

describe("lineups", () => {
  const games = ["chess", "tetris", "wordle", "osu", "krunker"];
  const players = ["p1", "p2", "p3", "p4", "p5"];
  const full = Object.fromEntries(games.map((g, i) => [g, players[i]]));

  it("needs each game filled, each player once, from this team", () => {
    expect(checkLineup(games, players, full)).toBeNull();
    expect(checkLineup(games, players, { ...full, osu: "" })).toMatch(/every game/);
    expect(checkLineup(games, players, { ...full, osu: "p1" })).toMatch(/one game/);
    expect(checkLineup(games, players, { ...full, osu: "intruder" })).toMatch(/this team/);
    expect(checkLineup(games, players, { ...full, typeracer: "p1" })).toMatch(/isn't in this duel/);
    expect(checkLineup(games, players.slice(0, 4), full)).toMatch(/needs 5/);
  });

  it("a swap trades two players' games", () => {
    const swapped = swapGames(full, "chess", "osu");
    expect(swapped.chess).toBe("p4");
    expect(swapped.osu).toBe("p1");
    expect(checkLineup(games, players, swapped)).toBeNull();
  });

  it("the swap token: once, higher seed only, only while the window is open", () => {
    const ok = { revealed: true, windowOpen: true, locked: false, isHighSeed: true, tokenUsed: false };
    expect(checkSwap(ok, games, "chess", "osu")).toBeNull();
    expect(checkSwap({ ...ok, tokenUsed: true }, games, "chess", "osu")).toMatch(/already/);
    expect(checkSwap({ ...ok, isHighSeed: false }, games, "chess", "osu")).toMatch(/higher seed/);
    expect(checkSwap({ ...ok, windowOpen: false }, games, "chess", "osu")).toMatch(/window/);
    expect(checkSwap({ ...ok, revealed: false }, games, "chess", "osu")).toMatch(/revealed/);
    expect(checkSwap({ ...ok, locked: true }, games, "chess", "osu")).toMatch(/locked/);
    expect(checkSwap(ok, games, "chess", "chess")).toMatch(/two different/);
  });
});
