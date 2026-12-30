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
/** Ducked, or mid-lunge: lower, so you fit through tighter spots. */
export const RUNNER_CROUCH_H = 10;
/** How thick a platform is: jump into its underside and you bump your head. */
export const PLATFORM_DEPTH = 6;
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
const EMBER_SCORE = 24;
/** Stars: points only, no flame, always somewhere risky. */
const STAR_SCORE = 120;
const STAR_FROM_TICK = 10 * TICK_HZ;
const STAR_CHANCE = 0.2;
/**
 * Boosts: run into one and you're faster for the rest of the run, and they
 * stack. Faster means points come quicker, but so does everything else. They
 * sit where an ordinary jump takes you, so dodging one takes a different jump.
 */
const BOOST = 0.08;
const BOOST_FROM_TICK = 20 * TICK_HZ;
const BOOST_CHANCE = 0.12;
/**
 * Points for distance: 0.72 for every 10 pixels at the starting speed, worth
 * more the faster the game is going, so lasting longer pays off more and more.
 * Sized so a great run (2 minutes) is about 35% of a perfect 20-question
 * Kahoot plus that run.
 */
const PX_PER_POINT = 10;
const POINT_GROWTH = 0.72;
/** What a pixel is worth at this tick. */
const pointsPerPx = (tick: number) => (POINT_GROWTH * speedAt(tick)) / speedAt(0) / PX_PER_POINT;
/**
 * Lunge: duck in the air and you dive forward, once a jump, going twice as
 * fast for a moment and barely falling.
 */
const LUNGE_TICKS = 8;
const LUNGE_PUSH = 1;
const LUNGE_FALL = -1.2;
/**
 * Mirror: run into one and the world flips, so you're running right to left
 * for a while. Distance counts double while it lasts. Run into another while
 * flipped and it flips straight back.
 */
export const MIRROR_TICKS = 10 * TICK_HZ;
const MIRROR_FROM_TICK = 30 * TICK_HZ;
const MIRROR_CHANCE = 0.3;
/** After a mirror, this long of clear ground while you get your bearings. */
const MIRROR_CLEAR_TICKS = 2 * TICK_HZ;
/** Pipes: a pillar up from the ground and a flue down from above, with a gap to jump through. */
export const PIPE_W = 14;

export type HazardKind = "low" | "tall" | "flyer" | "pipe" | "flue";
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
  /** The duck button, and the lunge: ticks left of it, and whether this jump's had one. */
  crouch: boolean;
  lunge: number;
  lunged: boolean;
  /** Times you've bumped your head, for the sound. */
  bumps: number;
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
  /** Mirrors still out there, ticks left of being mirrored, and the distance run mirrored. */
  mirrors: Ember[];
  mirror: number;
  mirrorX: number;
  /** Mirrors run into, either way. */
  flips: number;
  /** Points for distance so far, doubled while mirrored. */
  points: number;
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
    crouch: false,
    lunge: 0,
    lunged: false,
    bumps: 0,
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
    mirrors: [],
    mirror: 0,
    mirrorX: 0,
    flips: 0,
    points: 0,
    flares: [],
    nextX: VIEW_W + 40,
    emberTick: 0,
  };
}

/** Points: distance (worth more as it speeds up, double while mirrored), plus a bonus for each ember and each star. */
export function scoreOf(run: Pick<Run, "points" | "embers" | "stars">): number {
  return Math.floor(run.points) + run.embers * EMBER_SCORE + run.stars * STAR_SCORE;
}

/** How tall the runner is right now: ducked on the ground, or lunging, is lower. */
export const heightOf = (run: Pick<Run, "lunge" | "crouch" | "grounded">) =>
  run.lunge > 0 || (run.crouch && run.grounded) ? RUNNER_CROUCH_H : RUNNER_H;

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
  | "flarePair"
  | "pipes"
  | "leap"
  | "leapLow";

/** What can turn up from each second on. Repeats make one likelier. */
const STAGES: readonly (readonly [number, readonly Pattern[]])[] = [
  [0, ["low"]],
  [4, ["low", "low", "twin"]],
  [10, ["low", "twin", "tall", "pit", "pit"]],
  [20, ["twin", "tall", "pit", "flyer", "lowLow", "flyerLow", "pitLow", "ledge"]],
  [25, ["twin", "tall", "pit", "flyer", "lowLow", "flyerLow", "pitLow", "ledge", "flareLow"]],
  [30, ["twin", "tall", "pit", "flyer", "lowLow", "flyerLow", "pitLow", "ledge", "flareLow", "pipes"]],
  [35, ["tall", "pit", "lowLow", "flyerLow", "lowFlyer", "pitLow", "tallPit", "platform", "fork", "ledge", "ledge", "flareLow", "flareHigh", "pipes"]],
  [40, ["tall", "pit", "lowLow", "flyerLow", "lowFlyer", "pitLow", "tallPit", "platform", "fork", "ledge", "ledge", "flareLow", "flareHigh", "pipes", "leap"]],
  [60, ["lowLow", "flyerLow", "lowFlyer", "pitLow", "tallPit", "fork", "steps", "ledge", "ledge", "tower", "flareHigh", "flarePair", "pipes", "pipes", "leap"]],
  [70, ["lowLow", "flyerLow", "lowFlyer", "pitLow", "tallPit", "fork", "steps", "ledge", "ledge", "tower", "flareHigh", "flarePair", "pipes", "pipes", "leap", "leapLow"]],
  [90, ["lowFlyer", "pitLow", "tallPit", "fork", "steps", "ledge", "ledge", "tower", "tower", "flareLow", "flarePair", "flarePair", "pipes", "pipes", "leap", "leapLow", "leapLow"]],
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

type WalkwayThing = "hurdle" | "gap" | "hot" | "column" | "crates" | "leap";

/**
 * A raised walkway from `from` to `to` at `low`, with `count` things on it,
 * kept clear of `clearStart` at its start and `clearEnd` at its end. Returns
 * spots for embers, and a star and a boost.
 */
function layWalkway(run: Run, from: number, to: number, low: number, count: number, t: number, seconds: number, clearStart: number, clearEnd: number) {
  const kinds: WalkwayThing[] = ["hurdle", "gap", "hurdle", "gap", "hot"];
  if (seconds >= 35) kinds.push("hot", "column", "crates");
  if (seconds >= 60) kinds.push("crates", "gap", "column", "leap");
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
    let kind = kinds[Math.floor(random(run) * kinds.length)];
    // A leap needs the room before the next thing.
    if (kind === "leap" && !(i < n - 1 && spacing >= t * 75)) kind = "gap";
    if (kind === "hurdle" || kind === "crates") {
      addHazard(run, kind === "hurdle" ? "low" : "tall", at, 10, low);
      embers.push({ x: at + 1, y: low + (kind === "hurdle" ? 54 : 62) });
      boost ??= kind === "hurdle" ? { x: at + 1, y: low + 30 } : null;
    } else if (kind === "column") {
      addHazard(run, "flyer", at, 14, low);
      embers.push({ x: at + 14 + t * 20, y: low + 46 });
    } else {
      // A leap is a gap too wide to jump: lunge across.
      const w = kind === "leap" ? t * (48 + random(run) * 3) : kind === "gap" ? t * (16 + random(run) * 6) : t * (16 + random(run) * 4);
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
  // These need a big jump from the ground before them, and you can't come up
  // through a platform: leave room to land from whatever came before.
  const lead = pattern === "fork" || pattern === "ledge" || pattern === "tower" ? t * 12 : 0;
  const x = run.nextX + lead;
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
      // The high one ends first, so you can jump off the low one without
      // bumping your head on it.
      run.platforms.push({ x: x + t * 10, w: t * 34, low: 10, travel: 0, phase: 0, hot: !highHot });
      run.platforms.push({ x: x + t * 12, w: t * 22, low: 50, travel: 0, phase: 0, hot: highHot });
      ember = highHot ? { x: x + t * 40, y: 36 } : { x: x + t * 26, y: 80 };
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
    case "pipes": {
      // Pillars up and flues down, each with a gap at its own height: jump
      // through, land, go again. More of them, and tighter, the longer you last.
      const seconds = arrival / TICK_HZ;
      const n = 2 + Math.floor(random(run) * 2) + (seconds >= 90 ? 1 : 0);
      const gap = seconds >= 90 ? 42 : seconds >= 60 ? 45 : 48;
      let at = x;
      for (let i = 0; i < n; i++) {
        const bottom = Math.floor(6 + random(run) * 22);
        run.hazards.push({ kind: "pipe", x: at, w: PIPE_W, y: 0, h: bottom });
        run.hazards.push({ kind: "flue", x: at, w: PIPE_W, y: bottom + gap, h: 400 });
        if (i === 1) ember = { x: at + 3, y: bottom + gap / 2 - 4 };
        if (i === 0) star = { x: at + 3, y: bottom + gap - 12 };
        end = at + PIPE_W;
        at = end + t * (46 + random(run) * 10);
      }
      break;
    }
    case "leap": {
      // Too wide to jump: jump, then lunge to make it.
      const w = t * (48 + random(run) * 4);
      run.pits.push({ x, w });
      ember = { x: x + w * 0.6, y: 40 };
      star = { x: x + w / 2, y: 64 };
      boost = { x: x + w * 0.3, y: 34 };
      end = x + w;
      break;
    }
    case "leapLow": {
      // Too wide to jump, with a column hanging over the middle: keep it
      // low, and lunge under it.
      const w = t * (46 + random(run) * 2);
      run.pits.push({ x, w });
      run.hazards.push({ kind: "flyer", x: x + w * 0.55, w: 14, y: 44, h: 400 });
      ember = { x: x + w * 0.3, y: 24 };
      star = { x: x + w * 0.55 + 3, y: 30 };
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
      // Clear ground at the end of the lower one, to jump up before the upper
      // one is over your head.
      const turn = from + t * (150 + random(run) * 30);
      const upper = turn - t * 40;
      const to = turn + t * (40 + count * 36 + random(run) * 30);
      run.pits.push({ x, w: to - x + t * 8 });
      const lower = layWalkway(run, from, turn, LEVEL, 1, t, seconds, t * 52, t * 80);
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
  else if (boost && arrival >= MIRROR_FROM_TICK && random(run) < MIRROR_CHANCE) run.mirrors.push(boost);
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

/**
 * Bolts and mirrors are drawn twice the size of an ember, and reach this far
 * past an ember's 8 pixels on every side.
 */
export const POWER_UP_PAD = 3;
/** Touching a pickup at `e`, grown by `pad` on every side. */
const touches = (run: Run, e: Ember, pad: number) =>
  run.x + RUNNER_W > e.x - pad && run.x < e.x + 8 + pad && run.y < e.y + 8 + pad && run.y + heightOf(run) > e.y - pad;

/**
 * Takes everything out of the course from just ahead of the runner to `to`,
 * so there's nothing to dodge for a moment. Whatever you're already over or
 * standing on stays, and a pit you're over ends right ahead, so there's
 * ground to come down on. Replaces, never changes, so copies don't share.
 */
function clearAhead(run: Run, to: number) {
  const from = run.x + RUNNER_W;
  const ahead = (x: number) => x >= from && x < to;
  run.hazards = run.hazards.filter((h) => !ahead(h.x));
  run.platforms = run.platforms.filter((p) => !ahead(p.x));
  run.pits = run.pits
    .filter((p) => !ahead(p.x))
    .map((p) => (p.x < from && p.x + p.w > from ? { x: p.x, w: from + 2 - p.x } : p));
  // Flares that would reach you in that time, too.
  run.flares = run.flares.filter((f) => !(f.x >= from && f.x < to + FLARE_WAKE));
  run.nextX = Math.max(run.nextX, to);
}

/** Moves the run on one tick, in place. `held` is the jump button on this tick, `crouch` the duck button. */
export function step(run: Run, held: boolean, crouch = false): void {
  if (run.dead) return;
  run.tick += 1;
  const moved = speedOf(run, run.tick) * (run.lunge > 0 ? 1 + LUNGE_PUSH : 1);
  run.x += moved;
  run.points += moved * pointsPerPx(run.tick) * (run.mirror > 0 ? 2 : 1);
  if (run.mirror > 0) {
    run.mirrorX += moved;
    run.mirror -= 1;
  }
  if (run.lunge > 0) run.lunge -= 1;

  run.buffer = held && !run.held ? BUFFER_TICKS : Math.max(0, run.buffer - 1);
  run.held = held;
  const ducked = crouch && !run.crouch;
  run.crouch = crouch;
  run.coyote = run.grounded ? COYOTE_TICKS : Math.max(0, run.coyote - 1);

  if (run.buffer > 0 && run.coyote > 0) {
    run.vy = JUMP;
    run.grounded = false;
    run.coyote = 0;
    run.buffer = 0;
    run.hold = HOLD_TICKS;
  }
  // Duck in the air: lunge, once a jump.
  if (ducked && !run.grounded && !run.lunged) {
    run.lunge = LUNGE_TICKS;
    run.lunged = true;
    run.hold = 0;
    run.vy = Math.max(run.vy, 0.5);
  }

  if (run.grounded) {
    run.lunge = 0;
    run.lunged = false;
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
    run.vy = run.lunge > 0 ? Math.max(run.vy - GRAVITY / 4, LUNGE_FALL) : Math.max(run.vy - (floating ? GRAVITY_HELD : GRAVITY), -MAX_FALL);
    const from = run.y;
    run.y += run.vy;
    // Going up into a platform: bump your head and come back down.
    if (run.vy > 0) {
      const h = heightOf(run);
      for (const p of run.platforms) {
        const under = platformTop(p, run.tick) - PLATFORM_DEPTH;
        if (from + h <= under + 2 && run.y + h > under && overlapsX(run, p.x, p.w)) {
          run.y = under - h;
          run.vy = 0;
          run.hold = 0;
          run.bumps += 1;
        }
      }
    }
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
    if (overlapsX(run, f.x + 1, FLARE_W - 2) && run.y + 1 < f.y + FLARE_H && run.y + heightOf(run) - 2 > f.y) run.dead ??= "flare";
  }

  // A little smaller than it's drawn, so a graze is let off.
  for (const h of run.hazards) {
    if (overlapsX(run, h.x + 1, h.w - 2) && run.y + 1 < h.y + h.h && run.y + heightOf(run) - 2 > h.y) run.dead = "hit";
  }

  // Embers have to be touched, no closer than they're drawn.
  run.pickups = run.pickups.filter((e) => {
    const got = touches(run, e, 0);
    if (got) {
      run.embers += 1;
      run.flame = Math.min(FLAME_MAX, run.flame + EMBER_FLAME);
    }
    return !got;
  });

  run.bonuses = run.bonuses.filter((e) => {
    const got = touches(run, e, 0);
    if (got) run.stars += 1;
    return !got;
  });
  run.boosters = run.boosters.filter((e) => {
    const got = touches(run, e, POWER_UP_PAD);
    if (got) run.boosts += 1;
    return !got;
  });
  run.mirrors = run.mirrors.filter((e) => {
    const got = touches(run, e, POWER_UP_PAD);
    if (got) {
      run.mirror = run.mirror > 0 ? 0 : MIRROR_TICKS;
      run.flips += 1;
      clearAhead(run, run.x + speedOf(run, run.tick) * MIRROR_CLEAR_TICKS);
    }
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
    run.mirrors = run.mirrors.filter((e) => e.x > gone);
    run.flares = run.flares.filter((f) => f.x + FLARE_W > gone);
  }
}

// ---- Playing a run back ----

/** More button changes than a run could need: anything longer is refused. */
export const MAX_INPUTS = 40_000;

/**
 * One button change: the tick it lands on, times two, plus 0 for jump or 1
 * for duck. In order, each button starting with a press.
 */
export const inputCode = (tick: number, duck: boolean) => tick * 2 + (duck ? 1 : 0);

export function validInputs(inputs: unknown): inputs is number[] {
  if (!Array.isArray(inputs) || inputs.length > MAX_INPUTS) return false;
  let last = 1;
  for (const t of inputs) {
    if (!Number.isInteger(t) || t <= last || t > MAX_TICKS * 2 + 1) return false;
    last = t;
  }
  return true;
}

/** Plays a whole run from its seed and button changes, to its death. */
export function replay(seed: number, inputs: number[]): Run {
  const run = newRun(seed);
  let held = false;
  let crouch = false;
  let i = 0;
  while (!run.dead) {
    const jumpCode = inputCode(run.tick + 1, false);
    if (inputs[i] === jumpCode) {
      held = !held;
      i += 1;
    }
    if (inputs[i] === jumpCode + 1) {
      crouch = !crouch;
      i += 1;
    }
    step(run, held, crouch);
  }
  return run;
}
