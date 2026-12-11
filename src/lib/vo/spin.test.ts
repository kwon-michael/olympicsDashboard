import { describe, expect, it } from "vitest";
import {
  REEL_LENGTH,
  REEL_START,
  REEL_WIN_AT,
  cardAt,
  isRevealPending,
  reelItems,
  reelStop,
  spinFrame,
  unitHash,
} from "@/lib/vo/spin";

const options = ["a", "b", "c", "d", "e", "f", "g"].map((id) => ({ id, label: id.toUpperCase() }));
const spinRow = (result_index: number, nonce: string, opts = options) => ({
  options: opts,
  result_index,
  nonce,
  started_at: "2027-01-06T20:00:00.000Z",
  duration_ms: 7000,
});
const START = Date.parse("2027-01-06T20:00:00.000Z");

describe("unboxing reel", () => {
  it("stops on the server's result, whatever the result and nonce", () => {
    for (let r = 0; r < options.length; r++) {
      for (const nonce of ["n1", "n2", "xyz", "0f9c2e"]) {
        const spin = spinRow(r, nonce);
        const items = reelItems(spin);
        const end = spinFrame(spin, START + 7000);
        expect(cardAt(end.position)).toBe(REEL_WIN_AT);
        expect(items[cardAt(end.position)]).toBe(r);
      }
    }
  });

  it("stops well inside the winning card, never on an edge", () => {
    for (const nonce of ["a", "b", "c", "d", "e"]) {
      const within = reelStop({ nonce }) - REEL_WIN_AT;
      expect(within).toBeGreaterThanOrEqual(0.15);
      expect(within).toBeLessThanOrEqual(0.85);
    }
  });

  it("builds the same strip on every screen, from options only", () => {
    const one = reelItems(spinRow(3, "same-nonce"));
    const two = reelItems(structuredClone(spinRow(3, "same-nonce")));
    expect(two).toEqual(one);
    expect(one).toHaveLength(REEL_LENGTH);
    expect(one.every((i) => i >= 0 && i < options.length)).toBe(true);
    expect(reelItems(spinRow(3, "other-nonce"))).not.toEqual(one);
  });

  it("is at the same place on every screen at the same moment", () => {
    const spin = spinRow(3, "same-nonce");
    for (const t of [-500, 0, 1234, 3500, 6999, 7000, 9000]) {
      expect(spinFrame(structuredClone(spin), START + t)).toEqual(spinFrame(spin, START + t));
    }
  });

  it("waits, spins, then rests", () => {
    const spin = spinRow(0, "n");
    expect(spinFrame(spin, START - 1)).toMatchObject({ phase: "waiting", position: REEL_START });
    expect(spinFrame(spin, START + 3500).phase).toBe("spinning");
    expect(spinFrame(spin, START + 7000).phase).toBe("done");
    expect(spinFrame(spin, START + 60000).position).toBe(reelStop(spin));
  });

  it("works with only two options (Block 2's game 3)", () => {
    const two = options.slice(0, 2);
    for (const r of [0, 1]) {
      const spin = spinRow(r, `n${r}`, two);
      expect(reelItems(spin)[cardAt(spinFrame(spin, START + 7000).position)]).toBe(r);
    }
  });

  it("keeps the result hidden until the reel has stopped", () => {
    const spin = spinRow(0, "n");
    expect(isRevealPending(spin, START + 6999)).toBe(true);
    expect(isRevealPending(spin, START + 7000)).toBe(false);
  });

  it("hashes stably into [0, 1)", () => {
    expect(unitHash("abc")).toBe(unitHash("abc"));
    for (const s of ["", "a", "nonce:reel", "x".repeat(100)]) {
      expect(unitHash(s)).toBeGreaterThanOrEqual(0);
      expect(unitHash(s)).toBeLessThan(1);
    }
  });
});
