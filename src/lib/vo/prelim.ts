// ============================================
// The prelim: Torch Run's scores, and when they count
// ============================================
// The scores put players in the running for captain. Nothing here picks
// anyone: an admin does that by hand once scores close.

import type { VoKahoot, VoSettings } from "@/lib/vo/types";

/** How many captains there are to pick: where the line is drawn. */
export const CAPTAIN_SPOTS = 6;

export type PrelimState = "soon" | "open" | "closed";

type Window = Partial<Pick<VoSettings, "prelim_opens_at" | "prelim_closes_at">>;

/** Scores count between the two times. A time that isn't set doesn't limit. */
export function prelimState(settings: Window | null | undefined, now: number): PrelimState {
  const opens = settings?.prelim_opens_at;
  const closes = settings?.prelim_closes_at;
  if (closes && now >= Date.parse(closes)) return "closed";
  if (opens && now < Date.parse(opens)) return "soon";
  return "open";
}

/** How much sooner than it could be played a run may arrive (clocks, network). */
const EARLY_MS = 3_000;
/** How much later before an admin should take a look: it may have been slowed down. */
const LATE_MS = 15_000;

/**
 * Does a run's length fit the time that really passed? `impossible` is
 * refused. `odd` counts, but is marked for the admin: usually it's a bad
 * connection.
 */
export function checkTiming(startedAt: string | null, finishedAt: number, runMs: number): "fine" | "odd" | "impossible" {
  if (!startedAt) return "odd";
  const passed = finishedAt - Date.parse(startedAt);
  if (passed < runMs - EARLY_MS) return "impossible";
  return passed > runMs + LATE_MS ? "odd" : "fine";
}

export interface PrelimBest {
  id: string;
  user_id: string;
  player_name: string;
  score: number;
  ticks: number;
  embers: number;
  flagged: boolean;
  finished_at: string;
  runs: number;
}

export type RankedBest = PrelimBest & { rank: number };

/** Best first. Level scores share a rank, earliest on top. */
export function rankPrelim(rows: PrelimBest[]): RankedBest[] {
  const sorted = [...rows].sort((a, b) => b.score - a.score || Date.parse(a.finished_at) - Date.parse(b.finished_at));
  const out: RankedBest[] = [];
  sorted.forEach((r, i) => out.push({ ...r, rank: i > 0 && sorted[i - 1].score === r.score ? out[i - 1].rank : i + 1 }));
  return out;
}

// ---- Captains: Torch Run and the Kahoot together ----

export type CaptainRow = VoKahoot & {
  /** Their Torch Run best, if their account is linked and they've a score. */
  torch: number | null;
  total: number;
  /** Null for anyone who opted out. */
  rank: number | null;
};

/**
 * Everyone on the Kahoot list, by Kahoot plus Torch Run, highest first. Level
 * totals share a rank. Anyone who opted out goes to the bottom, unranked.
 */
export function rankCaptains(entries: VoKahoot[], best: { user_id: string; score: number }[]): CaptainRow[] {
  const torchOf = new Map(best.map((b) => [b.user_id, b.score]));
  const rows = entries.map((e) => {
    const torch = e.user_id ? (torchOf.get(e.user_id) ?? null) : null;
    return { ...e, torch, total: (e.score ?? 0) + (torch ?? 0), rank: null as number | null };
  });
  const inRunning = rows.filter((r) => !r.opted_out).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  inRunning.forEach((r, i) => {
    r.rank = i > 0 && inRunning[i - 1].total === r.total ? inRunning[i - 1].rank : i + 1;
  });
  const out = rows.filter((r) => r.opted_out).sort((a, b) => a.name.localeCompare(b.name));
  return [...inRunning, ...out];
}
