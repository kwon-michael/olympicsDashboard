// ============================================
// The unboxing: one result, the same reel on every screen
// ============================================
// A case-opening reel: a long strip of cards slides under a marker, slows, and
// stops on the result. The server decides that result before anything moves:
// it picks `result_index` with a crypto-secure random number and writes the
// spin row with a `started_at` a moment in the future. Every screen then
// builds the same strip and works out where it is from that row and the
// clock, with these functions, so they all show the same reel at the same
// moment and stop on the same card. Nothing is random on the client: the
// cards on the strip and where inside the winning card it stops come from the
// row's nonce.
//
// Screens correct for their own clock being off (see useServerNow), so a phone
// whose clock is 3 s fast still lands with the stream.

export interface SpinTiming {
  options: { id: string; label: string }[];
  result_index: number;
  nonce: string;
  started_at: string;
  duration_ms: number;
}

/** A small, stable hash of a string to [0, 1). Same string, same number. */
export function unitHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** A seeded random sequence in [0, 1) (mulberry32). Same seed, same sequence. */
function seeded(seed: string): () => number {
  let a = Math.floor(unitHash(seed) * 4294967296) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How many cards the strip has, and which one is the winner. */
export const REEL_LENGTH = 60;
export const REEL_WIN_AT = 52;
/** Where the marker sits on the strip before the reel moves (in cards). */
export const REEL_START = 3.5;

/**
 * The strip: an option index per card. Filler cards are drawn from the nonce;
 * the card at REEL_WIN_AT is always the server's result.
 */
export function reelItems(spin: Pick<SpinTiming, "options" | "result_index" | "nonce">): number[] {
  const n = Math.max(spin.options.length, 1);
  const next = seeded(`${spin.nonce}:reel`);
  const items = Array.from({ length: REEL_LENGTH }, () => Math.floor(next() * n));
  items[REEL_WIN_AT] = spin.result_index;
  return items;
}

/**
 * Where the marker stops on the strip, in cards: somewhere inside the winning
 * card, away from its edges, so it never looks like a coin toss between two.
 */
export function reelStop(spin: Pick<SpinTiming, "nonce">): number {
  return REEL_WIN_AT + 0.15 + unitHash(`${spin.nonce}:within`) * 0.7;
}

/** Fast start, long slow finish, like a real reel. */
export function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

export interface SpinFrame {
  /** The marker's position on the strip, in cards. */
  position: number;
  phase: "waiting" | "spinning" | "done";
  /** 0 to 1 through the spin. */
  progress: number;
}

/** Where the reel is at `now` (server time, ms). */
export function spinFrame(spin: SpinTiming, now: number): SpinFrame {
  const start = Date.parse(spin.started_at);
  const progress = Math.min(Math.max((now - start) / Math.max(spin.duration_ms, 1), 0), 1);
  const phase = now < start ? "waiting" : progress >= 1 ? "done" : "spinning";
  const position = REEL_START + (reelStop(spin) - REEL_START) * easeOut(progress);
  return { position, phase, progress };
}

/** The card under the marker at a position on the strip. */
export function cardAt(position: number): number {
  return Math.floor(position);
}

/** True while a spin's result shouldn't be shown yet: it hasn't landed. */
export function isRevealPending(spin: Pick<SpinTiming, "started_at" | "duration_ms">, now: number): boolean {
  return now < Date.parse(spin.started_at) + spin.duration_ms;
}

/** How long after the click the reel starts, so every screen sees it begin. */
export const SPIN_LEAD_MS = 1500;
export const SPIN_DURATION_MS = 7000;

/** The most options the free unboxing takes. */
export const MAX_SPIN_OPTIONS = 24;
