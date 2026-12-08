import { describe, expect, it } from "vitest";
import {
  computeStandings,
  describeEntry,
  groupLedger,
  resolveBatch,
  resolvePointsInput,
  signed,
} from "@/lib/vo/points";
import { DEFAULT_EARNERS } from "@/lib/vo/defaults";
import type { PointsBlock, VoTeam } from "@/lib/vo/types";

const team = (id: string, sort_order: number): VoTeam => ({
  id,
  name: id.toUpperCase(),
  color: "#000000",
  banner_url: null,
  pool: null,
  captain_user_id: null,
  seed: null,
  seed_locked: false,
  sort_order,
  created_at: "",
});

const entry = (team_id: string, amount: number, block: PointsBlock = "block1", voided = false) => ({
  team_id,
  amount,
  block,
  voided,
});

describe("computeStandings", () => {
  const teams = [team("a", 1), team("b", 2), team("c", 3), team("d", 4)];

  it("totals each block and the whole, best first", () => {
    const rows = computeStandings(teams, [
      entry("b", 10, "block1"),
      entry("b", 6, "block3"),
      entry("b", -2, "conduct"),
      entry("a", 3, "block1"),
    ]);
    expect(rows.map((r) => r.team.id)).toEqual(["b", "a", "c", "d"]);
    expect(rows[0].byBlock).toEqual({ block1: 10, block2: 0, block3: 6, conduct: -2 });
    expect(rows[0].total).toBe(14);
  });

  it("ignores voided entries", () => {
    const rows = computeStandings(teams, [entry("a", 10), entry("a", 50, "block1", true)]);
    expect(rows[0].total).toBe(10);
  });

  it("shows ties: level teams share a rank, and the next rank skips", () => {
    const rows = computeStandings(teams, [entry("c", 10), entry("b", 10), entry("d", 4)]);
    expect(rows.map((r) => [r.team.id, r.rank, r.tied])).toEqual([
      ["b", 1, true],
      ["c", 1, true],
      ["d", 3, false],
      ["a", 4, false],
    ]);
  });

  it("ignores entries for teams that no longer exist", () => {
    const rows = computeStandings(teams, [entry("zzz", 99)]);
    expect(rows.every((r) => r.total === 0)).toBe(true);
  });
});

describe("resolvePointsInput", () => {
  it("takes the amount and block from the earner", () => {
    const r = resolvePointsInput({ earnerKey: "b1_match_win" }, DEFAULT_EARNERS);
    expect(r).toEqual({
      ok: true,
      values: { amount: 10, block: "block1", earner_key: "b1_match_win", note: null },
    });
  });

  it("multiplies by quantity and records it in the note", () => {
    const r = resolvePointsInput({ earnerKey: "fg_qualify_r1", quantity: 4, note: "Show 2" }, DEFAULT_EARNERS);
    expect(r).toEqual({
      ok: true,
      values: { amount: 4, block: "block3", earner_key: "fg_qualify_r1", note: "x4 Show 2" },
    });
  });

  it("keeps penalties negative", () => {
    const r = resolvePointsInput({ earnerKey: "c_no_show", quantity: 2 }, DEFAULT_EARNERS);
    expect(r.ok && r.values.amount).toBe(-10);
  });

  it("refuses an unknown or switched-off earner", () => {
    expect(resolvePointsInput({ earnerKey: "nope" }, DEFAULT_EARNERS).ok).toBe(false);
    const off = DEFAULT_EARNERS.map((e) => (e.key === "duel_win" ? { ...e, active: false } : e));
    expect(resolvePointsInput({ earnerKey: "duel_win" }, off).ok).toBe(false);
  });

  it("refuses a bad quantity", () => {
    for (const quantity of [0, -1, 1.5, 51]) {
      expect(resolvePointsInput({ earnerKey: "duel_win", quantity }, DEFAULT_EARNERS).ok).toBe(false);
    }
  });

  it("accepts a custom entry with an amount, a block and a note", () => {
    const r = resolvePointsInput({ amount: -4, block: "conduct", note: "  Unsportsmanlike  " }, DEFAULT_EARNERS);
    expect(r).toEqual({
      ok: true,
      values: { amount: -4, block: "conduct", earner_key: null, note: "Unsportsmanlike" },
    });
  });

  it("refuses a custom entry with no note, no block, or a bad amount", () => {
    expect(resolvePointsInput({ amount: 3, block: "conduct" }, DEFAULT_EARNERS).ok).toBe(false);
    expect(resolvePointsInput({ amount: 3, note: "x" }, DEFAULT_EARNERS).ok).toBe(false);
    for (const amount of [0, 2.5, 201, -201]) {
      expect(resolvePointsInput({ amount, block: "conduct", note: "x" }, DEFAULT_EARNERS).ok).toBe(false);
    }
  });
});

describe("resolveBatch", () => {
  it("makes one row per team and earner, with the quantity multiplied in", () => {
    const r = resolveBatch(
      [
        { teamId: "a", earnerKey: "duel_win", quantity: 4 },
        { teamId: "b", earnerKey: "duel_win", quantity: 1 },
        { teamId: "a", earnerKey: "duel_series_win", quantity: 1 },
      ],
      DEFAULT_EARNERS,
      "Duel Night"
    );
    expect(r.ok && r.rows.map((x) => [x.team_id, x.earner_key, x.amount, x.note])).toEqual([
      ["a", "duel_win", 12, "x4 Duel Night"],
      ["b", "duel_win", 3, "Duel Night"],
      ["a", "duel_series_win", 6, "Duel Night"],
    ]);
  });

  it("skips untouched cells, and refuses an empty batch", () => {
    expect(resolveBatch([{ teamId: "a", earnerKey: "duel_win", quantity: 0 }], DEFAULT_EARNERS).ok).toBe(false);
  });

  it("fails the whole batch if any item is bad", () => {
    const r = resolveBatch(
      [
        { teamId: "a", earnerKey: "duel_win", quantity: 1 },
        { teamId: "b", earnerKey: "nope", quantity: 1 },
      ],
      DEFAULT_EARNERS
    );
    expect(r.ok).toBe(false);
  });
});

describe("groupLedger", () => {
  it("groups each save together, in newest-first order, and leaves loose entries alone", () => {
    const groups = groupLedger([
      { id: "1", batch_id: "B" },
      { id: "2", batch_id: "B" },
      { id: "3", batch_id: null },
      { id: "4", batch_id: "A" },
      { id: "5", batch_id: "A" },
      { id: "6", batch_id: "A" },
    ]);
    expect(groups.map((g) => [g.key, g.entries.map((e) => e.id)])).toEqual([
      ["B", ["1", "2"]],
      ["3", ["3"]],
      ["A", ["4", "5", "6"]],
    ]);
  });
});

describe("display helpers", () => {
  it("signs numbers", () => {
    expect([signed(3), signed(-2), signed(0)]).toEqual(["+3", "-2", "0"]);
  });

  it("describes an entry by its earner, its note, or both", () => {
    const labels = new Map([["duel_win", "Each duel won"]]);
    expect(describeEntry({ earner_key: "duel_win", note: null }, labels)).toBe("Each duel won");
    expect(describeEntry({ earner_key: "duel_win", note: "x3" }, labels)).toBe("Each duel won (x3)");
    expect(describeEntry({ earner_key: null, note: "Bonus" }, labels)).toBe("Bonus");
  });
});
