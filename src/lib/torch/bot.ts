// A player with perfect foresight, for the tests: it looks for a way through
// the course by trying jumps, which proves there is one.

import { FLAME_MAX, newRun, step, type Run } from "@/lib/torch/engine";

export const HOLDS = [1, 7, 12, 17];

export function copy(run: Run): Run {
  return { ...run, hazards: [...run.hazards], pits: [...run.pits], platforms: [...run.platforms], pickups: [...run.pickups], bonuses: [...run.bonuses], boosters: [...run.boosters], flares: [...run.flares] };
}

export interface Jump {
  /** Ticks to wait before pressing, then how long to hold. */
  wait: number;
  hold: number;
}

/** Runs on without jumping; null if that's death, else the run `ticks` later. */
function jump(from: Run, hold: number): Run | null {
  const run = copy(from);
  for (let i = 0; i < hold; i++) step(run, true);
  do step(run, false);
  while (!run.dead && !run.grounded);
  return run.dead ? null : run;
}

/** Can this run get past `until` from here? Tries the fewest jumps first. */
function survives(from: Run, until: number, depth: number): boolean {
  const run = copy(from);
  const branches: Run[] = [];
  while (!run.dead && run.tick < until) {
    if (run.tick % 3 === 0) branches.push(copy(run));
    step(run, false);
  }
  if (!run.dead) return true;
  if (depth === 0) return false;
  for (const b of branches.reverse()) {
    for (const hold of HOLDS) {
      const next = jump(b, hold);
      if (next && (next.tick >= until || survives(next, until, depth - 1))) return true;
    }
  }
  return false;
}

/**
 * The next jump to make, or null to keep running for now. Looks for embers
 * first, since the torch is what runs out.
 */
export function plan(from: Run, horizon = 110): Jump | null {
  const until = from.tick + horizon;
  const run = copy(from);
  let safe: Jump | null = null;
  const options: { wait: number; run: Run }[] = [];
  while (!run.dead && run.tick < from.tick + 70) {
    options.push({ wait: run.tick - from.tick, run: copy(run) });
    step(run, false);
  }
  for (const o of options) {
    for (const hold of HOLDS) {
      const next = jump(o.run, hold);
      if (!next) continue;
      const ember = next.embers > from.embers;
      if (!ember && safe) continue;
      if (!survives(next, Math.max(until, next.tick + 60), 3)) continue;
      if (ember && from.flame < FLAME_MAX * 0.85) return { wait: o.wait, hold };
      safe ??= { wait: o.wait, hold };
    }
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
  let best: (Jump & { width: number }) | null = null;
  for (const hold of HOLDS) {
    let start = -1;
    for (let w = 0; w <= options.length; w++) {
      const next = w < options.length ? jump(options[w], hold) : null;
      const good = !!next && survives(next, next.tick + 40, 2);
      if (good && start < 0) start = w;
      if (!good && start >= 0) {
        const got = jump(options[(start + w - 1) >> 1], hold);
        const width = w - start + (got && got.embers > from.embers && from.flame < 700 ? 12 : 0);
        if (!best || width > best.width) best = { wait: (start + w - 1) >> 1, hold, width };
        start = -1;
      }
    }
  }
  return best;
}

/** Plays `seed` for up to `seconds`; `slip` changes when each press lands. */
export function play(seed: number, seconds: number, slip?: () => number): { run: Run; inputs: number[] } {
  const run = newRun(seed);
  const inputs: number[] = [];
  const press = (held: boolean) => {
    inputs.push(run.tick + 1);
    step(run, held);
  };
  while (!run.dead && run.tick < seconds * 60) {
    const next = run.grounded ? (slip ? planCentred(run) : plan(run)) : null;
    if (!next) {
      for (let i = 0; i < 6 && !run.dead; i++) step(run, false);
      continue;
    }
    for (let i = Math.max(0, next.wait + (slip?.() ?? 0)); i > 0 && !run.dead; i--) step(run, false);
    if (run.dead) break;
    press(true);
    for (let i = 1; i < next.hold && !run.dead; i++) step(run, true);
    if (run.dead) break;
    press(false);
    while (!run.grounded && !run.dead) step(run, false);
  }
  return { run, inputs };
}
