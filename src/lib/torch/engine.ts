// ============================================
// Torch Run — the game itself
// ============================================
// A runner who never stops, one button, and a torch that's always burning
// down. No drawing, no clock and no randomness from outside: the whole run is
// decided by a seed and the ticks on which the button changed. That's what
// lets the server play a run back and work out the score for itself
// (replay, below), so nobody can send one in.
//
// For that to hold, every device has to get exactly the same answer:
//   * time is a fixed 60 ticks a second, never a frame's length
//   * only + - * / and comparisons on numbers (no Math.sin and friends, whose
//     last digit is up to the browser)
//   * all chance comes from the seeded generator in the state
//
// Changing anything in here changes what a run scores, so don't deploy a
// change while a prelim is open.
//
// Units are pixels of the 320-wide game screen. Heights go up from the ground.

export const TICK_HZ = 60;
export const VIEW_W = 320;
/** Where the runner stands on the screen. */
export const RUNNER_X = 48;
export const RUNNER_W = 10;
export const RUNNER_H = 18;
export const FLAME_MAX = 1000;
/** A run that's still going after this many ticks (20 minutes) just ends. */
export const MAX_TICKS = 20 * 60 * TICK_HZ;

const JUMP = 5;
/** Holding the button floats the rise, for this many ticks at most. */
const HOLD_TICKS = 16;
const GRAVITY_HELD = 0.2;
const GRAVITY = 0.42;
const MAX_FALL = 7;
/** A press this soon before landing still jumps. */
const BUFFER_TICKS = 7;
/** A press this soon after running off an edge still jumps. */
const COYOTE_TICKS = 5;

const EMBER_FLAME = 350;
const EMBER_SCORE = 25;
/** Stars: points only, no flame, always somewhere risky. */
const STAR_SCORE = 100;
const STAR_FROM_TICK = 10 * TICK_HZ;
const STAR_CHANCE = 0.1;
/**
 * Boosts: run into one and you're faster for the rest of the run, and they
 * stack. Faster means points come quicker, but so does everything else. They
 * sit where an ordinary jump takes you, so dodging one takes a different jump.
 */
const BOOST = 0.08;
const BOOST_FROM_TICK = 20 * TICK_HZ;
const BOOST_CHANCE = 0.07;
const PX_PER_POINT = 10;

export type HazardKind = "low" | "tall" | "flyer";
export interface Hazard {
  kind: HazardKind;
  x: number;
  w: number;
  /** Height of its underside. */
  y: number;
  h: number;
}
export interface Pit {
  x: number;
  w: number;
}
export interface Platform {
  x: number;
  w: number;
  low: number;
  travel: number;
  phase: number;
  /** Red-hot: land on it and you're done. */
  hot: boolean;
}
export interface Ember {
  x: number;
  y: number;
}
export type Death = "hit" | "fell" | "flame" | "burned" | "flare" | "time";

/**
 * A flare thrown from up ahead. It sits still until you're `FLARE_WAKE` away,
 * then flies at you. Replaced, never changed, each tick, so copies of a run
 * don't share them.
 */
export interface Flare {
  x: number;
  y: number;
  awake: boolean;
}
/** Low ones you jump; high ones fly at head height, so stay down. */
export const FLARE_LOW = 2;
export const FLARE_HIGH = 22;
export const FLARE_W = 8;
export const FLARE_H = 5;
/** How fast a flare flies, on top of you running into it. */
export const FLARE_SPEED = 2;
/** How far ahead it wakes: a little off the right edge, so you get a warning. */
export const FLARE_WAKE = 440;

export interface Run {
  tick: number;
  rng: number;
  /** World position of the runner's left edge: the distance run. */
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  held: boolean;
  hold: number;
  buffer: number;
  coyote: number;
  flame: number;
  embers: number;
  dead: Death | null;
  hazards: Hazard[];
  pits: Pit[];
  platforms: Platform[];
  pickups: Ember[];
  /** Stars still out there, and how many were caught. */
  bonuses: Ember[];
  stars: number;
  /** Boosts still out there, and how many were run into. */
  boosters: Ember[];
  boosts: number;
  flares: Flare[];
  /** Where the next pattern goes, and the tick the last ember was due. */
  nextX: number;
  emberTick: number;
}

/** Linear between [seconds, value] points, flat past the ends. */
function ramp(tick: number, points: readonly (readonly [number, number])[]): number {
  const s = tick / TICK_HZ;
  for (let i = 1; i < points.length; i++) {
    const [s1, v1] = points[i];
    if (s < s1) {
      const [s0, v0] = points[i - 1];
      return v0 + ((v1 - v0) * (s - s0)) / (s1 - s0);
    }
  }
  return points[points.length - 1][1];
}

/** Pixels a tick. */
export const speedAt = (tick: number) =>
  ramp(tick, [[0, 2.8], [8, 3.4], [18, 4.2], [30, 5], [50, 6], [80, 7], [150, 9]]);
/** Pixels a tick for this run, with its boosts. */
export const speedOf = (run: Pick<Run, "boosts">, tick: number) => speedAt(tick) * (1 + BOOST * run.boosts);
/** Seconds a full torch lasts. */
const burnSeconds = (tick: number) => ramp(tick, [[0, 12], [20, 10], [40, 8.5], [70, 7.5], [120, 6.8]]);
/** Ticks of clear ground between patterns, before a random extra. */
/** How often the next stretch follows straight on, with barely a breather. */
const chainChance = (tick: number) => ramp(tick, [[0, 0], [25, 0.1], [50, 0.25], [90, 0.4], [150, 0.5]]);
const restTicks = (tick: number) => ramp(tick, [[0, 48], [15, 36], [35, 28], [60, 22], [100, 18], [150, 15]]);
/** Seconds between embers. */
const emberSeconds = (tick: number) => ramp(tick, [[0, 3.6], [40, 2.6], [70, 2.2], [120, 2]]);

/** mulberry32: small, and the same everywhere. Returns [0, 1). */
function random(run: Run): number {
  run.rng = (run.rng + 0x6d2b79f5) | 0;
  let t = run.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function newRun(seed: number): Run {
  return {
    tick: 0,
    rng: seed | 0,
    x: 0,
    y: 0,
    vy: 0,
    grounded: true,
    held: false,
    hold: 0,
    buffer: 0,
    coyote: COYOTE_TICKS,
    flame: FLAME_MAX,
    embers: 0,
    dead: null,
    hazards: [],
    pits: [],
    platforms: [],
    pickups: [],
    bonuses: [],
    stars: 0,
    boosters: [],
    boosts: 0,
    flares: [],
    nextX: VIEW_W + 40,
    emberTick: 0,
  };
}

/** Points: distance, plus a bonus for each ember and each star. */
export function scoreOf(run: Pick<Run, "x" | "embers" | "stars">): number {
  return Math.floor(run.x / PX_PER_POINT) + run.embers * EMBER_SCORE + run.stars * STAR_SCORE;
}

/** A moving platform's top: up and down in a straight line, 2 seconds a lap. */
export function platformTop(p: Platform, tick: number): number {
  const lap = (tick + p.phase) % 120;
  return p.low + (p.travel * (lap < 60 ? lap : 120 - lap)) / 60;
}

// ---- The course ----

type Pattern =
  | "low"
  | "twin"
  | "tall"
  | "pit"
  | "flyer"
  | "lowLow"
  | "flyerLow"
  | "lowFlyer"
  | "pitLow"
  | "tallPit"
  | "platform"
  | "fork"
  | "steps"
  | "ledge"
  | "tower"
  | "flareLow"
  | "flareHigh"
  | "flarePair";

/** What can turn up from each second on. Repeats make one likelier. */
const STAGES: readonly (readonly [number, readonly Pattern[]])[] = [
  [0, ["low"]],
  [4, ["low", "low", "twin"]],
  [10, ["low", "twin", "tall", "pit", "pit"]],
  [20, ["twin", "tall", "pit", "flyer", "lowLow", "flyerLow", "pitLow", "ledge"]],
  [25, ["twin", "tall", "pit", "flyer", "lowLow", "flyerLow", "pitLow", "ledge", "flareLow"]],
  [35, ["tall", "pit", "lowLow", "flyerLow", "lowFlyer", "pitLow", "tallPit", "platform", "fork", "ledge", "ledge", "flareLow", "flareHigh"]],
  [60, ["lowLow", "flyerLow", "lowFlyer", "pitLow", "tallPit", "fork", "steps", "ledge", "ledge", "tower", "flareHigh", "flarePair"]],
  [90, ["lowFlyer", "pitLow", "tallPit", "fork", "steps", "ledge", "ledge", "tower", "tower", "flareLow", "flarePair", "flarePair"]],
];

/** How far apart the levels are: the ground, then one and two walkways up. */
export const LEVEL = 40;

function addHazard(run: Run, kind: HazardKind, x: number, w = 10, base = 0) {
  const shape = kind === "low" ? { y: 0, h: 14 } : kind === "tall" ? { y: 0, h: 34 } : { y: 25, h: 45 };
  run.hazards.push({ kind, x, w, h: shape.h, y: base + shape.y });
}

/**
 * A flare that reaches you at about `meet`. It wakes when you're FLARE_WAKE
 * short of it, and you close at your speed plus its own, so it has to start
 * that much further on.
 */
function addFlare(run: Run, meet: number, y: number, t: number) {
  run.flares.push({ x: meet + (FLARE_WAKE * FLARE_SPEED) / (t + FLARE_SPEED), y, awake: false });
}

type WalkwayThing = "hurdle" | "gap" | "hot" | "column" | "crates";

/**
 * A raised walkway from `from` to `to` at `low`, with `count` things on it,
 * kept clear of `clearStart` at its start and `clearEnd` at its end. Returns
 * spots for embers, and a star and a boost.
 */
function layWalkway(run: Run, from: number, to: number, low: number, count: number, t: number, seconds: number, clearStart: number, clearEnd: number) {
  const kinds: WalkwayThing[] = ["hurdle", "gap", "hurdle", "gap", "hot"];
  if (seconds >= 35) kinds.push("hot", "column", "crates");
  if (seconds >= 60) kinds.push("crates", "gap", "column");
  const first = from + clearStart;
  const room = to - clearEnd - first;
  const n = Math.max(0, Math.min(count, Math.floor(room / (t * 34)) + 1));
  const spacing = n > 1 ? room / (n - 1) : 0;
  const embers: Ember[] = [];
  let star: Ember | null = null;
  let boost: Ember | null = null;
  let piece = from;
  for (let i = 0; i < n; i++) {
    const at = first + spacing * i + random(run) * t * 4;
    const kind = kinds[Math.floor(random(run) * kinds.length)];
    if (kind === "hurdle" || kind === "crates") {
      addHazard(run, kind === "hurdle" ? "low" : "tall", at, 10, low);
      embers.push({ x: at + 1, y: low + (kind === "hurdle" ? 54 : 62) });
      boost ??= kind === "hurdle" ? { x: at + 1, y: low + 30 } : null;
    } else if (kind === "column") {
      addHazard(run, "flyer", at, 14, low);
      embers.push({ x: at + 14 + t * 20, y: low + 46 });
    } else {
      const w = kind === "gap" ? t * (16 + random(run) * 6) : t * (16 + random(run) * 4);
      run.platforms.push({ x: piece, w: at - piece, low, travel: 0, phase: 0, hot: false });
      if (kind === "hot") run.platforms.push({ x: at, w, low, travel: 0, phase: 0, hot: true });
      else run.pits.push({ x: at, w });
      embers.push({ x: at + w / 2 - 4, y: low + 52 });
      star ??= { x: at + w / 2 - 4, y: low + 64 };
      piece = at + w;
    }
  }
  run.platforms.push({ x: piece, w: to - piece, low, travel: 0, phase: 0, hot: false });
  return { embers, star, boost };
}

/**
 * Lays the next pattern. Distances are in ticks of running at the speed the
 * runner will have on arrival, so a jump that fits at the start still fits at
 * full speed; only the time to see it coming shrinks.
 */
function layPattern(run: Run) {
  const arrival = run.tick + Math.floor((run.nextX - run.x) / speedOf(run, run.tick));
  const t = speedOf(run, arrival);
  let choices = STAGES[0][1];
  for (const [from, patterns] of STAGES) if (arrival >= from * TICK_HZ) choices = patterns;
  const pattern = choices[Math.floor(random(run) * choices.length)];
  const x = run.nextX;
  let end = x;
  // Where an ember goes if one is due: always somewhere you have to jump for.
  let ember = { x, y: 38 };
  // Long stretches offer more than one spot, so the torch can keep going.
  let spots: Ember[] | null = null;
  // Where a star goes, if one turns up: none where it would be unfair.
  let star: Ember | null = null;
  // And a boost: in the way of the jump anyone would make.
  let boost: Ember | null = null;

  switch (pattern) {
    case "low":
      addHazard(run, "low", x);
      end = x + 10;
      ember = { x: x + 1, y: 54 };
      star = { x: x + 1, y: 66 };
      boost = { x: x + 1, y: 30 };
      break;
    case "twin":
      addHazard(run, "low", x, 22);
      end = x + 22;
      ember = { x: x + 7, y: 54 };
      star = { x: x + 7, y: 66 };
      boost = { x: x + 7, y: 30 };
      break;
    case "tall":
      addHazard(run, "tall", x);
      end = x + 10;
      ember = { x: x + 1, y: 62 };
      star = { x: x + 1, y: 70 };
      break;
    case "pit": {
      const w = t * (18 + random(run) * 9);
      run.pits.push({ x, w });
      end = x + w;
      ember = { x: x + w / 2 - 4, y: 54 };
      star = { x: x + w / 2 - 4, y: 68 };
      boost = { x: x + w / 2 - 4, y: 26 };
      break;
    }
    case "flyer":
      addHazard(run, "flyer", x, 14);
      end = x + 14;
      ember = { x: x + 14 + t * 20, y: 46 };
      break;
    case "lowLow":
      addHazard(run, "low", x);
      end = x + t * 32;
      addHazard(run, "low", end);
      ember = { x: end + 1, y: 54 };
      star = { x: x + t * 18, y: 62 };
      boost = { x: x + t * 18, y: 0 };
      end += 10;
      break;
    case "flyerLow":
      addHazard(run, "flyer", x, 14);
      end = x + 14 + t * 22;
      addHazard(run, "low", end);
      ember = { x: end + 1, y: 54 };
      star = { x: end + 1, y: 68 };
      end += 10;
      break;
    case "lowFlyer":
      // A tap clears it; hang in the air and the flyer gets you.
      addHazard(run, "low", x);
      end = x + 10 + t * 24;
      addHazard(run, "flyer", end, 14);
      ember = { x: x + 1, y: 40 };
      end += 14;
      break;
    case "pitLow": {
      const w = t * 18;
      run.pits.push({ x, w });
      end = x + w + t * 28;
      addHazard(run, "low", end);
      ember = { x: x + w / 2 - 4, y: 52 };
      star = { x: end + 1, y: 66 };
      end += 10;
      break;
    }
    case "tallPit": {
      const w = t * 17;
      addHazard(run, "tall", x);
      const pit = x + 10 + t * 33;
      run.pits.push({ x: pit, w });
      ember = { x: pit + w / 2 - 4, y: 50 };
      star = { x: pit + w / 2 - 4, y: 66 };
      boost = { x: x + 10 + t * 18, y: 0 };
      end = pit + w;
      break;
    }
    case "platform": {
      const w = t * 62;
      run.pits.push({ x, w });
      run.platforms.push({ x: x + t * 20, w: t * 22, low: 4, travel: 14, phase: Math.floor(random(run) * 120), hot: false });
      ember = { x: x + t * 50, y: 56 };
      star = { x: x + t * 30, y: 48 };
      end = x + w;
      break;
    }
    case "fork": {
      // A low platform and a high one over the same pit, one of them red-hot.
      // A tap lands you low, a full hold lands you high: pick right.
      const w = t * 70;
      const highHot = random(run) < 0.5;
      run.pits.push({ x, w });
      run.platforms.push({ x: x + t * 10, w: t * 30, low: 10, travel: 0, phase: 0, hot: !highHot });
      run.platforms.push({ x: x + t * 14, w: t * 34, low: 50, travel: 0, phase: 0, hot: highHot });
      ember = highHot ? { x: x + t * 28, y: 38 } : { x: x + t * 34, y: 80 };
      // Right over the hot one.
      star = highHot ? { x: x + t * 30, y: 60 } : { x: x + t * 22, y: 22 };
      // You land well past the far edge, so leave room after it.
      end = x + w + t * 18;
      break;
    }
    case "steps": {
      // Three hops across a long pit. The middle one or the last may be
      // red-hot, and then you jump clean over it.
      const w = t * 92;
      const hot = Math.floor(random(run) * 3);
      run.pits.push({ x, w });
      run.platforms.push({ x: x + t * 8, w: t * 22, low: 10, travel: 0, phase: 0, hot: false });
      run.platforms.push({ x: x + t * 36, w: t * 20, low: 44, travel: 0, phase: 0, hot: hot === 1 });
      // Short of the far side, so there's room to drop past it when it's hot.
      run.platforms.push({ x: x + t * 62, w: t * 16, low: 10, travel: 0, phase: 0, hot: hot === 2 });
      ember = { x: x + t * 46, y: 78 };
      star = { x: x + t * 68, y: 30 };
      end = x + w + t * 18;
      break;
    }
    case "flareLow":
    case "flareHigh": {
      // Flat ground and one flare. Low: jump it. High: don't jump.
      const w = t * 70;
      const low = pattern === "flareLow";
      addFlare(run, x + w / 2, low ? FLARE_LOW : FLARE_HIGH, t);
      // Once it's gone by.
      ember = { x: x + w - t * 4, y: 40 };
      boost = low ? { x: x + w / 2, y: 26 } : null;
      end = x + w;
      break;
    }
    case "flarePair": {
      // A low one, then a high one right behind it: land and stay down.
      const w = t * 110;
      addFlare(run, x + t * 35, FLARE_LOW, t);
      addFlare(run, x + t * 78, FLARE_HIGH, t);
      ember = { x: x + w - t * 4, y: 40 };
      end = x + w;
      break;
    }
    case "ledge": {
      // A long walkway one level up over a pit, with things on it. More of
      // them the longer you've lasted.
      const seconds = arrival / TICK_HZ;
      const count = Math.min(8, 2 + Math.floor(seconds / 18));
      const from = x + t * 6;
      const to = from + t * (60 + count * 36 + random(run) * 40);
      run.pits.push({ x, w: to - x + t * 6 });
      const laid = layWalkway(run, from, to, LEVEL, count, t, seconds, t * 52, t * 20);
      spots = laid.embers;
      star = laid.star;
      boost = laid.boost;
      end = to + t * 22;
      break;
    }
    case "tower": {
      // Up one walkway, then up again to a second one above it.
      const seconds = arrival / TICK_HZ;
      const count = Math.min(7, 1 + Math.floor(seconds / 20));
      const from = x + t * 6;
      const turn = from + t * (110 + random(run) * 30);
      const upper = turn - t * 40;
      const to = turn + t * (40 + count * 36 + random(run) * 30);
      run.pits.push({ x, w: to - x + t * 8 });
      const lower = layWalkway(run, from, turn, LEVEL, 1, t, seconds, t * 52, t * 60);
      const top = layWalkway(run, upper, to, LEVEL * 2, count, t, seconds, t * 84, t * 20);
      spots = [...lower.embers, ...top.embers];
      star = top.star ?? lower.star;
      boost = lower.boost;
      end = to + t * 30;
      break;
    }
  }

  const every = emberSeconds(arrival) * TICK_HZ;
  for (const spot of spots ?? [ember]) {
    const due = arrival + Math.floor((spot.x - x) / t);
    if (due - run.emberTick < every) continue;
    run.pickups.push(spot);
    // Carry the lateness over, so embers keep to their rate on average.
    run.emberTick = Math.max(run.emberTick + every, due - every);
  }
  if (star && arrival >= STAR_FROM_TICK && random(run) < STAR_CHANCE) run.bonuses.push(star);
  if (boost && arrival >= BOOST_FROM_TICK && random(run) < BOOST_CHANCE) run.boosters.push(boost);
  const chained = random(run) < chainChance(arrival);
  run.nextX = end + t * (chained ? 18 + random(run) * 8 : restTicks(arrival) + random(run) * 22);
}

// ---- One tick ----

const overlapsX = (run: Run, x: number, w: number) => run.x + RUNNER_W - 2 > x && run.x + 2 < x + w;
/** Both feet over nothing. */
const overPit = (run: Run) => run.pits.some((p) => run.x + 2 > p.x && run.x + RUNNER_W - 2 < p.x + p.w);
/** The platform the runner is standing on, if any: the nearest to its feet. */
function standingOn(run: Run): Platform | undefined {
  let best: Platform | undefined;
  for (const p of run.platforms) {
    const gap = Math.abs(platformTop(p, run.tick) - run.y);
    if (!(gap <= 4 && overlapsX(run, p.x, p.w))) continue;
    const bestGap = best ? Math.abs(platformTop(best, run.tick) - run.y) : Infinity;
    // Touching the edge of a hot one while on a safe one is let off.
    if (gap < bestGap || (gap === bestGap && best?.hot && !p.hot)) best = p;
  }
  return best;
}
/** The platform a fall from `from` to the runner's height lands on: the highest. */
function landingOn(run: Run, from: number): Platform | undefined {
  let best: Platform | undefined;
  for (const p of run.platforms) {
    const top = platformTop(p, run.tick);
    if (!(from >= top - 2 && run.y <= top && overlapsX(run, p.x, p.w))) continue;
    const bestTop = best ? platformTop(best, run.tick) : -Infinity;
    if (top > bestTop || (top === bestTop && best?.hot && !p.hot)) best = p;
  }
  return best;
}

/** Moves the run on one tick, in place. `held` is the button on this tick. */
export function step(run: Run, held: boolean): void {
  if (run.dead) return;
  run.tick += 1;
  run.x += speedOf(run, run.tick);

  run.buffer = held && !run.held ? BUFFER_TICKS : Math.max(0, run.buffer - 1);
  run.held = held;
  run.coyote = run.grounded ? COYOTE_TICKS : Math.max(0, run.coyote - 1);

  if (run.buffer > 0 && run.coyote > 0) {
    run.vy = JUMP;
    run.grounded = false;
    run.coyote = 0;
    run.buffer = 0;
    run.hold = HOLD_TICKS;
  }

  if (run.grounded) {
    const under = standingOn(run);
    if (under) {
      run.y = platformTop(under, run.tick);
      if (under.hot) run.dead = "burned";
    } else if (run.y > 0 || overPit(run)) {
      run.grounded = false;
      run.vy = 0;
    } else run.y = 0;
  } else {
    const floating = held && run.hold > 0 && run.vy > 0;
    run.hold = floating ? run.hold - 1 : 0;
    run.vy = Math.max(run.vy - (floating ? GRAVITY_HELD : GRAVITY), -MAX_FALL);
    const from = run.y;
    run.y += run.vy;
    if (run.vy <= 0) {
      const platform = landingOn(run, from);
      if (platform) {
        run.y = platformTop(platform, run.tick);
        run.vy = 0;
        run.grounded = true;
        if (platform.hot) run.dead = "burned";
      } else if (run.y <= 0 && from >= -3 && !overPit(run)) {
        run.y = 0;
        run.vy = 0;
        run.grounded = true;
      }
    }
    if (run.y < -16) run.dead = "fell";
  }

  // Flares wake, then fly at you.
  run.flares = run.flares.map((f) => {
    const awake = f.awake || f.x - run.x < FLARE_WAKE;
    return awake ? { x: f.x - FLARE_SPEED, y: f.y, awake } : f;
  });
  for (const f of run.flares) {
    if (overlapsX(run, f.x + 1, FLARE_W - 2) && run.y + 1 < f.y + FLARE_H && run.y + RUNNER_H - 2 > f.y) run.dead ??= "flare";
  }

  // A little smaller than it's drawn, so a graze is let off.
  for (const h of run.hazards) {
    if (overlapsX(run, h.x + 1, h.w - 2) && run.y + 1 < h.y + h.h && run.y + RUNNER_H - 2 > h.y) run.dead = "hit";
  }

  // Embers have to be touched, no closer than they're drawn.
  run.pickups = run.pickups.filter((e) => {
    const got = run.x + RUNNER_W > e.x && run.x < e.x + 8 && run.y < e.y + 8 && run.y + RUNNER_H > e.y;
    if (got) {
      run.embers += 1;
      run.flame = Math.min(FLAME_MAX, run.flame + EMBER_FLAME);
    }
    return !got;
  });

  run.bonuses = run.bonuses.filter((e) => {
    const got = run.x + RUNNER_W > e.x && run.x < e.x + 8 && run.y < e.y + 8 && run.y + RUNNER_H > e.y;
    if (got) run.stars += 1;
    return !got;
  });
  run.boosters = run.boosters.filter((e) => {
    const got = run.x + RUNNER_W > e.x && run.x < e.x + 8 && run.y < e.y + 8 && run.y + RUNNER_H > e.y;
    if (got) run.boosts += 1;
    return !got;
  });

  run.flame -= FLAME_MAX / (burnSeconds(run.tick) * TICK_HZ);
  if (run.flame <= 0) {
    run.flame = 0;
    run.dead ??= "flame";
  }
  if (run.tick >= MAX_TICKS) run.dead ??= "time";

  while (run.nextX < run.x + VIEW_W + 60) layPattern(run);
  const gone = run.x - RUNNER_X - 40;
  if (run.tick % 30 === 0) {
    run.hazards = run.hazards.filter((h) => h.x + h.w > gone);
    run.pits = run.pits.filter((p) => p.x + p.w > gone);
    run.platforms = run.platforms.filter((p) => p.x + p.w > gone);
    run.pickups = run.pickups.filter((e) => e.x > gone);
    run.bonuses = run.bonuses.filter((e) => e.x > gone);
    run.boosters = run.boosters.filter((e) => e.x > gone);
    run.flares = run.flares.filter((f) => f.x + FLARE_W > gone);
  }
}

// ---- Playing a run back ----

/** More button changes than a run could need: anything longer is refused. */
export const MAX_INPUTS = 20_000;

/** The ticks on which the button changed, in order, starting with a press. */
export function validInputs(inputs: unknown): inputs is number[] {
  if (!Array.isArray(inputs) || inputs.length > MAX_INPUTS) return false;
  let last = 0;
  for (const t of inputs) {
    if (!Number.isInteger(t) || t <= last || t > MAX_TICKS) return false;
    last = t;
  }
  return true;
}

/** Plays a whole run from its seed and button changes, to its death. */
export function replay(seed: number, inputs: number[]): Run {
  const run = newRun(seed);
  let held = false;
  let i = 0;
  while (!run.dead) {
    if (inputs[i] === run.tick + 1) {
      held = !held;
      i += 1;
    }
    step(run, held);
  }
  return run;
}
