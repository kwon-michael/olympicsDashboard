import { describe, expect, it } from "vitest";
import { play } from "@/lib/torch/bot";
import { FLARE_HIGH, FLARE_LOW, LEVEL, TICK_HZ, newRun, replay, scoreOf, speedAt, speedOf, step, validInputs } from "@/lib/torch/engine";

describe("Torch Run", () => {
  it("plays back to exactly the run that was played", () => {
    for (const seed of [1, 42, 2 ** 31 - 2]) {
      // A shaky player, so these end in a death like a real run.
      let n = seed;
      const { run, inputs } = play(seed, 300, () => ((n = (n * 48271) % 2147483647) % 25) - 12);
      expect(run.dead).not.toBeNull();
      expect(replay(seed, inputs)).toEqual(run);
    }
  });

  it("always has a way through: two minutes on every course tried", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { run } = play(seed * 7919, 120);
      expect(run.dead).toBeNull();
    }
  }, 60_000);

  it("is over within seconds for someone who never jumps, and mashing doesn't last", () => {
    expect(replay(7, []).tick).toBeLessThan(6 * TICK_HZ);
    const mash = Array.from({ length: 4000 }, (_, i) => (i + 1) * 4);
    expect(replay(7, mash).tick).toBeLessThan(60 * TICK_HZ);
  });

  it("gives a higher jump for holding longer", () => {
    const peak = (hold: number) => {
      const run = newRun(1);
      let top = 0;
      for (let i = 1; i < 45; i++) {
        step(run, i <= hold);
        top = Math.max(top, run.y);
      }
      return top;
    };
    expect(peak(1)).toBeGreaterThan(20);
    expect(peak(17)).toBeGreaterThan(peak(1) + 20);
  });

  it("scores 100 for a star, and gives no flame for it", () => {
    const run = newRun(1);
    run.nextX = 1e9;
    run.bonuses = [{ x: run.x + 20, y: 4 }];
    const flame = run.flame;
    for (let i = 0; i < 20; i++) step(run, false);
    expect(run.stars).toBe(1);
    expect(scoreOf(run)).toBe(Math.floor(run.x / 10) + 100);
    expect(run.flame).toBeLessThan(flame);
  });

  it("makes you faster for good with each boost, and they stack", () => {
    const run = newRun(1);
    run.nextX = 1e9;
    run.boosters = [{ x: run.x + 20, y: 4 }, { x: run.x + 60, y: 4 }];
    for (let i = 0; i < 40; i++) step(run, false);
    expect(run.boosts).toBe(2);
    expect(speedOf(run, run.tick)).toBeCloseTo(speedAt(run.tick) * 1.16);
  });

  it("burns you on a red-hot platform, and not on a safe one", () => {
    for (const hot of [true, false]) {
      const run = newRun(1);
      run.nextX = 1e9;
      run.pits = [{ x: 0, w: 500 }];
      run.platforms = [{ x: 0, w: 500, low: 20, travel: 0, phase: 0, hot }];
      run.y = 40;
      run.grounded = false;
      for (let i = 0; i < 30; i++) step(run, false);
      expect(run.dead).toBe(hot ? "burned" : null);
    }
  });

  it("lets you run along a raised walkway, and its hurdles still get you", () => {
    for (const hurdle of [false, true]) {
      const run = newRun(1);
      run.nextX = 1e9;
      run.pits = [{ x: 0, w: 2000 }];
      run.platforms = [{ x: 0, w: 2000, low: LEVEL * 2, travel: 0, phase: 0, hot: false }];
      run.hazards = hurdle ? [{ kind: "low", x: 300, w: 10, y: LEVEL * 2, h: 14 }] : [];
      run.y = LEVEL * 2;
      run.flame = 1000;
      for (let i = 0; i < 200; i++) step(run, false);
      expect(run.dead).toBe(hurdle ? "hit" : null);
      if (!hurdle) expect(run.y).toBe(LEVEL * 2);
    }
  });

  it("lets you off for touching the edge of a hot piece from a safe one", () => {
    const run = newRun(1);
    run.nextX = 1e9;
    run.pits = [{ x: 0, w: 500 }];
    run.platforms = [
      { x: 0, w: 108, low: LEVEL, travel: 0, phase: 0, hot: false },
      { x: 108, w: 60, low: LEVEL, travel: 0, phase: 0, hot: true },
    ];
    run.x = 103;
    run.y = LEVEL;
    step(run, false);
    expect(run.dead).toBe(null);
  });

  it("sends flares at you: jump the low ones, stay down for the high ones", () => {
    const flat = (y: number) => {
      const run = newRun(1);
      run.nextX = 1e9;
      run.flame = 1000;
      run.flares = [{ x: 600, y, awake: false }];
      return run;
    };
    // Standing still: the low one gets you, the high one flies over.
    for (const [y, dead] of [[FLARE_LOW, "flare"], [FLARE_HIGH, null]] as const) {
      const run = flat(y);
      for (let i = 0; i < 200 && !run.dead; i++) step(run, false);
      expect(run.dead).toBe(dead);
    }
    // Jumping into the high one gets you.
    const run = flat(FLARE_HIGH);
    while (run.flares[0].x - run.x > 30) step(run, false);
    for (let i = 0; i < 40 && !run.dead; i++) step(run, i < 12);
    expect(run.dead).toBe("flare");
  });

  // If this fails, the game scores differently than it did: fine between
  // prelims, never during one.
  it("still scores a known run the same", () => {
    let n = 5;
    const { inputs } = play(2027, 60, () => ((n = (n * 48271) % 2147483647) % 9) - 4);
    const run = replay(2027, inputs);
    expect([run.tick, run.dead, scoreOf(run)]).toMatchInlineSnapshot(`
      [
        2956,
        "flame",
        1966,
      ]
    `);
  });

  it("refuses button presses that couldn't have happened", () => {
    expect(validInputs([])).toBe(true);
    expect(validInputs([3, 9, 10])).toBe(true);
    for (const bad of [null, "1", [0], [5, 5], [9, 3], [1.5], [NaN], [1e9], Array.from({ length: 20_001 }, (_, i) => i + 1)]) {
      expect(validInputs(bad)).toBe(false);
    }
  });
});
