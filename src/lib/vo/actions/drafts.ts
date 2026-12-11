"use server";

// ============================================
// Server actions — running a draft
// ============================================
// Captains act for their own team, on their own turn, while the draft is live
// and captains aren't frozen. Admins can act for anyone at any time the draft
// isn't locked, and also fix things: undo, override, re-spin, reset.
//
// Every write names the draft version the screen was showing. If the draft
// has moved on since (the other captain was quicker, a double-click, a stale
// tab), the write is refused as a conflict and the screen resyncs, so a move
// can never be made against a board the mover wasn't looking at.


import { randomBytes, randomInt } from "node:crypto";
import {
  ActionError,
  assertCaptainsNotFrozen,
  check,
  getActor,
  reader,
  requireAdmin,
  runAction,
  writer,
  type Actor,
} from "@/lib/vo/server";
import type { ActionResult } from "@/lib/vo/server";
import {
  applyChoice,
  availableGames,
  canRevoke,
  checkAgree,
  checkChoose,
  checkSpin,
  currentStep,
  finalAt,
  isComplete,
  overrideStep,
  resetSteps,
  resolveAgree,
  settleConditions,
  settledSecrets,
  undoLast,
  usedGameIds,
  usesLockIn,
  lockInMs,
  type Applied,
  type MoveContext,
  type Mover,
} from "@/lib/vo/draft";
import { matchLabel, readResult } from "@/lib/vo/results";
import { SPIN_DURATION_MS, SPIN_LEAD_MS } from "@/lib/vo/spin";
import type { DraftStatus, VoDraft, VoDraftSecret, VoDraftTemplate, VoGame, VoMatch } from "@/lib/vo/types";

interface Loaded {
  draft: VoDraft;
  match: VoMatch;
  template: VoDraftTemplate;
  pool: VoGame[];
  winners: (string | null)[];
}

async function load(draftId: string): Promise<Loaded> {
  const db = reader();
  const draft = check(await db.from("vo_drafts").select("*").eq("id", draftId).maybeSingle()) as VoDraft | null;
  if (!draft) throw new ActionError("That draft no longer exists.", "conflict");
  const [match, template] = await Promise.all([
    db.from("vo_matches").select("*").eq("id", draft.match_id).single().then(check) as Promise<VoMatch>,
    db.from("vo_draft_templates").select("*").eq("id", draft.template_id).single().then(check) as Promise<VoDraftTemplate>,
  ]);
  const pool = check(
    await db.from("vo_games").select("*").eq("category", template.game_category).order("sort_order")
  ) as VoGame[];
  return { draft, match, template, pool, winners: readResult(match.result).games ?? [] };
}

function context(l: Loaded): MoveContext {
  return { draft: l.draft, pool: l.pool, winners: l.winners, captainCanSpin: !!l.template.options?.captainCanSpin };
}

/** The signed-in user as a mover in this draft. Captains must be in the match. */
async function mover(l: Loaded): Promise<{ actor: Actor; mover: Mover }> {
  const actor = await getActor();
  if (!actor) throw new ActionError("Sign in first.", "forbidden");
  if (actor.isAdmin) return { actor, mover: { isAdmin: true, teamId: actor.captainTeamId } };
  const inMatch = [l.draft.high_seed_team_id, l.draft.low_seed_team_id].includes(actor.captainTeamId);
  if (!actor.captainTeamId || !inMatch) throw new ActionError("Only the two captains in this match can act here.", "forbidden");
  await assertCaptainsNotFrozen(reader());
  return { actor, mover: { isAdmin: false, teamId: actor.captainTeamId } };
}

function expect(l: Loaded, version: number) {
  if (l.draft.version !== version) {
    throw new ActionError("The draft moved on before that went through. The board has been refreshed.", "conflict");
  }
}

/**
 * Write the draft's new state if it's still at `version`, and keep the
 * match's status in step: `ready` once every step is done, back to
 * `drafting` if an undo reopens one.
 */
async function save(
  db: ReturnType<typeof writer>,
  l: Loaded,
  patch: Partial<Pick<VoDraft, "status" | "steps" | "current_step_index" | "high_seed_team_id" | "low_seed_team_id">>
) {
  const res = check(
    await db
      .from("vo_drafts")
      .update({ ...patch, version: l.draft.version + 1, updated_at: new Date().toISOString() })
      .eq("id", l.draft.id)
      .eq("version", l.draft.version)
      .select("id")
  );
  if (!res?.length) {
    throw new ActionError("The draft moved on before that went through. The board has been refreshed.", "conflict");
  }
  if (patch.steps) {
    const done = isComplete(patch.steps);
    if (done && l.match.status === "drafting") {
      check(await db.from("vo_matches").update({ status: "ready" }).eq("id", l.match.id).eq("status", "drafting"));
    } else if (!done && l.match.status === "ready") {
      check(await db.from("vo_matches").update({ status: "drafting" }).eq("id", l.match.id).eq("status", "ready"));
    }
  }
}

const now = () => new Date().toISOString();

// ---- Status ----

const STATUS_MOVES: Record<string, { from: DraftStatus[]; to: DraftStatus; label: string }> = {
  start: { from: ["pending"], to: "in_progress", label: "Start draft" },
  pause: { from: ["in_progress"], to: "paused", label: "Pause draft" },
  resume: { from: ["paused"], to: "in_progress", label: "Resume draft" },
  lock: { from: ["pending", "in_progress", "paused"], to: "locked", label: "Lock draft" },
  unlock: { from: ["locked"], to: "in_progress", label: "Unlock draft" },
};

export async function setDraftStatus(
  draftId: string,
  version: number,
  move: keyof typeof STATUS_MOVES
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const rule = STATUS_MOVES[move];
    if (!rule) throw new ActionError("Unknown draft action.");
    const l = await load(draftId);
    expect(l, version);
    if (!rule.from.includes(l.draft.status)) throw new ActionError(`The draft is ${l.draft.status.replace("_", " ")}.`, "conflict");
    await save(writer(actor, `${rule.label}: ${matchLabel(l.match)}`), l, { status: rule.to });
    return null;
  });
}

/** Swap which team is the higher seed. Only before the first move. */
export async function swapSeeds(draftId: string, version: number): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const l = await load(draftId);
    expect(l, version);
    if (l.draft.steps.some((s) => s.status === "done")) {
      throw new ActionError("Seeds are fixed once the first move is made. Reset the draft to change them.");
    }
    const { high_seed_team_id: high, low_seed_team_id: low } = l.draft;
    const steps = l.draft.steps.map((s) => ({
      ...s,
      acting_team_id: s.acting_team_id === high ? low : s.acting_team_id === low ? high : s.acting_team_id,
    }));
    await save(writer(actor, `Swap seeds: ${matchLabel(l.match)}`), l, {
      steps,
      high_seed_team_id: low,
      low_seed_team_id: high,
    });
    return null;
  });
}

// ---- Moves ----

/** A ban or a pick, by the team whose turn it is (or an admin for them). */
export async function chooseGame(draftId: string, version: number, gameId: string): Promise<ActionResult> {
  return runAction(async () => {
    const l = await load(draftId);
    const { actor, mover: m } = await mover(l);
    expect(l, version);
    const reason = checkChoose(context(l), m, gameId);
    if (reason) throw new ActionError(reason, reason === "It's not your turn." ? "forbidden" : "invalid");

    const step = currentStep(l.draft)!;
    if (!m.isAdmin && usesLockIn(l.template, step)) throw new ActionError("Lock in your pick from the draft board.");
    const game = l.pool.find((g) => g.id === gameId)!;
    const forSomeoneElse = m.isAdmin && step.acting_team_id !== actor.captainTeamId;
    const applied = applyChoice(
      l.draft,
      gameId,
      { actedBy: actor.userId, at: now(), overriddenBy: forSomeoneElse ? actor.userId : null },
      l.winners
    );
    await save(writer(actor, `Draft ${step.type}: ${game.name} (${matchLabel(l.match)})`), l, applied);
    return null;
  });
}

/** Why `teamId` can't lock in `gameId` on the current step, or null if it can. */
function checkLockIn(l: Loaded, m: Mover, teamId: string, gameId: string): string | null {
  const step = currentStep(l.draft);
  if (step?.type === "agree") return checkAgree(context(l), m, teamId, gameId);
  if (!step || !usesLockIn(l.template, step)) return "There's nothing to lock in right now.";
  if (step.acting_team_id !== teamId) return "It's not that team's turn.";
  return checkChoose(context(l), m, gameId);
}

/**
 * Lock in a choice: Block 1's secret choice, or a ban or pick on a lock-in
 * draft (Block 2, Duel Night). It's hidden until it settles (vo_draft_secrets: only that
 * team's captain and admins can read it), and it can be taken back for
 * lockInMs (5s on duels, 10s otherwise). The step settles once it's final (for a secret step, once
 * both teams' are): see settleSecretStep.
 */
export async function lockInChoice(
  draftId: string,
  teamId: string,
  gameId: string
): Promise<ActionResult<{ finalAt: number }>> {
  return runAction(async () => {
    const l = await load(draftId);
    const { actor, mover: m } = await mover(l);
    const reason = checkLockIn(l, m, teamId, gameId);
    if (reason) throw new ActionError(reason);
    const step = currentStep(l.draft)!;

    const existing = check(
      await reader()
        .from("vo_draft_secrets")
        .select("id")
        .eq("draft_id", draftId)
        .eq("step_index", step.index)
        .eq("team_id", teamId)
        .maybeSingle()
    );
    if (existing) throw new ActionError("That team's choice is already locked in.", "conflict");
    if (step.type !== "agree") {
      // Nobody else may lock in on this step while this one counts down.
      const other = check(
        await reader().from("vo_draft_secrets").select("id").eq("draft_id", draftId).eq("step_index", step.index).limit(1)
      );
      if (other?.length) throw new ActionError("A pick is already locked in for this step.", "conflict");
    }

    const submitted_at = now();
    // The unique (draft, step, team) key refuses a second lock-in that races
    // this one, so a double tap can't lock in twice.
    const res = await writer(actor, `Lock in ${step.type === "agree" ? "secret choice" : step.type} (${matchLabel(l.match)})`)
      .from("vo_draft_secrets")
      .insert({ draft_id: draftId, step_index: step.index, team_id: teamId, game_id: gameId, submitted_by: actor.userId, submitted_at });
    if (res.error?.code === "23505") throw new ActionError("That team's choice is already locked in.", "conflict");
    check(res);
    return { finalAt: finalAt({ submitted_at }, lockInMs(l.template)) };
  });
}

/** Take back a lock-in, within lockInMs of making it. */
export async function revokeChoice(draftId: string, teamId: string): Promise<ActionResult> {
  return runAction(async () => {
    const l = await load(draftId);
    const { actor, mover: m } = await mover(l);
    if (!m.isAdmin && m.teamId !== teamId) throw new ActionError("You can only take back your own team's choice.", "forbidden");
    const step = currentStep(l.draft);
    if (!step || !usesLockIn(l.template, step)) throw new ActionError("The choice has already been settled.", "conflict");

    const secret = check(
      await reader()
        .from("vo_draft_secrets")
        .select("*")
        .eq("draft_id", draftId)
        .eq("step_index", step.index)
        .eq("team_id", teamId)
        .maybeSingle()
    ) as VoDraftSecret | null;
    if (!secret) return null;
    if (!canRevoke(secret, Date.now(), lockInMs(l.template))) throw new ActionError("Too late: that choice is locked in.", "conflict");

    check(
      await writer(actor, `Take back secret choice (${matchLabel(l.match)})`)
        .from("vo_draft_secrets")
        .delete()
        .eq("id", secret.id)
        .eq("submitted_at", secret.submitted_at)
    );
    return null;
  });
}

/**
 * Settle a secret step once both lock-ins are final. Anyone's screen may ask:
 * the server decides from the stored choices and the time, so asking early or
 * twice does nothing.
 */
export async function settleSecretStep(draftId: string): Promise<ActionResult<{ settled: boolean }>> {
  return runAction(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const l = await load(draftId);
      const step = currentStep(l.draft);
      if (!step || !usesLockIn(l.template, step) || l.draft.status !== "in_progress") return { settled: false };

      const secrets = check(
        await reader().from("vo_draft_secrets").select("*").eq("draft_id", draftId).eq("step_index", step.index)
      ) as VoDraftSecret[];

      if (step.type !== "agree") {
        // A ban or pick: the acting team's lock-in, once it's final.
        const pick = secrets.find((x) => x.team_id === step.acting_team_id);
        if (!pick || canRevoke(pick, Date.now(), lockInMs(l.template))) return { settled: false };
        const game = l.pool.find((g) => g.id === pick.game_id);
        if (!game || !game.active || usedGameIds(l.draft.steps).has(game.id)) {
          // The board changed under it (an admin fix): the team picks again.
          await writer(null, "Clear a pick that's no longer valid").from("vo_draft_secrets").delete().eq("id", pick.id);
          return { settled: false };
        }
        const applied = applyChoice(l.draft, game.id, { actedBy: pick.submitted_by ?? "", at: now() }, l.winners);
        try {
          await save(writer(null, `Draft ${step.type}: ${game.name} (${matchLabel(l.match)})`), l, applied);
          return { settled: true };
        } catch (err) {
          if (err instanceof ActionError && err.code === "conflict") continue;
          throw err;
        }
      }
      const both = settledSecrets(secrets, l.draft.high_seed_team_id, l.draft.low_seed_team_id, Date.now(), lockInMs(l.template));
      if (!both) return { settled: false };

      const gameId = resolveAgree(both.high.game_id, both.low.game_id, availableGames(l.draft.steps, l.pool).map((g) => g.id));
      // A pool that isn't exactly three games can't be settled by the rule;
      // the admin sets the game by hand.
      if (!gameId) return { settled: false };
      const applied = applyChoice(
        l.draft,
        gameId,
        {
          actedBy: both.low.submitted_by ?? both.high.submitted_by ?? "",
          at: now(),
          choices: { [both.high.team_id]: both.high.game_id, [both.low.team_id]: both.low.game_id },
        },
        l.winners
      );
      try {
        await save(writer(null, `Secret choices settled (${matchLabel(l.match)})`), l, applied);
        return { settled: true };
      } catch (err) {
        // Someone else's screen settled it first.
        if (err instanceof ActionError && err.code === "conflict") continue;
        throw err;
      }
    }
    return { settled: false };
  });
}

/**
 * Spin for the current step. The server picks the result here, from the games
 * still on the board, and every screen animates to it.
 */
export async function spinStep(draftId: string, version: number): Promise<ActionResult<{ spinId: string }>> {
  return runAction(async () => {
    const l = await load(draftId);
    const { actor, mover: m } = await mover(l);
    expect(l, version);
    const reason = checkSpin(context(l), m);
    if (reason) throw new ActionError(reason);
    return spinAndApply(actor, l, (d) => d);
  });
}

/**
 * Insert the spin, then write the draft with its result. If the draft write is
 * refused (someone moved first), the spin is marked cleared so no screen
 * treats it as live.
 */
async function spinAndApply(
  actor: Actor,
  l: Loaded,
  prepare: (draft: Applied) => Applied,
  replacing?: string | null
): Promise<{ spinId: string }> {
  const base = prepare({ steps: l.draft.steps, current_step_index: l.draft.current_step_index });
  const step = base.steps[base.current_step_index];
  const options = availableGames(base.steps, l.pool);
  if (options.length === 0) throw new ActionError("There are no games left to open.");
  const resultIndex = randomInt(options.length);
  const w = writer(actor, `Unbox game ${step.game ?? "?"} (${matchLabel(l.match)})`);

  const spin = check(
    await w
      .from("vo_spins")
      .insert({
        purpose: "draft_step",
        options: options.map((g) => ({ id: g.id, label: g.name })),
        result_index: resultIndex,
        nonce: randomBytes(8).toString("hex"),
        started_at: new Date(Date.now() + SPIN_LEAD_MS).toISOString(),
        duration_ms: SPIN_DURATION_MS,
        triggered_by: actor.userId,
        draft_id: l.draft.id,
        step_index: step.index,
      })
      .select("id")
      .single()
  ) as { id: string };

  const applied = applyChoice(
    base,
    options[resultIndex].id,
    { actedBy: actor.userId, at: now(), spinId: spin.id },
    l.winners
  );
  try {
    await save(w, l, applied);
  } catch (err) {
    await w.from("vo_spins").update({ status: "cleared" }).eq("id", spin.id);
    throw err;
  }
  if (replacing) {
    check(await w.from("vo_spins").update({ status: "replaced", replaced_by: spin.id }).eq("id", replacing));
  }
  return { spinId: spin.id };
}

// ---- Admin fixes ----

/** Spin the last spun step again: the old spin is kept, marked replaced. */
export async function respinStep(draftId: string, version: number): Promise<ActionResult<{ spinId: string }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const l = await load(draftId);
    expect(l, version);
    if (l.draft.status === "locked") throw new ActionError("This draft is locked.");
    const undone = undoLast(l.draft);
    const last = undone ? l.draft.steps[undone.stepIndex] : null;
    if (!undone || !last || last.type !== "random") {
      throw new ActionError("Re-open works on the last move, when that move was an unboxing.");
    }
    return spinAndApply(actor, l, () => undone, last.spin_id);
  });
}

/**
 * Set the current step's game by hand, whatever kind of step it is: for a
 * Block 1 choice the rule couldn't settle, a spin an admin decides instead, or
 * acting for a captain who can't get on.
 */
export async function setCurrentStep(draftId: string, version: number, gameId: string): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const l = await load(draftId);
    expect(l, version);
    if (l.draft.status === "locked") throw new ActionError("This draft is locked.");
    if (l.draft.status === "pending") throw new ActionError("Start the draft first.");
    const step = currentStep(l.draft);
    if (!step) throw new ActionError("The draft is finished.");
    const game = l.pool.find((g) => g.id === gameId);
    if (!game) throw new ActionError("That game isn't in this draft's pool.");
    if (usedGameIds(l.draft.steps).has(gameId)) throw new ActionError(`${game.name} has already been banned or picked.`);
    const applied = applyChoice(l.draft, gameId, { actedBy: actor.userId, at: now(), overriddenBy: actor.userId }, l.winners);
    await save(writer(actor, `Admin set step ${step.index + 1}: ${game.name} (${matchLabel(l.match)})`), l, applied);
    return null;
  });
}

/** Change the game on a step that's already done. */
export async function overrideDoneStep(
  draftId: string,
  version: number,
  stepIndex: number,
  gameId: string
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const l = await load(draftId);
    expect(l, version);
    if (l.draft.status === "locked") throw new ActionError("This draft is locked. Unlock it to change a step.");
    const step = l.draft.steps[stepIndex];
    if (!step || step.status !== "done") throw new ActionError("That step hasn't been done yet.");
    const game = l.pool.find((g) => g.id === gameId);
    if (!game) throw new ActionError("That game isn't in this draft's pool.");
    const usedElsewhere = l.draft.steps.some((s) => s.index !== stepIndex && s.status === "done" && s.game_id === gameId);
    if (usedElsewhere) throw new ActionError(`${game.name} is already used by another step.`);
    if (step.game_id === gameId) return null;

    const w = writer(actor, `Override step ${stepIndex + 1}: ${game.name} (${matchLabel(l.match)})`);
    await save(w, l, { steps: overrideStep(l.draft.steps, stepIndex, gameId, { by: actor.userId, at: now() }) });
    if (step.spin_id) check(await w.from("vo_spins").update({ status: "overridden" }).eq("id", step.spin_id));
    return null;
  });
}

/** Take back the last move: its step goes back to pending, as it was. */
export async function undoStep(draftId: string, version: number): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const l = await load(draftId);
    expect(l, version);
    if (l.draft.status === "locked") throw new ActionError("This draft is locked. Unlock it to undo.");
    const undone = undoLast(l.draft);
    if (!undone) throw new ActionError("There's nothing to undo.");
    const settled = settleConditions(undone, l.winners);

    const w = writer(actor, `Undo step ${undone.stepIndex + 1} (${matchLabel(l.match)})`);
    await save(w, l, settled);
    if (undone.clearedSpinId) check(await w.from("vo_spins").update({ status: "cleared" }).eq("id", undone.clearedSpinId));
    // A secret step goes back to both captains choosing again.
    check(await w.from("vo_draft_secrets").delete().eq("draft_id", draftId).eq("step_index", undone.stepIndex));
    return null;
  });
}

/** Back to the start: every step pending, every spin cleared, not started. */
export async function resetDraft(draftId: string, version: number, confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const l = await load(draftId);
    expect(l, version);
    if (!confirm) {
      throw new ActionError("Reset this draft? Every ban, pick and unboxing is cleared and it goes back to not started.", "needs_confirm");
    }
    const w = writer(actor, `Reset draft (${matchLabel(l.match)})`);
    const steps = settleConditions({ steps: resetSteps(l.draft.steps), current_step_index: 0 }, l.winners);
    await save(w, l, { ...steps, status: "pending" });
    check(await w.from("vo_spins").update({ status: "cleared" }).eq("draft_id", draftId).eq("status", "active"));
    check(await w.from("vo_draft_secrets").delete().eq("draft_id", draftId));
    return null;
  });
}
