"use server";

// ============================================
// Server actions — the week's schedule and each team's managing admin
// ============================================
// Admin-only. Matches themselves are added and edited through the match
// actions (actions/matches.ts).

import { ActionError, check, reader, requireAdmin, runAction, writer, type ActionResult } from "@/lib/vo/server";
import type { VoTeam } from "@/lib/vo/types";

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
