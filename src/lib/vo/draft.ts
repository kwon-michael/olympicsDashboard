// ============================================
// The draft engine
// ============================================
// Pure functions: given a draft's steps and the facts around it, say what may
// happen next and what the steps look like after it does. The server actions
// call these to decide (and then write); the pages call the same functions to
// show whose turn it is, so the two can't disagree.
//
// A draft is a template's step list, snapshotted when the draft is created,
// with "high" and "low" resolved to the two teams as seeded at that moment.
// Steps are acted on strictly in order. A step is:
//
//   ban / pick  one team chooses a game that hasn't been banned or picked
//   agree       both teams choose in secret; same game wins, else the third
//   random      the spinner chooses, from the games still available
//
// A step can carry a condition: `series_tied` (Block 2's game 3) only happens
// if the games before it are split evenly. Until those games are decided the
// step waits; if they aren't split, it's skipped.

import type {
  DraftStep,
  TemplateStep,
  VoDraft,
  VoDraftTemplate,
  VoGame,
} from "@/lib/vo/types";

// ---- Building ----

/** The steps for a new draft: the template, with high/low turned into teams. */
export function buildSteps(
  template: TemplateStep[],
  highTeamId: string,
  lowTeamId: string
): DraftStep[] {
  return template.map((t, index) => ({
    ...t,
    index,
    acting_team_id: t.actor === "high" ? highTeamId : t.actor === "low" ? lowTeamId : null,
    game_id: null,
    status: "pending",
    acted_by: null,
    acted_at: null,
    overridden_by: null,
    spin_id: null,
  }));
}

/**
 * Who is the higher seed: the team ranked higher on the leaderboard; if they
 * are level, the lower seed number from setup; if that doesn't separate them
 * either, the team listed first.
 */
export function pickHigherSeed<T extends { id: string; seed: number | null; sort_order: number }>(
  a: T,
  b: T,
  rankOf: (teamId: string) => number
): { high: T; low: T } {
  const byRank = rankOf(a.id) - rankOf(b.id);
  const bySeed = (a.seed ?? 99) - (b.seed ?? 99);
  const byOrder = a.sort_order - b.sort_order;
  const aFirst = (byRank || bySeed || byOrder) <= 0;
  return aFirst ? { high: a, low: b } : { high: b, low: a };
}

// ---- Reading ----

/** Every game a done step has banned or picked. */
export function usedGameIds(steps: DraftStep[]): Set<string> {
  return new Set(steps.filter((s) => s.status === "done" && s.game_id).map((s) => s.game_id!));
}

/**
 * The games still on the board: the pool (active games of the template's
 * category) less everything banned or picked. Games switched off after a
 * draft used them still show in that draft's steps; they just can't be chosen.
 */
export function availableGames(steps: DraftStep[], pool: VoGame[]): VoGame[] {
  const used = usedGameIds(steps);
  return pool.filter((g) => g.active && !used.has(g.id));
}

/** The step the draft is on, or null when every step is done or skipped. */
export function currentStep(draft: Pick<VoDraft, "steps" | "current_step_index">): DraftStep | null {
  const step = draft.steps[draft.current_step_index];
  return step && step.status === "pending" ? step : null;
}

export function isComplete(steps: DraftStep[]): boolean {
  return steps.every((s) => s.status !== "pending");
}

/** The index of the first pending step at or after `from`, or the length. */
export function nextPendingIndex(steps: DraftStep[], from: number): number {
  for (let i = from; i < steps.length; i++) if (steps[i].status === "pending") return i;
  return steps.length;
}

/** The games in the order they're played: by their game number. */
export function playOrder(steps: DraftStep[]): { game: number; gameId: string; stepIndex: number }[] {
  return steps
    .filter((s) => s.status === "done" && s.game && s.game_id && s.type !== "ban")
    .map((s) => ({ game: s.game!, gameId: s.game_id!, stepIndex: s.index }))
    .sort((a, b) => a.game - b.game);
}

// ---- Conditions ----

/**
 * Whether a conditional step happens, given the winners of the games played
 * so far (game 1 first; null = not decided yet). `unknown` = not yet.
 */
export function conditionMet(step: TemplateStep, winners: (string | null)[]): "yes" | "no" | "unknown" {
  if (!step.when) return "yes";
  // series_tied: every game before this one is decided, and the wins are level.
  const before = (step.game ?? 1) - 1;
  const decided = winners.slice(0, before);
  if (decided.length < before || decided.some((w) => !w)) return "unknown";
  const tally = new Map<string, number>();
  for (const w of decided) tally.set(w!, (tally.get(w!) ?? 0) + 1);
  const counts = [...tally.values()];
  const tied = counts.length === 2 ? counts[0] === counts[1] : before === 0;
  return tied ? "yes" : "no";
}

// ---- Block 1 ----

/**
 * Block 1's agree step: the same game if both chose it, otherwise the one game
 * in the pool that neither chose. Null if that isn't exactly one game (the
 * pool has been changed from three), which the admin then settles by hand.
 */
export function resolveAgree(choiceA: string, choiceB: string, poolIds: string[]): string | null {
  if (choiceA === choiceB) return choiceA;
  const rest = poolIds.filter((id) => id !== choiceA && id !== choiceB);
  return rest.length === 1 ? rest[0] : null;
}

// ---- Moves ----

export interface Mover {
  isAdmin: boolean;
  /** The team this captain acts for; null for an admin with no team. */
  teamId: string | null;
}

export interface MoveContext {
  draft: Pick<VoDraft, "status" | "steps" | "current_step_index" | "high_seed_team_id" | "low_seed_team_id">;
  pool: VoGame[];
  /** Game winners so far, for conditional steps. */
  winners: (string | null)[];
  captainCanSpin: boolean;
}

/** A reason this move can't happen, or null if it can. */
export function checkChoose(ctx: MoveContext, mover: Mover, gameId: string): string | null {
  const blocked = checkOpen(ctx.draft, mover);
  if (blocked) return blocked;
  const step = currentStep(ctx.draft);
  if (!step) return "The draft is finished.";
  if (step.type !== "ban" && step.type !== "pick") {
    return step.type === "agree" ? "Both captains choose in secret for this step." : "This step is decided by the unboxing.";
  }
  if (!mover.isAdmin && step.acting_team_id !== mover.teamId) return "It's not your turn.";
  return checkGame(ctx, gameId);
}

export function checkAgree(ctx: MoveContext, mover: Mover, teamId: string, gameId: string): string | null {
  const blocked = checkOpen(ctx.draft, mover);
  if (blocked) return blocked;
  const step = currentStep(ctx.draft);
  if (!step || step.type !== "agree") return "There's no secret choice to make right now.";
  const teams = [ctx.draft.high_seed_team_id, ctx.draft.low_seed_team_id];
  if (!teams.includes(teamId)) return "That team isn't in this draft.";
  if (!mover.isAdmin && mover.teamId !== teamId) return "You can only choose for your own team.";
  return checkGame(ctx, gameId);
}

export function checkSpin(ctx: MoveContext, mover: Mover): string | null {
  const blocked = checkOpen(ctx.draft, mover);
  if (blocked) return blocked;
  const step = currentStep(ctx.draft);
  if (!step || step.type !== "random") return "There's nothing to open right now.";
  if (!mover.isAdmin) {
    if (!ctx.captainCanSpin) return "Only an admin can open this one.";
    const teams = [ctx.draft.high_seed_team_id, ctx.draft.low_seed_team_id];
    if (!mover.teamId || !teams.includes(mover.teamId)) return "Only the two captains in this match can open it.";
  }
  const cond = conditionMet(step, ctx.winners);
  if (cond === "unknown") return "Record the results of the earlier games first.";
  if (cond === "no") return "This game isn't needed: the series is already decided.";
  if (availableGames(ctx.draft.steps, ctx.pool).length === 0) return "There are no games left to open.";
  return null;
}

/** Captains act only while the draft is live; admins also while it's paused. */
function checkOpen(draft: Pick<VoDraft, "status">, mover: Mover): string | null {
  if (draft.status === "locked") return "This draft is locked.";
  if (draft.status === "pending") return mover.isAdmin ? "Start the draft first." : "The draft hasn't started yet.";
  if (draft.status === "paused" && !mover.isAdmin) return "The draft is paused.";
  return null;
}

function checkGame(ctx: MoveContext, gameId: string): string | null {
  const game = ctx.pool.find((g) => g.id === gameId);
  if (!game) return "That game isn't in this draft's pool.";
  if (!game.active) return `${game.name} has been taken out of the pool.`;
  if (usedGameIds(ctx.draft.steps).has(gameId)) return `${game.name} has already been banned or picked.`;
  return null;
}

// ---- Applying ----

export interface Applied {
  steps: DraftStep[];
  current_step_index: number;
}

/**
 * Fill the current step with a game and move on. Conditional steps after it
 * whose condition has already failed are skipped on the way past.
 */
export function applyChoice(
  draft: Pick<VoDraft, "steps" | "current_step_index">,
  gameId: string,
  meta: { actedBy: string; at: string; overriddenBy?: string | null; spinId?: string | null; choices?: Record<string, string> },
  winners: (string | null)[] = []
): Applied {
  const steps = draft.steps.map((s) => ({ ...s }));
  const step = steps[draft.current_step_index];
  Object.assign(step, {
    game_id: gameId,
    status: "done",
    acted_by: meta.actedBy,
    acted_at: meta.at,
    overridden_by: meta.overriddenBy ?? null,
    spin_id: meta.spinId ?? null,
    ...(meta.choices ? { choices: meta.choices } : {}),
  });
  return settleConditions({ steps, current_step_index: draft.current_step_index + 1 }, winners);
}

/**
 * Re-check conditional steps against the results so far: a pending step whose
 * condition has failed is skipped, and a skipped one whose condition holds
 * again (a result was corrected) goes back to pending. Then point the draft at
 * the first pending step.
 */
export function settleConditions(applied: Applied, winners: (string | null)[]): Applied {
  const steps = applied.steps.map((s) => {
    if (!s.when || s.status === "done") return s;
    const cond = conditionMet(s, winners);
    if (cond === "no" && s.status === "pending") return { ...s, status: "skipped" as const };
    if (cond !== "no" && s.status === "skipped") return { ...s, status: "pending" as const };
    return s;
  });
  const firstPending = nextPendingIndex(steps, 0);
  return { steps, current_step_index: Math.min(firstPending, steps.length) };
}

/** Change the game on a step that's already done (an admin override). */
export function overrideStep(
  steps: DraftStep[],
  stepIndex: number,
  gameId: string,
  meta: { by: string; at: string }
): DraftStep[] {
  return steps.map((s) =>
    s.index === stepIndex
      ? { ...s, game_id: gameId, overridden_by: meta.by, acted_at: meta.at, spin_id: s.spin_id }
      : s
  );
}

export interface Undone extends Applied {
  /** The step that went back to pending. */
  stepIndex: number;
  /** The spin whose result was cleared, if the step was a spin. */
  clearedSpinId: string | null;
}

/**
 * Undo the last step that was done: it goes back to pending (game, actor and
 * spin cleared), and the draft points at it again. Null if nothing is done.
 */
export function undoLast(draft: Pick<VoDraft, "steps" | "current_step_index">): Undone | null {
  const done = draft.steps.filter((s) => s.status === "done");
  if (done.length === 0) return null;
  const last = done[done.length - 1];
  const steps = draft.steps.map((s) => {
    if (s.index === last.index) {
      const rest = { ...s };
      delete rest.choices;
      return { ...rest, game_id: null, status: "pending" as const, acted_by: null, acted_at: null, overridden_by: null, spin_id: null };
    }
    // Anything after it that was skipped on the way past is reconsidered.
    if (s.index > last.index && s.status === "skipped") return { ...s, status: "pending" as const };
    return s;
  });
  return { steps, current_step_index: last.index, stepIndex: last.index, clearedSpinId: last.spin_id };
}

/** Every step back to pending: the draft as it was when it was created. */
export function resetSteps(steps: DraftStep[]): DraftStep[] {
  return steps.map((s) => {
    const rest = { ...s };
    delete rest.choices;
    return { ...rest, game_id: null, status: "pending" as const, acted_by: null, acted_at: null, overridden_by: null, spin_id: null };
  });
}

/** What a step is asking for, in words: "Team 2 bans", "Unbox game 5". */
export function describeStep(step: DraftStep, teamName: (id: string | null) => string): string {
  const game = step.game ? ` game ${step.game}` : "";
  switch (step.type) {
    case "ban":
      return `${teamName(step.acting_team_id)} bans`;
    case "pick":
      return `${teamName(step.acting_team_id)} picks${game}`;
    case "agree":
      return `Both captains choose${game} in secret`;
    case "random":
      return `Unbox${game || " a game"}${step.when === "series_tied" ? " (only at 1-1)" : ""}`;
  }
}

// ---- Block 1: locking in a secret choice ----
//
// A captain's secret choice is a lock-in: once it's in, they have
// SECRET_REVOKE_MS to take it back, and after that it's final. The step is
// settled once both choices are in and both are final, so neither captain can
// change their mind after seeing the result.

export const SECRET_REVOKE_MS = 10_000;

/**
 * Whether a step is made by locking in. Secret (agree) steps always are; bans
 * and picks are when the template says so. Block 2 drafts made before the
 * option existed have it off in the database, so Block 2 is on by default.
 */
export function usesLockIn(
  template: Pick<VoDraftTemplate, "game_category" | "options">,
  step: Pick<DraftStep, "type"> | null
): boolean {
  if (!step) return false;
  if (step.type === "agree") return true;
  if (step.type !== "ban" && step.type !== "pick") return false;
  return template.options?.lockIn ?? (template.game_category === "block2" || template.game_category === "duel");
}

/**
 * How long a lock-in can be taken back for, in this template's drafts. Duel
 * Night has seven quick moves, so it's 5 seconds there; otherwise 10. The
 * template's `lockInSeconds` option overrides either.
 */
export function lockInMs(template: Pick<VoDraftTemplate, "game_category" | "options">): number {
  const s = template.options?.lockInSeconds;
  if (typeof s === "number" && s > 0) return s * 1000;
  return template.game_category === "duel" ? 5_000 : SECRET_REVOKE_MS;
}

/** When a lock-in becomes final (server time, ms). */
export function finalAt(secret: { submitted_at: string }, ms: number = SECRET_REVOKE_MS): number {
  return Date.parse(secret.submitted_at) + ms;
}

/** Whether a lock-in can still be taken back at `now` (server time, ms). */
export function canRevoke(secret: { submitted_at: string }, now: number, ms: number = SECRET_REVOKE_MS): boolean {
  return now < finalAt(secret, ms);
}

/**
 * Both teams' lock-ins for a secret step, if both are in and final at `now`;
 * otherwise null, and the step waits.
 */
export function settledSecrets<S extends { team_id: string; game_id: string; submitted_at: string }>(
  secrets: S[],
  highTeamId: string | null,
  lowTeamId: string | null,
  now: number,
  ms: number = SECRET_REVOKE_MS
): { high: S; low: S } | null {
  const high = secrets.find((s) => s.team_id === highTeamId);
  const low = secrets.find((s) => s.team_id === lowTeamId);
  if (!high || !low) return null;
  if (canRevoke(high, now, ms) || canRevoke(low, now, ms)) return null;
  return { high, low };
}
