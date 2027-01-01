"use server";

// ============================================
// Server actions — the duel flow
// ============================================
// Wednesday's draw (spun live, or set by hand), the Block 2 matches it
// implies, and the duel lineups: blind until the admin reveals them, which
// also locks them.
//
// Lineups never leave the server in an action's answer: every action here
// returns nothing about them. Screens read them through RLS (vo_lineups is
// visible to its own captain and admins until revealed).

import { randomBytes, randomInt } from "node:crypto";
import {
  ActionError,
  check,
  reader,
  requireAdmin,
  requireTeamActor,
  runAction,
  writer,
  type ActionResult,
  type Actor,
} from "@/lib/vo/server";
import {
  block2Matches,
  checkLineup,
  checkPairs,
  drawState,
  type Assignments,
  type Pair,
} from "@/lib/vo/duels";
import { isComplete, playOrder } from "@/lib/vo/draft";
import { SPIN_DURATION_MS, SPIN_LEAD_MS } from "@/lib/vo/spin";
import type { VoDraft, VoLineup, VoMatch, VoPlayer, VoTeam } from "@/lib/vo/types";

const now = () => new Date().toISOString();

// ---- The draw ----

async function loadDraw() {
  const db = reader();
  const [teams, duels] = await Promise.all([
    db.from("vo_teams").select("*").order("sort_order").then(check) as Promise<VoTeam[]>,
    db.from("vo_matches").select("*").eq("block", "duel").then(check) as Promise<VoMatch[]>,
  ]);
  // Cancelled duels stay in the table as history, but they're not part of the draw.
  return { teams, duels: duels.filter((m) => m.status !== "cancelled"), state: drawState(teams, duels) };
}

/** Duel matches that have moved past the draw: a draft, or a result. */
async function startedDuels(duels: VoMatch[]): Promise<VoMatch[]> {
  if (!duels.length) return [];
  const drafts = check(await reader().from("vo_drafts").select("match_id").in("match_id", duels.map((m) => m.id))) as { match_id: string }[];
  const drafted = new Set(drafts.map((d) => d.match_id));
  return duels.filter((m) => drafted.has(m.id) || m.status === "final" || m.status === "live");
}

const teamName = (teams: VoTeam[], id: string) => teams.find((t) => t.id === id)?.name ?? "?";

/**
 * Draw the next Pool A team's opponent, live on every screen. When that
 * leaves one pair, it's made too: there's only one way it can go.
 */
export async function drawNext(): Promise<ActionResult<{ spinId: string }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const { state } = await loadDraw();
    if (state.problem) throw new ActionError(state.problem);
    if (!state.nextA) throw new ActionError("Every team has been drawn.", "conflict");
    if (state.freeB.length < 2) throw new ActionError("The last pair is automatic. Reload the page.", "conflict");

    const a = state.nextA;
    const resultIndex = randomInt(state.freeB.length);
    const b = state.freeB[resultIndex];
    const w = writer(actor, `Duel draw: ${a.name} v ${b.name}`);
    const spin = check(
      await w
        .from("vo_spins")
        .insert({
          purpose: "duel_draw",
          options: state.freeB.map((t) => ({ id: t.id, label: t.name, color: t.color })),
          result_index: resultIndex,
          nonce: randomBytes(8).toString("hex"),
          started_at: new Date(Date.now() + SPIN_LEAD_MS).toISOString(),
          duration_ms: SPIN_DURATION_MS,
          triggered_by: actor.userId,
        })
        .select("id")
        .single()
    ) as { id: string };

    const rows = [{ a: a.id, b: b.id }];
    const restA = state.poolA.filter((t) => t.id !== a.id && !state.pairs.some((p) => p.a === t.id));
    const restB = state.freeB.filter((t) => t.id !== b.id);
    if (restA.length === 1 && restB.length === 1) rows.push({ a: restA[0].id, b: restB[0].id });

    // A second click racing this one would pair the same Pool A team twice;
    // re-read and back out if that happened.
    const fresh = await loadDraw();
    if (fresh.state.pairs.some((p) => rows.some((r) => r.a === p.a || r.b === p.b))) {
      await w.from("vo_spins").update({ status: "cleared" }).eq("id", spin.id);
      throw new ActionError("Someone else drew that one first.", "conflict");
    }
    check(
      await w.from("vo_matches").insert(
        rows.map((r) => ({
          block: "duel",
          round: 1,
          team_a_id: r.a,
          team_b_id: r.b,
          result: { drawSpinId: spin.id },
        }))
      )
    );
    return { spinId: spin.id };
  });
}

/** Set the draw by hand: replaces any duel matches that haven't started. */
export async function setDrawPairs(pairs: Pair[], confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const { teams, duels, state } = await loadDraw();
    if (state.problem) throw new ActionError(state.problem);
    const problem = checkPairs(pairs ?? [], state.poolA.map((t) => t.id), state.poolB.map((t) => t.id));
    if (problem) throw new ActionError(problem);
    if ((await startedDuels(duels)).length) {
      throw new ActionError("A duel already has a draft or a result. Delete those first to change the draw.");
    }
    if (duels.length && !confirm) throw new ActionError("This replaces the current draw. Go ahead?", "needs_confirm");

    const w = writer(actor, `Duel draw set by hand: ${pairs.map((p) => `${teamName(teams, p.a)} v ${teamName(teams, p.b)}`).join(", ")}`);
    if (duels.length) check(await w.from("vo_matches").delete().in("id", duels.map((m) => m.id)));
    await clearDrawSpins(w);
    check(await w.from("vo_matches").insert(pairs.map((p) => ({ block: "duel", round: 1, team_a_id: p.a, team_b_id: p.b }))));
    return null;
  });
}

/** Undo the draw: its duel matches go, as long as none has started. */
export async function resetDraw(confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const { duels } = await loadDraw();
    if (!duels.length) return null;
    if ((await startedDuels(duels)).length) {
      throw new ActionError("A duel already has a draft or a result. Delete those first to redo the draw.");
    }
    if (!confirm) throw new ActionError("Clear the draw and its duel matches?", "needs_confirm");
    const w = writer(actor, "Reset duel draw");
    check(await w.from("vo_matches").delete().in("id", duels.map((m) => m.id)));
    await clearDrawSpins(w);
    return null;
  });
}

async function clearDrawSpins(w: ReturnType<typeof writer>) {
  check(await w.from("vo_spins").update({ status: "cleared" }).eq("purpose", "duel_draw").eq("status", "active"));
}

// ---- Block 2 ----

export interface RoundTime {
  round: number;
  /** ISO time, or null to leave it unscheduled. */
  scheduledAt: string | null;
}

/**
 * Create Block 2's matches from the draw. The admin has seen the same list
 * (block2Matches) on screen before pressing this; the server works it out
 * again from the saved draw rather than trusting the screen's copy.
 */
export async function createBlock2(times: RoundTime[], confirm = false): Promise<ActionResult<{ created: number }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const { state } = await loadDraw();
    if (state.problem) throw new ActionError(state.problem);
    if (state.nextA) throw new ActionError("Finish the duel draw first.");

    const db = reader();
    // Cancelled squad matches are history: they're left alone, and don't count.
    const existing = (check(await db.from("vo_matches").select("*").eq("block", "block2")) as VoMatch[]).filter(
      (m) => m.status !== "cancelled"
    );
    if (existing.length) {
      const drafts = check(await db.from("vo_drafts").select("match_id").in("match_id", existing.map((m) => m.id))) as { match_id: string }[];
      if (drafts.length || existing.some((m) => m.status === "final" || m.status === "live")) {
        throw new ActionError("A squad match already has a draft or a result. Delete those first to remake them.");
      }
      if (!confirm) throw new ActionError(`This replaces the ${existing.length} squad matches already there. Go ahead?`, "needs_confirm");
    }

    const when = new Map<number, string | null>();
    for (const t of times ?? []) {
      if (!t.scheduledAt) continue;
      const ms = Date.parse(t.scheduledAt);
      if (Number.isNaN(ms)) throw new ActionError(`Round ${t.round}'s start time isn't a date.`);
      when.set(t.round, new Date(ms).toISOString());
    }

    const matches = block2Matches(state.pairs);
    const w = writer(actor, `Create the squad games from the duel draw (${matches.length} matches)`);
    if (existing.length) check(await w.from("vo_matches").delete().in("id", existing.map((m) => m.id)));
    check(
      await w.from("vo_matches").insert(
        matches.map((m) => ({
          block: "block2",
          round: m.round,
          team_a_id: m.a,
          team_b_id: m.b,
          scheduled_at: when.get(m.round) ?? null,
        }))
      )
    );
    return { created: matches.length };
  });
}

// ---- Lineups ----

interface DuelLoaded {
  draft: VoDraft;
  gameIds: string[];
  teams: [string, string];
}

async function loadDuel(draftId: string): Promise<DuelLoaded> {
  const db = reader();
  const draft = check(await db.from("vo_drafts").select("*").eq("id", draftId).maybeSingle()) as VoDraft | null;
  if (!draft) throw new ActionError("That draft no longer exists.", "conflict");
  const match = check(await db.from("vo_matches").select("block").eq("id", draft.match_id).maybeSingle()) as Pick<VoMatch, "block"> | null;
  if (match?.block !== "duel") throw new ActionError("Lineups are only for duels.");
  if (!isComplete(draft.steps)) throw new ActionError("Lineups open once the draft has all five games.");
  if (!draft.high_seed_team_id || !draft.low_seed_team_id) throw new ActionError("This duel is missing a team.");
  return {
    draft,
    gameIds: playOrder(draft.steps).map((g) => g.gameId),
    teams: [draft.high_seed_team_id, draft.low_seed_team_id],
  };
}

async function playersOf(teamId: string): Promise<string[]> {
  const ps = check(await reader().from("vo_players").select("id").eq("team_id", teamId)) as Pick<VoPlayer, "id">[];
  return ps.map((p) => p.id);
}

async function lineupOf(draftId: string, teamId: string): Promise<VoLineup | null> {
  return check(
    await reader().from("vo_lineups").select("*").eq("draft_id", draftId).eq("team_id", teamId).maybeSingle()
  ) as VoLineup | null;
}

/**
 * Save a team's lineup. Captains: their own, until the reveal. Admins: any,
 * any time (after the reveal, once asked).
 */
export async function saveLineup(
  draftId: string,
  teamId: string,
  assignments: Assignments,
  confirm = false
): Promise<ActionResult> {
  return runAction(async () => {
    const d = await loadDuel(draftId);
    if (!d.teams.includes(teamId)) throw new ActionError("That team isn't in this duel.");
    const actor = await requireTeamActor(reader(), teamId);
    if (!actor.isAdmin && d.draft.lineups_revealed_at) {
      throw new ActionError("The lineups have been revealed and locked. Only an admin can change them now.", "conflict");
    }
    if (d.draft.lineups_revealed_at && !confirm) {
      throw new ActionError("The lineups are revealed and locked. Change this one anyway?", "needs_confirm");
    }
    const clean: Assignments = {};
    for (const g of d.gameIds) if (assignments?.[g]) clean[g] = String(assignments[g]);
    const problem = checkLineup(d.gameIds, await playersOf(teamId), clean);
    if (problem) throw new ActionError(problem);

    check(
      await writer(actor, `Save duel lineup${actor.isAdmin && actor.captainTeamId !== teamId ? " (admin)" : ""}`)
        .from("vo_lineups")
        .upsert(
          { draft_id: draftId, team_id: teamId, assignments: clean, submitted_at: now(), revealed: !!d.draft.lineups_revealed_at },
          { onConflict: "draft_id,team_id" }
        )
    );
    return null;
  });
}

async function adminDuel(draftId: string): Promise<{ actor: Actor; d: DuelLoaded }> {
  const actor = await requireAdmin();
  return { actor, d: await loadDuel(draftId) };
}

/** Show both lineups to everyone at once, and lock them. */
export async function revealLineups(draftId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { actor, d } = await adminDuel(draftId);
    if (d.draft.lineups_revealed_at) throw new ActionError("They're already revealed.", "conflict");
    const lineups = await Promise.all(d.teams.map((t) => lineupOf(draftId, t)));
    if (lineups.some((l) => !l?.submitted_at)) throw new ActionError("Both lineups need to be in before the reveal.");

    const w = writer(actor, "Reveal and lock duel lineups");
    check(await w.from("vo_lineups").update({ revealed: true }).eq("draft_id", draftId));
    const at = now();
    check(await w.from("vo_drafts").update({ lineups_revealed_at: at, lineups_locked_at: at, updated_at: at }).eq("id", draftId));
    return null;
  });
}

/** Undo a reveal: both lineups hidden and unlocked again. Asks first. */
export async function hideLineups(draftId: string, confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const { actor, d } = await adminDuel(draftId);
    if (!d.draft.lineups_revealed_at) return null;
    if (!confirm) throw new ActionError("Undo the reveal? Both lineups are hidden and unlocked again, but anyone watching has already seen them.", "needs_confirm");
    const w = writer(actor, "Undo duel lineup reveal");
    check(await w.from("vo_lineups").update({ revealed: false }).eq("draft_id", draftId));
    check(await w.from("vo_drafts").update({ lineups_revealed_at: null, lineups_locked_at: null, updated_at: now() }).eq("id", draftId));
    return null;
  });
}
