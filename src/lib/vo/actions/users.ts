"use server";

// ============================================
// Server actions — accounts and what they can do
// ============================================
// Everyone signs up as a player. Admins and captains are made here, by an
// admin, one at a time.

import { ROLE_LABELS } from "@/lib/auth";
import { ActionError, check, reader, requireAdmin, runAction, writer, type ActionResult } from "@/lib/vo/server";
import type { UserRole } from "@/lib/types";

const ASSIGNABLE: UserRole[] = ["participant", "captain", "admin"];

export async function setUserRole(userId: string, role: UserRole, confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    if (!ASSIGNABLE.includes(role)) throw new ActionError("That isn't a role.");
    if (userId === actor.userId) throw new ActionError("You can't change your own role. Ask another admin.");
    const user = check(
      await reader().from("users").select("id, role, display_name").eq("id", userId).maybeSingle()
    ) as { id: string; role: UserRole; display_name: string } | null;
    if (!user) throw new ActionError("That account no longer exists.", "conflict");
    if (user.role === role) return null;

    const team = check(
      await reader().from("vo_teams").select("id, name").eq("captain_user_id", userId).maybeSingle()
    ) as { id: string; name: string } | null;
    const losesTeam = role === "participant" && !!team;
    if (!confirm) {
      if (role === "admin") {
        throw new ActionError(`Make ${user.display_name} an admin? They'll be able to change everything, including your account.`, "needs_confirm");
      }
      if (losesTeam) {
        throw new ActionError(`${user.display_name} captains ${team.name}. Make them a player and take them off the team?`, "needs_confirm");
      }
      if (user.role === "admin") throw new ActionError(`Take admin away from ${user.display_name}?`, "needs_confirm");
    }

    const w = writer(actor, `Make ${user.display_name} ${role === "admin" ? "an admin" : `a ${ROLE_LABELS[role].toLowerCase()}`}`);
    if (losesTeam) check(await w.from("vo_teams").update({ captain_user_id: null }).eq("id", team.id));
    check(await w.from("users").update({ role }).eq("id", userId));
    return null;
  });
}
