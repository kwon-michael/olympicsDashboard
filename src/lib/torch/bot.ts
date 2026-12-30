// A player with perfect foresight, for the tests: it looks for a way through
// the course by trying jumps, which proves there is one. It lunges only when
// a plain jump won't do.

import { FLAME_MAX, inputCode, newRun, step, type Run } from "@/lib/torch/engine";

export const HOLDS = [1, 7, 12, 17];
/** Ticks after the press to duck for a lunge; null is no lunge. Tried in order. */
export const LUNGES = [null, 8, 16, 24] as const;
type Lunge = (typeof LUNGES)[number];

export function copy(run: Run): Run {
  return { ...run, hazards: [...run.hazards], pits: [...run.pits], platforms: [...run.platforms], pickups: [...run.pickups], bonuses: [...run.bonuses], boosters: [...run.boosters], mirrors: [...run.mirrors], flares: [...run.flares] };
}

export interface Jump {
  /** Ticks to wait before pressing, then how long to hold, then when to lunge. */
  wait: number;
  hold: number;
  lunge: Lunge;
}

/** Whether duck is down `i` ticks after the press. */
const ducking = (lunge: number | null, i: number) => lunge !== null && i >= lunge && i < lunge + 2;

/** One jump from here to landing; null if it's death. */
function jump(from: Run, hold: number, lunge: Lunge): Run | null {
  const run = copy(from);
  let i = 0;
  for (; i < hold; i++) step(run, true, ducking(lunge, i));
  do step(run, false, ducking(lunge, i++));
  while (!run.dead && !run.grounded);
  return run.dead ? null : run;
}

/** Can this run get past `until` from here? Tries the fewest jumps first, and lunges last. */
function survives(from: Run, until: number, depth: number): boolean {
  const run = copy(from);
  const branches: Run[] = [];
  while (!run.dead && run.tick < until) {
    if (run.tick % 3 === 0) branches.push(copy(run));
    step(run, false);
  }
  if (!run.dead) return true;
  if (depth === 0) return false;
  branches.reverse();
  for (const lunge of LUNGES) {
    for (const b of branches) {
      for (const hold of HOLDS) {
        const next = jump(b, hold, lunge);
        if (next && (next.tick >= until || survives(next, until, depth - 1))) return true;
      }
    }
  }
  return false;
}

/**
 * The next jump to make, or null to keep running for now. Looks for embers
 * first, since the torch is what runs out. It looks well ahead: back-to-back
 * leaps need the run-up planned early.
 */
export function plan(from: Run, horizon = 160): Jump | null {
  const until = from.tick + horizon;
  const run = copy(from);
  let safe: Jump | null = null;
  const options: { wait: number; run: Run }[] = [];
  while (!run.dead && run.tick < from.tick + 70) {
    options.push({ wait: run.tick - from.tick, run: copy(run) });
    step(run, false);
  }
  for (const lunge of LUNGES) {
    for (const o of options) {
      for (const hold of HOLDS) {
        const next = jump(o.run, hold, lunge);
        if (!next) continue;
        const ember = next.embers > from.embers;
        if (!ember && safe) continue;
        if (!survives(next, Math.max(until, next.tick + 60), 3)) continue;
        if (ember && from.flame < FLAME_MAX * 0.85) return { wait: o.wait, hold, lunge };
        safe ??= { wait: o.wait, hold, lunge };
      }
    }
    if (safe) break;
  }
  return survives(from, until, 0) ? null : safe;
}

/**
 * The same, but aiming for the middle of the time a jump would work in, the
 * way a person does. With `slip`, that's a fair stand-in for a player.
 */
export function planCentred(from: Run): Jump | null {
  if (survives(from, from.tick + 45, 0)) return null;
  const run = copy(from);
  const options: Run[] = [];
  while (!run.dead && run.tick < from.tick + 70) {
    options.push(copy(run));
    step(run, false);
  }
  for (const lunge of LUNGES) {
    let best: (Jump & { width: number }) | null = null;
    for (const hold of HOLDS) {
      let start = -1;
      for (let w = 0; w <= options.length; w++) {
        const next = w < options.length ? jump(options[w], hold, lunge) : null;
        const good = !!next && survives(next, next.tick + 40, 2);
        if (good && start < 0) start = w;
        if (!good && start >= 0) {
          const got = jump(options[(start + w - 1) >> 1], hold, lunge);
          const width = w - start + (got && got.embers > from.embers && from.flame < 700 ? 12 : 0);
          if (!best || width > best.width) best = { wait: (start + w - 1) >> 1, hold, lunge, width };
          start = -1;
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** Plays `seed` for up to `seconds`; `slip` changes when each press lands. */
export function play(seed: number, seconds: number, slip?: () => number): { run: Run; inputs: number[] } {
  const run = newRun(seed);
  const inputs: number[] = [];
  let held = false;
  let duck = false;
  const tick = (h: boolean, d = false) => {
    if (h !== held) inputs.push(inputCode(run.tick + 1, false));
    if (d !== duck) inputs.push(inputCode(run.tick + 1, true));
    held = h;
    duck = d;
    step(run, h, d);
  };
  while (!run.dead && run.tick < seconds * 60) {
    const next = run.grounded ? (slip ? planCentred(run) : plan(run)) : null;
    if (!next) {
      for (let i = 0; i < 6 && !run.dead; i++) tick(false);
      continue;
    }
    for (let i = Math.max(0, next.wait + (slip?.() ?? 0)); i > 0 && !run.dead; i--) tick(false);
    if (run.dead) break;
    const lunge = next.lunge === null ? null : Math.max(2, next.lunge + Math.round((slip?.() ?? 0) / 2));
    let i = 0;
    for (; i < next.hold && !run.dead; i++) tick(true, ducking(lunge, i));
    while (!run.dead && (i === next.hold || !run.grounded)) tick(false, ducking(lunge, i++));
  }
  return { run, inputs };
}
