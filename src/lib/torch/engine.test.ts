import { describe, expect, it } from "vitest";
import { play } from "@/lib/torch/bot";
import { FLARE_HIGH, FLARE_LOW, LEVEL, MIRROR_TICKS, PLATFORM_DEPTH, RUNNER_CROUCH_H, RUNNER_H, TICK_HZ, heightOf, inputCode, newRun, replay, scoreOf, speedAt, speedOf, step, validInputs } from "@/lib/torch/engine";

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

  // Slow: the bot looks a long way ahead, lunges included.
  it("always has a way through: two minutes on every course tried", () => {
    for (let seed = 1; seed <= 3; seed++) {
      const { run } = play(seed * 7919, 120);
      expect(run.dead).toBeNull();
    }
  }, 300_000);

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

  it("pays more for distance the faster it's going", () => {
    const at = (tick: number) => {
      const run = newRun(1);
      run.nextX = 1e9;
      run.flame = 1e9;
      run.tick = tick;
      for (let i = 0; i < 60; i++) step(run, false);
      return run.points / run.x;
    };
    expect(at(0)).toBeCloseTo(0.072, 2);
    expect(at(150 * TICK_HZ)).toBeGreaterThan(at(0) * 3);
  });

  it("scores 120 for a star, and gives no flame for it", () => {
    const run = newRun(1);
    run.nextX = 1e9;
    run.bonuses = [{ x: run.x + 20, y: 4 }];
    const flame = run.flame;
    for (let i = 0; i < 20; i++) step(run, false);
    expect(run.stars).toBe(1);
    expect(scoreOf(run)).toBe(Math.floor(run.points) + 120);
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

  it("ducks you lower on the ground, and lunges you forward in the air, once a jump", () => {
    const run = newRun(1);
    run.nextX = 1e9;
    run.flame = 1e9;
    step(run, false, true);
    expect(heightOf(run)).toBe(RUNNER_CROUCH_H);
    step(run, false, false);
    expect(heightOf(run)).toBe(RUNNER_H);

    const jumpAndMaybeLunge = (lunge: boolean) => {
      const r = newRun(1);
      r.nextX = 1e9;
      r.flame = 1e9;
      for (let i = 0; i < 10; i++) step(r, true);
      const from = r.x;
      // Duck twice in the air: only the first one lunges.
      for (let i = 0; i < 40 && !r.grounded; i++) step(r, false, lunge && (i < 3 || (i > 6 && i < 9)));
      return { gone: r.x - from, lunged: r.lunged };
    };
    const plain = jumpAndMaybeLunge(false);
    const dived = jumpAndMaybeLunge(true);
    expect(dived.gone).toBeGreaterThan(plain.gone + 40);
    expect(dived.gone).toBeLessThan(plain.gone + 140);
  });

  it("bumps your head on a platform above and brings you back down", () => {
    const run = newRun(1);
    run.nextX = 1e9;
    run.flame = 1e9;
    run.platforms = [{ x: 0, w: 2000, low: 40, travel: 0, phase: 0, hot: false }];
    let top = 0;
    for (let i = 0; i < 60; i++) {
      step(run, i < 17);
      top = Math.max(top, run.y);
    }
    expect(run.bumps).toBe(1);
    expect(top).toBeLessThanOrEqual(40 - PLATFORM_DEPTH - RUNNER_H);
    expect(run.y).toBe(0);
    expect(run.dead).toBe(null);
  });

  it("flips the world with a mirror, and counts distance double while it lasts", () => {
    const run = newRun(1);
    run.nextX = 1e9;
    run.flame = 1e9;
    run.mirrors = [{ x: run.x + 20, y: 4 }];
    for (let i = 0; i < 20; i++) step(run, false);
    expect(run.mirror).toBeGreaterThan(MIRROR_TICKS - 20);
    const plain = newRun(1);
    plain.nextX = 1e9;
    plain.flame = 1e9;
    for (let i = 0; i < 20; i++) step(plain, false);
    // From the mirror on, twice the points of the plain run.
    const [mirrored, unmirrored] = [run.points, plain.points];
    for (let i = 0; i < 60; i++) {
      step(run, false);
      step(plain, false);
    }
    expect(run.points - mirrored).toBeCloseTo((plain.points - unmirrored) * 2, 5);
    for (let i = 0; i < MIRROR_TICKS; i++) step(run, false);
    expect(run.mirror).toBe(0);
    const doubled = run.mirrorX;
    step(run, false);
    expect(run.mirrorX).toBe(doubled);
  });

  it("flips back if you run into a second mirror while flipped", () => {
    const run = newRun(1);
    run.nextX = 1e9;
    run.flame = 1e9;
    run.mirrors = [{ x: run.x + 20, y: 4 }, { x: run.x + 600, y: 4 }];
    for (let i = 0; i < 20; i++) step(run, false);
    expect(run.mirror).toBeGreaterThan(0);
    while (run.mirrors.length) step(run, false);
    expect(run.mirror).toBe(0);
    expect(run.flips).toBe(2);
  });

  it("clears 2 seconds of course after a mirror", () => {
    const run = newRun(1);
    run.nextX = 1e9;
    run.flame = 1e9;
    run.mirrors = [{ x: run.x + 20, y: 4 }];
    run.hazards = [
      { kind: "low", x: run.x + 120, w: 10, y: 0, h: 14 },
      { kind: "low", x: run.x + 2000, w: 10, y: 0, h: 14 },
    ];
    run.pits = [{ x: run.x + 200, w: 60 }];
    for (let i = 0; i < 2 * TICK_HZ && !run.dead; i++) step(run, false);
    expect(run.dead).toBe(null);
    expect(run.pits).toEqual([]);
    expect(run.hazards).toHaveLength(1);
  });

  it("gets you with a pipe unless you jump through its gap", () => {
    const course = () => {
      const run = newRun(1);
      run.nextX = 1e9;
      run.flame = 1e9;
      run.hazards = [
        { kind: "pipe", x: 200, w: 14, y: 0, h: 10 },
        { kind: "flue", x: 200, w: 14, y: 56, h: 400 },
      ];
      return run;
    };
    const stay = course();
    for (let i = 0; i < 100 && !stay.dead; i++) step(stay, false);
    expect(stay.dead).toBe("hit");
    const hop = course();
    while (hop.x < 200 - 40) step(hop, false);
    for (let i = 0; i < 100 && !hop.dead; i++) step(hop, i < 4);
    expect(hop.dead).toBe(null);
  });

  it("plays back ducks and lunges exactly", () => {
    const run = newRun(9);
    const inputs: number[] = [];
    let held = false;
    let duck = false;
    for (let i = 0; i < 1200 && !run.dead; i++) {
      const wantJump = i % 50 < 12;
      const wantDuck = i % 50 > 20 && i % 50 < 26;
      if (wantJump !== held) inputs.push(inputCode(run.tick + 1, false));
      if (wantDuck !== duck) inputs.push(inputCode(run.tick + 1, true));
      held = wantJump;
      duck = wantDuck;
      step(run, held, duck);
    }
    while (!run.dead) step(run, held, duck);
    expect(validInputs(inputs)).toBe(true);
    expect(replay(9, inputs)).toEqual(run);
  });

  // If this fails, the game scores differently than it did: fine between
  // prelims, never during one.
  it("still scores a known run the same", () => {
    let n = 5;
    const { inputs } = play(2027, 60, () => ((n = (n * 48271) % 2147483647) % 9) - 4);
    const run = replay(2027, inputs);
    expect([run.tick, run.dead, scoreOf(run)]).toMatchInlineSnapshot(`
      [
        3307,
        "flame",
        3391,
      ]
    `);
  });

  it("refuses button presses that couldn't have happened", () => {
    expect(validInputs([])).toBe(true);
    expect(validInputs([3, 9, 10])).toBe(true);
    for (const bad of [null, "1", [0], [1], [5, 5], [9, 3], [1.5], [NaN], [1e9], Array.from({ length: 40_001 }, (_, i) => i + 2)]) {
      expect(validInputs(bad)).toBe(false);
    }
  });
});
