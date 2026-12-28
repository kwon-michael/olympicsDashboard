"use server";

// ============================================
// Server actions — Torch Run, the prelim
// ============================================
// A run goes: the server deals a course (requestRun), the player starts it
// (beginRun, which stamps the time), and on death the screen sends the ticks
// the button changed on (finishRun). The server plays the run back and keeps
// the score it gets. The screen never sends a score.

import { randomInt } from "node:crypto";
import { TICK_HZ, replay, scoreOf, validInputs } from "@/lib/torch/engine";
import { checkTiming, prelimState } from "@/lib/vo/prelim";
import {
  ActionError,
  check,
  getActor,
  reader,
  requireAdmin,
  runAction,
  writer,
  type ActionResult,
  type Actor,
} from "@/lib/vo/server";
import type { VoPrelimRun, VoSettings } from "@/lib/vo/types";

async function requirePlayer(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) throw new ActionError("Sign in first.", "forbidden");
  if (!actor.isAdmin) {
    const settings = check(await reader().from("vo_settings").select("*").eq("id", 1).maybeSingle()) as VoSettings | null;
    if (settings?.torch_hidden) throw new ActionError("Torch Run isn't open yet.", "forbidden");
  }
  return actor;
}

async function scoresOpen(): Promise<boolean> {
  const settings = check(await reader().from("vo_settings").select("*").eq("id", 1).maybeSingle()) as VoSettings | null;
  return prelimState(settings, Date.now()) === "open";
}

async function ownRun(actor: Actor, runId: string): Promise<VoPrelimRun> {
  const run = check(await reader().from("vo_prelim_runs").select("*").eq("id", runId).maybeSingle()) as VoPrelimRun | null;
  if (!run || run.user_id !== actor.userId) throw new ActionError("That run isn't yours.", "forbidden");
  return run;
}

/** The next course to run, or null while scores don't count. */
export async function requestRun(): Promise<ActionResult<{ runId: string; seed: number } | null>> {
  return runAction(async () => {
    const actor = await requirePlayer();
    if (!(await scoresOpen())) return null;
    const db = writer(actor, "Torch Run");
    // One that was dealt and never started is dealt again, so reloading the
    // page can't be used to shop for an easy course.
    const waiting = check(
      await db
        .from("vo_prelim_runs")
        .select("id, seed")
        .eq("user_id", actor.userId)
        .is("started_at", null)
        .is("finished_at", null)
        .limit(1)
        .maybeSingle()
    ) as Pick<VoPrelimRun, "id" | "seed"> | null;
    if (waiting) return { runId: waiting.id, seed: waiting.seed };
    const run = check(
      await db
        .from("vo_prelim_runs")
        .insert({ user_id: actor.userId, player_name: actor.name, seed: randomInt(1, 2 ** 31 - 1) })
        .select("id, seed")
        .single()
    ) as Pick<VoPrelimRun, "id" | "seed">;
    return { runId: run.id, seed: run.seed };
  });
}

/** The run has started: stamps the time, if scores count right now. */
export async function beginRun(runId: string): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requirePlayer();
    const run = await ownRun(actor, runId);
    if (run.started_at || run.finished_at || !(await scoresOpen())) return null;
    check(
      await writer(actor, "Torch Run")
        .from("vo_prelim_runs")
        .update({ started_at: new Date().toISOString() })
        .eq("id", runId)
        .is("started_at", null)
    );
    return null;
  });
}

/** The run is over. Plays it back, and saves the score that gives. */
export async function finishRun(
  runId: string,
  inputs: number[]
): Promise<ActionResult<{ score: number; best: number; newBest: boolean }>> {
  return runAction(async () => {
    const at = Date.now();
    const actor = await requirePlayer();
    const run = await ownRun(actor, runId);
    if (run.finished_at) throw new ActionError("That run is already saved.", "conflict");
    // A run started in time still counts if it ends after the cutoff.
    if (!run.started_at && !(await scoresOpen())) throw new ActionError("Scores are closed.");
    if (!validInputs(inputs)) throw new ActionError("That run couldn't be checked.");

    const played = replay(run.seed, inputs);
    const timing = checkTiming(run.started_at, at, (played.tick / TICK_HZ) * 1000);
    if (timing === "impossible") throw new ActionError("That run couldn't be checked.");

    const before = check(
      await reader()
        .from("vo_prelim_runs")
        .select("score")
        .eq("user_id", actor.userId)
        .eq("removed", false)
        .order("score", { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle()
    ) as { score: number | null } | null;

    const score = scoreOf(played);
    const saved = check(
      await writer(actor, "Torch Run")
        .from("vo_prelim_runs")
        .update({
          player_name: actor.name,
          finished_at: new Date(at).toISOString(),
          score,
          ticks: played.tick,
          embers: played.embers,
          flagged: timing === "odd",
        })
        .eq("id", runId)
        .is("finished_at", null)
        .select("id")
    ) as { id: string }[] | null;
    if (!saved?.length) throw new ActionError("That run is already saved.", "conflict");

    const previous = before?.score ?? 0;
    return { score, best: Math.max(previous, score), newBest: score > previous };
  });
}

// ---- Admin ----

const asTime = (value: string | null, what: string): string | null => {
  if (!value) return null;
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new ActionError(`The ${what} time isn't a date.`);
  return new Date(ms).toISOString();
};

/** Hide Torch Run from everyone but admins, or show it again. */
export async function setTorchHidden(hidden: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    check(
      await writer(actor, hidden ? "Hide Torch Run from players" : "Show Torch Run to players")
        .from("vo_settings")
        .update({ torch_hidden: !!hidden, updated_at: new Date().toISOString(), updated_by: actor.userId })
        .eq("id", 1)
    );
    return null;
  });
}

/** When scores count. Null for either leaves that side open. */
export async function setPrelimWindow(opensAt: string | null, closesAt: string | null): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const opens = asTime(opensAt, "opening");
    const closes = asTime(closesAt, "closing");
    if (opens && closes && closes <= opens) throw new ActionError("Scores have to close after they open.");
    check(
      await writer(actor, "Set when Torch Run scores count")
        .from("vo_settings")
        .update({ prelim_opens_at: opens, prelim_closes_at: closes, updated_at: new Date().toISOString(), updated_by: actor.userId })
        .eq("id", 1)
    );
    return null;
  });
}

/**
 * Takes every finished run off the leaderboard, one player's or everyone's
 * (null). Nothing is deleted: restoreRuns puts them back.
 */
export async function removeRuns(userId: string | null): Promise<ActionResult<{ changed: number }>> {
  return setManyRemoved(userId, true);
}

/** Puts every removed run back, one player's or everyone's (null). */
export async function restoreRuns(userId: string | null): Promise<ActionResult<{ changed: number }>> {
  return setManyRemoved(userId, false);
}

async function setManyRemoved(userId: string | null, removed: boolean): Promise<ActionResult<{ changed: number }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    let label = removed ? "Clear the Torch Run leaderboard" : "Restore every removed Torch Run score";
    if (userId) {
      const one = check(
        await reader().from("vo_prelim_runs").select("player_name").eq("user_id", userId).limit(1).maybeSingle()
      ) as { player_name: string } | null;
      if (!one) throw new ActionError("That player has no runs.", "conflict");
      label = `${removed ? "Remove" : "Restore"} all Torch Run scores: ${one.player_name}`;
    }
    let query = writer(actor, label)
      .from("vo_prelim_runs")
      .update({ removed })
      .eq("removed", !removed)
      .not("finished_at", "is", null);
    if (userId) query = query.eq("user_id", userId);
    const rows = check(await query.select("id")) as { id: string }[] | null;
    return { changed: rows?.length ?? 0 };
  });
}

/** Takes a score off the leaderboard, or puts it back. */
export async function setRunRemoved(runId: string, removed: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const run = check(await reader().from("vo_prelim_runs").select("*").eq("id", runId).maybeSingle()) as VoPrelimRun | null;
    if (!run) throw new ActionError("That score no longer exists.", "conflict");
    check(
      await writer(actor, `${removed ? "Remove" : "Restore"} Torch Run score: ${run.player_name}, ${run.score}`)
        .from("vo_prelim_runs")
        .update({ removed: !!removed })
        .eq("id", runId)
    );
    return null;
  });
}
