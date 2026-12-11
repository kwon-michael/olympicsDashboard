import { describe, expect, it } from "vitest";
import { computeBracket, droppedResults, emptyInputs, prune, readInputs, toRows, type BracketInputs } from "./bracket";

const SEEDS = ["s1", "s2", "s3", "s4", "s5", "s6"];

/** A full Finals Day: 3 and 5 win the opening; 1 and 3 win the Winners Round. */
function played(): BracketInputs {
  return {
    seeds: SEEDS,
    winners: { "opening-1": "s3", "opening-2": "s5", "winners-1": "s1", "winners-2": "s3" },
    // Losers: s6, s4 (opening), s5, s2 (winners round).
    runs: [
      { s6: 90, s4: 80, s5: 70, s2: 60 }, // s6 out
      { s4: 50, s5: 55, s2: 45 }, // s5 out
      { s4: 40, s2: 42 }, // s2 out, s4 through
    ],
    scores: { s1: 1200, s3: 3400, s4: -200 },
  };
}

describe("Finals Day bracket", () => {
  it("pairs the opening round 3 v 6 and 4 v 5, with byes for 1 and 2", () => {
    const b = computeBracket(emptyInputs(SEEDS));
    expect(b.h2h["opening-1"].teams).toEqual(["s3", "s6"]);
    expect(b.h2h["opening-2"].teams).toEqual(["s4", "s5"]);
    expect(b.h2h["winners-1"].teams).toEqual(["s1", null]);
    expect(b.h2h["winners-2"].teams).toEqual(["s2", null]);
  });

  it("sends 1 against the 4-5 winner and 2 against the 3-6 winner", () => {
    const b = computeBracket({ ...emptyInputs(SEEDS), winners: { "opening-1": "s6", "opening-2": "s4" } });
    expect(b.h2h["winners-1"].teams).toEqual(["s1", "s4"]);
    expect(b.h2h["winners-2"].teams).toEqual(["s2", "s6"]);
  });

  it("puts the four losers in the Losers Bracket and knocks out the slowest each run", () => {
    const b = computeBracket(played());
    expect(b.losers.teams).toEqual(["s6", "s4", "s5", "s2"]);
    expect(b.losers.runs.map((r) => r.out)).toEqual(["s6", "s5", "s2"]);
    expect(b.losers.runs.map((r) => r.teams.length)).toEqual([4, 3, 2]);
    expect(b.losers.survivor).toBe("s4");
  });

  it("plays the Grand Final three ways, highest score wins (negatives allowed)", () => {
    const b = computeBracket(played());
    expect(b.grand.teams).toEqual(["s1", "s3", "s4"]);
    expect(b.champion).toBe("s3");
    expect(computeBracket({ ...played(), scores: { s1: -100, s3: -300, s4: -200 } }).champion).toBe("s1");
  });

  it("crowns first, second and third from the final's scores", () => {
    expect(computeBracket(played()).podium).toEqual([
      { teamId: "s3", place: 1, score: 3400 },
      { teamId: "s1", place: 2, score: 1200 },
      { teamId: "s4", place: 3, score: -200 },
    ]);
    const shared = computeBracket({ ...played(), scores: { s1: 500, s3: 3400, s4: 500 } }).podium!;
    expect(shared.map((p) => p.place)).toEqual([1, 2, 2]);
    expect(computeBracket({ ...played(), scores: { s1: 1200, s3: 3400 } }).podium).toBeNull();
  });

  it("won't decide a tie", () => {
    const run = computeBracket({ ...played(), runs: [{ s6: 90, s4: 90, s5: 70, s2: 60 }] });
    expect(run.losers.runs[0].out).toBeNull();
    expect(run.losers.runs[0].problem).toMatch(/Tie/);
    const grand = computeBracket({ ...played(), scores: { s1: 3400, s3: 3400, s4: 0 } });
    expect(grand.champion).toBeNull();
    expect(grand.podium).toBeNull();
    expect(grand.grand.problem).toMatch(/Tie/);
  });

  it("waits for every time before anyone is out", () => {
    const b = computeBracket({ ...played(), runs: [{ s6: 90, s4: 80, s5: 70 }] });
    expect(b.losers.runs[0].out).toBeNull();
    expect(b.losers.runs).toHaveLength(1);
  });

  it("a corrected result clears exactly what it invalidates", () => {
    const before = played();
    // Opening 1 corrected: 6 beat 3. Winners-2 (s2 v s3) no longer stands,
    // and the losers bracket changes, so its runs and the final go too.
    const changed = { ...before, winners: { ...before.winners, "opening-1": "s6" } };
    const after = prune(changed);
    expect(after.winners).toEqual({ "opening-1": "s6", "opening-2": "s5", "winners-1": "s1" });
    expect(after.scores).toEqual({});
    expect(droppedResults(prune(before), after)).toBeGreaterThan(0);
    // An unrelated correction keeps everything.
    expect(droppedResults(prune(before), prune({ ...before, scores: { ...before.scores, s1: 1300 } }))).toBe(0);
  });

  it("round-trips through the stored rows", () => {
    const inputs = prune(played());
    const back = readInputs(toRows(inputs));
    expect(back).toEqual(inputs);
    expect(computeBracket(back).champion).toBe("s3");
    expect(readInputs(toRows(emptyInputs(SEEDS))).seeds).toEqual(SEEDS);
  });
});
