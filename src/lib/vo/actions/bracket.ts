"use server";

// ============================================
// Server actions — the Finals Day bracket
// ============================================
// Admin-only. Every change reads the stored bracket, applies one result,
// prunes whatever that result invalidates further on (asking first if that
// throws away results already entered), and saves all six nodes again.

import { ActionError, check, reader, requireAdmin, runAction, writer, type ActionResult, type Actor } from "@/lib/vo/server";
import {
  HEAD_TO_HEAD,
  NODE_INFO,
  RUNS,
  computeBracket,
  droppedResults,
  emptyInputs,
  prune,
  readInputs,
  toRows,
  type BracketInputs,
  type HeadToHeadId,
  type StoredNode,
} from "@/lib/vo/bracket";
import type { VoTeam } from "@/lib/vo/types";

async function loadInputs(): Promise<BracketInputs> {
  const rows = check(await reader().from("vo_bracket_nodes").select("*")) as StoredNode[];
  return readInputs(rows);
}

async function save(actor: Actor, label: string, inputs: BracketInputs) {
  const games = check(await reader().from("vo_games").select("id").eq("category", "finals")) as { id: string }[];
  const have = new Set(games.map((g) => g.id));
  const rows = toRows(inputs).map((r) => ({ ...r, game_id: have.has(NODE_INFO[r.id].gameId) ? NODE_INFO[r.id].gameId : null }));
  check(await writer(actor, label).from("vo_bracket_nodes").upsert(rows, { onConflict: "id" }));
}

/** Apply a change, asking first if it clears results further on. */
async function apply(actor: Actor, label: string, prev: BracketInputs, changed: BracketInputs, confirm: boolean) {
  const next = prune(changed);
  const dropped = droppedResults(prune(prev), next);
  if (dropped && !confirm) {
    throw new ActionError(
      `This changes who plays later on, which clears ${dropped} result${dropped === 1 ? "" : "s"} already entered there. Go ahead?`,
      "needs_confirm"
    );
  }
  await save(actor, label, next);
}

const hasResults = (i: BracketInputs) =>
  Object.values(i.winners).some(Boolean) || i.runs.some((r) => Object.keys(r).length) || Object.keys(i.scores).length > 0;

/**
 * Seed the bracket, seed 1 first. The seeds are also written onto the teams
 * and locked, so the rest of the site shows the same order.
 */
export async function seedBracket(seeds: string[], confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    if (!Array.isArray(seeds) || seeds.length !== 6 || new Set(seeds).size !== 6) throw new ActionError("Seed all six teams, each once.");
    const teams = check(await reader().from("vo_teams").select("id, name").in("id", seeds)) as Pick<VoTeam, "id" | "name">[];
    if (teams.length !== 6) throw new ActionError("One of those teams no longer exists.", "conflict");
    const prev = await loadInputs();
    if (hasResults(prev) && !confirm) throw new ActionError("Re-seeding clears every Finals Day result entered so far. Go ahead?", "needs_confirm");

    const name = (id: string) => teams.find((t) => t.id === id)?.name ?? "?";
    const label = `Seed Finals bracket: ${seeds.map((id, i) => `${i + 1} ${name(id)}`).join(", ")}`;
    await save(actor, label, emptyInputs(seeds));
    const w = writer(actor, label);
    for (const [i, id] of seeds.entries()) {
      check(await w.from("vo_teams").update({ seed: i + 1, seed_locked: true }).eq("id", id));
    }
    return null;
  });
}

export async function setMatchWinner(nodeId: HeadToHeadId, teamId: string | null, confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    if (!HEAD_TO_HEAD.includes(nodeId)) throw new ActionError("That isn't a head-to-head match.");
    const prev = await loadInputs();
    if (!prev.seeds) throw new ActionError("Seed the bracket first.");
    const node = computeBracket(prev).h2h[nodeId];
    if (teamId && (!node.teams[0] || !node.teams[1])) throw new ActionError("Both teams in this match aren't known yet.");
    if (teamId && !node.teams.includes(teamId)) throw new ActionError("That team isn't in this match.");
    await apply(actor, `Finals: ${nodeId} ${teamId ? "result" : "result cleared"}`, prev, { ...prev, winners: { ...prev.winners, [nodeId]: teamId } }, confirm);
    return null;
  });
}

/** One Pico Park run's times, in seconds. Blank (null) = not run yet. */
export async function setRunTimes(run: number, times: Record<string, number | null>, confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    if (!Number.isInteger(run) || run < 0 || run >= RUNS) throw new ActionError("There are three runs.");
    const prev = await loadInputs();
    const current = computeBracket(prev).losers.runs[run];
    if (!current) throw new ActionError(run === 0 ? "The Losers Bracket needs all four teams first." : `Finish run ${run} first.`);
    const clean: Record<string, number | null> = {};
    for (const t of current.teams) {
      const v = times?.[t];
      if (v === null || v === undefined) continue;
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new ActionError("Times are seconds, 0 or more.");
      clean[t] = Math.round(v * 1000) / 1000;
    }
    const runs = [...prev.runs];
    while (runs.length <= run) runs.push({});
    runs[run] = clean;
    await apply(actor, `Finals: Losers Bracket run ${run + 1} times`, prev, { ...prev, runs }, confirm);
    return null;
  });
}

export async function setGrandScores(scores: Record<string, number | null>, confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const prev = await loadInputs();
    const grand = computeBracket(prev).grand;
    if (!grand.teams.every(Boolean)) throw new ActionError("The Grand Final needs all three teams first.");
    const clean: Record<string, number | null> = {};
    for (const t of grand.teams as string[]) {
      const v = scores?.[t];
      if (v === null || v === undefined) continue;
      if (typeof v !== "number" || !Number.isFinite(v)) throw new ActionError("Scores are whole numbers.");
      clean[t] = Math.round(v);
    }
    await apply(actor, "Finals: Grand Final scores", prev, { ...prev, scores: clean }, confirm);
    return null;
  });
}

/** Clear the whole bracket, seeds and all. */
export async function resetBracket(confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    if (!confirm) throw new ActionError("Clear the Finals bracket, seeds and every result?", "needs_confirm");
    check(await writer(actor, "Reset Finals bracket").from("vo_bracket_nodes").delete().neq("id", ""));
    return null;
  });
}
