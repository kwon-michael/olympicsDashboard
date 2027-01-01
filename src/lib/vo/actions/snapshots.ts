"use server";

// ============================================
// Server actions — save points (the RESET tab)
// ============================================
// Admin-only. A save point is a copy of the whole event: teams, matches,
// drafts, points, runs, Kahoot, to-dos, settings and roles. Restoring one puts
// all of that back, after saving the current state as an undo point. The work
// happens in the database (migrate_snapshots.sql), in one transaction.

import { ActionError, check, reader, requireAdmin, runAction, writer, type ActionResult } from "@/lib/vo/server";

function cleanLabel(label: string): string {
  const l = String(label ?? "").trim().slice(0, 80);
  return l || "Save point";
}

async function findSnapshot(id: string): Promise<{ id: string; label: string }> {
  const snap = check(await reader().from("vo_snapshots").select("id, label").eq("id", id).maybeSingle()) as {
    id: string;
    label: string;
  } | null;
  if (!snap) throw new ActionError("That save point no longer exists.", "conflict");
  return snap;
}

/** Save the event as it is now. */
export async function saveSnapshot(label: string): Promise<ActionResult<string>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const name = cleanLabel(label);
    const id = check(
      await writer(actor, `Save point: ${name}`).rpc("vo_take_snapshot", { p_label: name, p_kind: "save", p_actor: actor.userId })
    ) as string;
    return id;
  });
}

/** Put the event back to a save point. Returns the undo point's id. */
export async function restoreSnapshot(id: string, confirm = false): Promise<ActionResult<string>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const snap = await findSnapshot(id);
    if (!confirm) {
      throw new ActionError(
        `Put everything back to "${snap.label}"? Teams, matches, points, runs, Kahoot, to-dos and roles all change. You can undo it.`,
        "needs_confirm"
      );
    }
    return check(
      await writer(actor, `Restored save point: ${snap.label}`).rpc("vo_restore_snapshot", { p_id: id, p_actor: actor.userId })
    ) as string;
  });
}

/** Delete a save point. */
export async function deleteSnapshot(id: string, confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const snap = await findSnapshot(id);
    if (!confirm) throw new ActionError(`Delete the save point "${snap.label}"? This can't be undone.`, "needs_confirm");
    check(await writer(actor, `Deleted save point: ${snap.label}`).rpc("vo_delete_snapshot", { p_id: id, p_actor: actor.userId }));
    return null;
  });
}
