"use server";

// ============================================
// Server actions — the week's schedule and each team's managing admin
// ============================================
// Admin-only. The pairings are worked out here from the teams' pools (see
// planWeek); the page only sends the start time of each round.

import { ActionError, check, reader, requireAdmin, runAction, writer, type ActionResult } from "@/lib/vo/server";
import { planWeek, samePair, type ScheduleBlock } from "@/lib/vo/schedule";
import type { VoMatch, VoTeam } from "@/lib/vo/types";

/** Set or clear the admin who manages a team. */
export async function setTeamManager(teamId: string, manager: string | null): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const name = manager ? String(manager).trim() : "";
    if (name.length > 40) throw new ActionError("Keep the manager's name to 40 characters.");
    const team = check(await reader().from("vo_teams").select("id,name").eq("id", teamId).maybeSingle()) as
      | Pick<VoTeam, "id" | "name">
      | null;
    if (!team) throw new ActionError("That team no longer exists.", "conflict");
    check(
      await writer(actor, `Set manager: ${team.name} → ${name || "nobody"}`)
        .from("vo_teams")
        .update({ manager: name || null })
        .eq("id", teamId)
    );
    return null;
  });
}

/** Put the first 3 teams (in team order) in Pool A and the other 3 in Pool B. */
export async function splitPools(confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const teams = (check(await reader().from("vo_teams").select("id,name,pool,sort_order").order("sort_order")) ??
      []) as Pick<VoTeam, "id" | "name" | "pool">[];
    if (teams.length !== 6) throw new ActionError(`This needs exactly 6 teams. There are ${teams.length}.`);
    const want = teams.map((t, i) => ({ ...t, want: i < 3 ? ("A" as const) : ("B" as const) }));
    const changing = want.filter((t) => t.pool && t.pool !== t.want);
    if (changing.length && !confirm) {
      throw new ActionError(
        `This moves ${changing.map((t) => t.name).join(", ")} to the other pool. Go ahead?`,
        "needs_confirm"
      );
    }
    const db = writer(actor, "Split pools: first 3 teams A, last 3 B");
    for (const t of want) {
      if (t.pool !== t.want) check(await db.from("vo_teams").update({ pool: t.want }).eq("id", t.id));
    }
    return null;
  });
}

export interface RoundStart {
  block: ScheduleBlock;
  round: number;
  /** ISO start time, or null to leave it unset. */
  scheduledAt: string | null;
}

/**
 * Create every Block 1 and Block 2 match from the pools, at the given round
 * times. A pairing that's already in its block (and not cancelled) is left
 * alone, so this is safe to press twice.
 */
export async function createWeek(starts: RoundStart[]): Promise<ActionResult<{ created: number; skipped: number }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const db = reader();
    const [teams, existing] = await Promise.all([
      db.from("vo_teams").select("id,pool,sort_order").order("sort_order").then(check) as Promise<
        Pick<VoTeam, "id" | "pool">[] | null
      >,
      db.from("vo_matches").select("*").in("block", ["block1", "block2"]).then(check) as Promise<VoMatch[] | null>,
    ]);
    const poolA = (teams ?? []).filter((t) => t.pool === "A").map((t) => t.id);
    const poolB = (teams ?? []).filter((t) => t.pool === "B").map((t) => t.id);
    if (poolA.length !== 3 || poolB.length !== 3) {
      throw new ActionError(`Each pool needs 3 teams. Pool A has ${poolA.length}, Pool B has ${poolB.length}.`);
    }

    const when = new Map<string, string | null>();
    for (const s of starts ?? []) {
      let iso: string | null = null;
      if (s.scheduledAt) {
        const t = Date.parse(s.scheduledAt);
        if (Number.isNaN(t)) throw new ActionError("One of the start times isn't a date.");
        iso = new Date(t).toISOString();
      }
      when.set(`${s.block}:${s.round}`, iso);
    }

    const live = (existing ?? [])
      .filter((m) => m.status !== "cancelled" && m.team_a_id && m.team_b_id)
      .map((m) => ({ block: m.block, teamAId: m.team_a_id as string, teamBId: m.team_b_id as string }));
    const plan = planWeek(poolA, poolB);
    const fresh = plan.filter((p) => !live.some((m) => m.block === p.block && samePair(m, p)));
    if (fresh.length) {
      const rows = fresh.map((p) => ({
        block: p.block,
        round: p.round,
        team_a_id: p.teamAId,
        team_b_id: p.teamBId,
        scheduled_at: when.get(`${p.block}:${p.round}`) ?? null,
      }));
      check(await writer(actor, `Create the week's schedule (${rows.length} matches)`).from("vo_matches").insert(rows));
    }
    return { created: fresh.length, skipped: plan.length - fresh.length };
  });
}
