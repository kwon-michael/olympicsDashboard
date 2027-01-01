"use server";

// ============================================
// Server actions — matches, their drafts, and their results
// ============================================
// Admin-only. A match is two teams in a block and round. Creating its draft
// fixes the seeds (leaderboard rank at that moment; see pickHigherSeed), and
// recording its result writes the points it earned, as one save, so a wrong
// result can be corrected (the old save is voided and a new one written) or
// voided whole from the points ledger.

import { randomUUID } from "node:crypto";
import { ActionError, check, reader, requireAdmin, runAction, writer, type ActionResult, type Actor } from "@/lib/vo/server";
import { buildSteps, pickHigherSeed, playOrder, settleConditions } from "@/lib/vo/draft";
import { computeStandings, resolvePointsInput } from "@/lib/vo/points";
import {
  matchLabel,
  nextCalls,
  readResult,
  resultAwards,
  seriesFormat,
  seriesState,
  trimWinners,
} from "@/lib/vo/results";
import type {
  MatchBlock,
  VoDraft,
  VoDraftTemplate,
  VoEarner,
  VoGame,
  VoMatch,
  VoPointsEntry,
  VoTeam,
} from "@/lib/vo/types";

/** Blocks this screen runs matches for. Finals Day has its own bracket. */
const MATCH_BLOCKS: MatchBlock[] = ["block1", "block2", "duel"];

export interface MatchInput {
  block: MatchBlock;
  round: number;
  teamAId: string;
  teamBId: string;
  scheduledAt?: string | null;
}

async function cleanMatchInput(input: MatchInput) {
  if (!MATCH_BLOCKS.includes(input.block)) throw new ActionError("Pick Block 1, the duels or the squad games.");
  const round = Number(input.round);
  if (!Number.isInteger(round) || round < 1 || round > 20) throw new ActionError("Round must be a whole number from 1 to 20.");
  if (!input.teamAId || !input.teamBId) throw new ActionError("Pick both teams.");
  if (input.teamAId === input.teamBId) throw new ActionError("A team can't play itself.");
  let scheduled_at: string | null = null;
  if (input.scheduledAt) {
    const t = Date.parse(input.scheduledAt);
    if (Number.isNaN(t)) throw new ActionError("That start time isn't a date.");
    scheduled_at = new Date(t).toISOString();
  }
  const teams = check(await reader().from("vo_teams").select("id").in("id", [input.teamAId, input.teamBId]));
  if ((teams ?? []).length !== 2) throw new ActionError("One of those teams no longer exists.", "conflict");
  return { block: input.block, round, team_a_id: input.teamAId, team_b_id: input.teamBId, scheduled_at };
}

export async function createMatch(input: MatchInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const row = await cleanMatchInput(input);
    const created = check(
      await writer(actor, `Create match: ${matchLabel(row)}`).from("vo_matches").insert(row).select("id").single()
    ) as { id: string };
    return { id: created.id };
  });
}

/** Change a match's round or start time; its teams too, until it has a draft. */
export async function updateMatch(matchId: string, input: MatchInput): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const row = await cleanMatchInput(input);
    const db = reader();
    const [match, draft] = await Promise.all([
      db.from("vo_matches").select("*").eq("id", matchId).maybeSingle().then(check) as Promise<VoMatch | null>,
      db.from("vo_drafts").select("id").eq("match_id", matchId).maybeSingle().then(check),
    ]);
    if (!match) throw new ActionError("That match no longer exists.", "conflict");
    const teamsChanged = row.team_a_id !== match.team_a_id || row.team_b_id !== match.team_b_id;
    if (draft && (teamsChanged || row.block !== match.block)) {
      throw new ActionError("This match has a draft, so its teams and block are fixed. Delete the draft first to change them.");
    }
    check(await writer(actor, `Edit match: ${matchLabel(row)}`).from("vo_matches").update(row).eq("id", matchId));
    return null;
  });
}

/**
 * Cancel a match (its points, if any, are voided), or bring a cancelled one
 * back. A cancelled match can then be deleted outright.
 */
export async function setMatchCancelled(matchId: string, cancelled: boolean, confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const match = check(await reader().from("vo_matches").select("*").eq("id", matchId).maybeSingle()) as VoMatch | null;
    if (!match) throw new ActionError("That match no longer exists.", "conflict");
    const result = readResult(match.result);
    const db = writer(actor, `${cancelled ? "Cancel" : "Restore"} match: ${matchLabel(match)}`);

    if (cancelled) {
      if (result.pointsBatchId && !confirm) {
        throw new ActionError("This match's result has points on the leaderboard. Cancelling it voids them. Go ahead?", "needs_confirm");
      }
      if (result.pointsBatchId) await voidBatch(db, result.pointsBatchId, actor.userId);
      check(
        await db
          .from("vo_matches")
          .update({ status: "cancelled", result: { ...match.result, pointsBatchId: null } })
          .eq("id", matchId)
      );
    } else {
      // Back to where it was before any result: the result has to be saved
      // again to put its points back.
      const draft = check(await reader().from("vo_drafts").select("id").eq("match_id", matchId).maybeSingle());
      check(
        await db
          .from("vo_matches")
          .update({ status: draft ? "drafting" : "scheduled", winner_team_id: null, score_a: null, score_b: null, result: {} })
          .eq("id", matchId)
      );
    }
    return null;
  });
}

export async function deleteMatch(matchId: string): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const match = check(await reader().from("vo_matches").select("*").eq("id", matchId).maybeSingle()) as VoMatch | null;
    if (!match) return null;
    if (match.status !== "cancelled") throw new ActionError("Cancel the match first, then delete it.");
    check(await writer(actor, `Delete match: ${matchLabel(match)}`).from("vo_matches").delete().eq("id", matchId));
    return null;
  });
}

// ---- Drafts ----

/**
 * Create the match's draft from its block's template. The higher seed is the
 * team higher on the leaderboard right now (then seed number, then team
 * order); an admin can swap them before the first move.
 */
export async function createDraft(matchId: string): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const db = reader();
    const match = check(await db.from("vo_matches").select("*").eq("id", matchId).maybeSingle()) as VoMatch | null;
    if (!match) throw new ActionError("That match no longer exists.", "conflict");
    if (match.status === "cancelled") throw new ActionError("This match is cancelled.");
    if (!match.team_a_id || !match.team_b_id) throw new ActionError("The match needs both teams first.");

    const [existing, templates, teams, points] = await Promise.all([
      db.from("vo_drafts").select("id").eq("match_id", matchId).maybeSingle().then(check),
      db.from("vo_draft_templates").select("*").eq("game_category", match.block).then(check),
      db.from("vo_teams").select("*").then(check),
      db.from("vo_points").select("team_id, amount, block, voided").eq("voided", false).then(check),
    ]);
    if (existing) throw new ActionError("This match already has a draft.", "conflict");

    const list = (templates ?? []) as VoDraftTemplate[];
    const template = list.find((t) => t.id === match.block) ?? list[0];
    if (!template) throw new ActionError("There's no draft template for this block. Load the defaults under SETUP first.");

    const standings = computeStandings((teams ?? []) as VoTeam[], (points ?? []) as Pick<VoPointsEntry, "team_id" | "amount" | "block" | "voided">[]);
    const rank = new Map(standings.map((s) => [s.team.id, s.rank]));
    const a = standings.find((s) => s.team.id === match.team_a_id)?.team;
    const b = standings.find((s) => s.team.id === match.team_b_id)?.team;
    if (!a || !b) throw new ActionError("One of the match's teams no longer exists.", "conflict");
    const { high, low } = pickHigherSeed(a, b, (id) => rank.get(id) ?? 99);

    const w = writer(actor, `Create draft: ${matchLabel(match)}`);
    const draft = check(
      await w
        .from("vo_drafts")
        .insert({
          match_id: matchId,
          template_id: template.id,
          status: "pending",
          steps: buildSteps(template.steps, high.id, low.id),
          current_step_index: 0,
          high_seed_team_id: high.id,
          low_seed_team_id: low.id,
        })
        .select("id")
        .single()
    ) as { id: string };
    if (match.status === "scheduled") {
      check(await w.from("vo_matches").update({ status: "drafting" }).eq("id", matchId));
    }
    return { id: draft.id };
  });
}

/** Delete a draft that hasn't started, e.g. to change the match's teams. */
export async function deleteDraft(draftId: string, confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const draft = check(await reader().from("vo_drafts").select("*").eq("id", draftId).maybeSingle()) as VoDraft | null;
    if (!draft) return null;
    if (draft.steps.some((s) => s.status === "done") && !confirm) {
      throw new ActionError("This draft has moves in it. Deleting it throws them away. Go ahead?", "needs_confirm");
    }
    const w = writer(actor, "Delete draft");
    check(await w.from("vo_drafts").delete().eq("id", draftId));
    check(await w.from("vo_matches").update({ status: "scheduled" }).eq("id", draft.match_id).in("status", ["drafting", "ready"]));
    return null;
  });
}

// ---- Results ----

/**
 * Save a match's result: the winner of each game, game 1 first. Once the
 * series is decided, its points are written as one save and the match goes
 * final; until then the result is kept and the match is live. Saving over a
 * result that already has points voids that save and writes a new one, after
 * asking.
 */
export async function saveResult(
  matchId: string,
  winners: (string | null)[],
  confirm = false
): Promise<ActionResult<{ decided: boolean; entries: number }>> {
  return runAction(async () => writeResult(await requireAdmin(), matchId, winners, confirm));
}

/**
 * Call one duel game: the winning team (or null to clear it). Saved the same
 * way as the whole result, so the points follow once all five are in, and
 * each game remembers which admin called it.
 */
export async function declareDuelWinner(
  matchId: string,
  gameIndex: number,
  winnerTeamId: string | null,
  confirm = false
): Promise<ActionResult<{ decided: boolean; entries: number }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const match = check(await reader().from("vo_matches").select("*").eq("id", matchId).maybeSingle()) as VoMatch | null;
    if (!match) throw new ActionError("That match no longer exists.", "conflict");
    if (match.block !== "duel") throw new ActionError("That isn't a duel.");
    const format = seriesFormat("duel")!;
    if (!Number.isInteger(gameIndex) || gameIndex < 0 || gameIndex >= format.games) {
      throw new ActionError("That game isn't part of the duel.");
    }
    const games = [...(readResult(match.result).games ?? [])];
    while (games.length <= gameIndex) games.push(null);
    games[gameIndex] = winnerTeamId || null;
    return writeResult(actor, matchId, games, confirm);
  });
}

async function writeResult(
  actor: Actor,
  matchId: string,
  winners: (string | null)[],
  confirm: boolean
): Promise<{ decided: boolean; entries: number }> {
  const db = reader();
  const match = check(await db.from("vo_matches").select("*").eq("id", matchId).maybeSingle()) as VoMatch | null;
  if (!match) throw new ActionError("That match no longer exists.", "conflict");
  if (match.status === "cancelled") throw new ActionError("This match is cancelled.");
  if (!match.team_a_id || !match.team_b_id) throw new ActionError("The match needs both teams first.");
  if (!seriesFormat(match.block)) throw new ActionError("Finals Day results are entered on the bracket.");

  const games = trimWinners((winners ?? []).map((w) => (typeof w === "string" && w ? w : null)));
  const state = seriesState(match.block, games, match.team_a_id, match.team_b_id);
  if (state.problem) throw new ActionError(state.problem);

  const previous = readResult(match.result);
  const unchanged = JSON.stringify(trimWinners(previous.games ?? [])) === JSON.stringify(games);
  if (unchanged && (!state.decided || previous.pointsBatchId)) return { decided: state.decided, entries: 0 };
  if (previous.pointsBatchId && !confirm) {
    throw new ActionError(
      "This match's points are already on the leaderboard. Saving a new result voids them and adds the new ones. Go ahead?",
      "needs_confirm"
    );
  }

  const [draft, earners, allGames] = await Promise.all([
    db.from("vo_drafts").select("*").eq("match_id", matchId).maybeSingle().then(check) as Promise<VoDraft | null>,
    db.from("vo_earners").select("*").then(check) as Promise<VoEarner[] | null>,
    db.from("vo_games").select("id, name").then(check) as Promise<Pick<VoGame, "id" | "name">[] | null>,
  ]);
  const label = matchLabel(match);
  const w = writer(actor, `Result: ${label}`);

  // The points first, under a new save, so the match never points at a save
  // that didn't land.
  let batchId: string | null = null;
  let entries = 0;
  if (state.decided) {
    const names = new Map((allGames ?? []).map((g) => [g.id, g.name]));
    const order = draft ? playOrder(draft.steps) : [];
    const gameName = (n: number) => names.get(order.find((p) => p.game === n)?.gameId ?? "") ?? null;
    const awards = resultAwards(match.block, games, match.team_a_id, match.team_b_id, label, gameName);
    const rows = awards.map((a) => {
      const r = resolvePointsInput({ earnerKey: a.earnerKey, note: a.note }, earners ?? []);
      if (!r.ok) throw new ActionError(`Can't score this result: ${r.error} Check the earners under SETUP.`);
      return { ...r.values, team_id: a.teamId, match_id: matchId, created_by: actor.userId };
    });
    batchId = randomUUID();
    check(await w.from("vo_points").insert(rows.map((r) => ({ ...r, batch_id: batchId }))));
    entries = rows.length;
  }

  const status = state.decided ? "final" : games.length > 0 ? "live" : draft ? "drafting" : "scheduled";
  const calls = nextCalls(trimWinners(previous.games ?? []), games, previous.calls ?? [], {
    by: actor.userId,
    name: actor.name,
    at: new Date().toISOString(),
  });
  const update = await w
    .from("vo_matches")
    .update({
      status,
      score_a: games.length ? state.winsA : null,
      score_b: games.length ? state.winsB : null,
      winner_team_id: state.winner,
      result: { ...match.result, games, pointsBatchId: batchId, calls },
    })
    .eq("id", matchId);
  if (update.error) {
    if (batchId) await voidBatch(w, batchId, actor.userId).catch(() => {});
    check(update);
  }
  if (previous.pointsBatchId) await voidBatch(w, previous.pointsBatchId, actor.userId);

  // A conditional step (Block 2's game 3) happens or not depending on the
  // results, so the draft is brought up to date with them.
  if (draft && draft.status !== "locked") {
    const settled = settleConditions({ steps: draft.steps, current_step_index: draft.current_step_index }, games);
    if (JSON.stringify(settled) !== JSON.stringify({ steps: draft.steps, current_step_index: draft.current_step_index })) {
      check(
        await w
          .from("vo_drafts")
          .update({ ...settled, version: draft.version + 1, updated_at: new Date().toISOString() })
          .eq("id", draft.id)
          .eq("version", draft.version)
      );
    }
  }
  return { decided: state.decided, entries };
}

async function voidBatch(db: ReturnType<typeof writer>, batchId: string, userId: string) {
  check(
    await db
      .from("vo_points")
      .update({ voided: true, voided_at: new Date().toISOString(), voided_by: userId })
      .eq("batch_id", batchId)
      .eq("voided", false)
  );
}
