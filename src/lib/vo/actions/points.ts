"use server";

// ============================================
// Server actions — the points ledger
// ============================================
// Admin-only. Entries are never deleted: a mistake is voided (it stays in the
// ledger, struck through, and stops counting) or edited, and either way the
// audit log keeps the before and after.

import { randomUUID } from "node:crypto";
import { ActionError, check, reader, requireAdmin, runAction, writer, type ActionResult } from "@/lib/vo/server";
import {
  MAX_AMOUNT,
  MAX_NOTE,
  resolveBatch,
  resolvePointsInput,
  type BatchItem,
  type PointsInput,
} from "@/lib/vo/points";
import { POINTS_BLOCKS, type PointsBlock, type VoEarner, type VoPointsEntry } from "@/lib/vo/types";

/**
 * Add one entry to each of `teamIds` — several at once for things like the
 * daily check-in, where every team that made it gets the same points.
 */
export async function addPoints(
  teamIds: string[],
  input: PointsInput & { matchId?: string | null }
): Promise<ActionResult<{ added: number }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const ids = [...new Set((teamIds ?? []).filter(Boolean))];
    if (ids.length === 0) throw new ActionError("Pick at least one team.");

    const db = reader();
    const [earners, teams] = await Promise.all([
      db.from("vo_earners").select("key, label, points, block, active").then(check),
      db.from("vo_teams").select("id").in("id", ids).then(check),
    ]);
    if ((teams ?? []).length !== ids.length) {
      throw new ActionError("One of those teams no longer exists.", "conflict");
    }

    const resolved = resolvePointsInput(input, (earners ?? []) as VoEarner[]);
    if (!resolved.ok) throw new ActionError(resolved.error);

    const { amount, block } = resolved.values;
    const batch_id = randomUUID();
    const rows = ids.map((team_id) => ({
      ...resolved.values,
      team_id,
      match_id: input.matchId || null,
      created_by: actor.userId,
      batch_id,
    }));

    // One insert, so several teams' entries land together or not at all.
    check(
      await writer(actor, `Add points ${amount > 0 ? "+" : ""}${amount} (${block}) to ${ids.length} team(s)`)
        .from("vo_points")
        .insert(rows)
    );
    return { added: rows.length };
  });
}

/**
 * Save a batch from the quick-entry grid: every team-and-earner cell that was
 * tapped becomes one entry. One insert, so the batch lands whole or not at all.
 */
export async function addPointsBatch(
  items: BatchItem[],
  note?: string | null
): Promise<ActionResult<{ added: number }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const db = reader();
    const teamIds = [...new Set((items ?? []).map((i) => i.teamId))];
    const [earners, teams] = await Promise.all([
      db.from("vo_earners").select("key, label, points, block, active").then(check),
      db.from("vo_teams").select("id").in("id", teamIds).then(check),
    ]);
    if ((teams ?? []).length !== teamIds.length) {
      throw new ActionError("One of those teams no longer exists.", "conflict");
    }

    const resolved = resolveBatch(items ?? [], (earners ?? []) as VoEarner[], note);
    if (!resolved.ok) throw new ActionError(resolved.error);

    const batch_id = randomUUID();
    check(
      await writer(actor, `Quick entry: ${resolved.rows.length} points entries`)
        .from("vo_points")
        .insert(resolved.rows.map((r) => ({ ...r, created_by: actor.userId, batch_id })))
    );
    return { added: resolved.rows.length };
  });
}

export interface PointsPatch {
  amount?: number;
  block?: PointsBlock;
  note?: string | null;
}

/**
 * Correct an entry's amount, block or note. The earner stays as it was: an
 * entry that was a match win stays labelled one, with the corrected number.
 */
export async function editPoints(entryId: string, patch: PointsPatch): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const clean: PointsPatch = {};

    if (patch.amount !== undefined) {
      if (!Number.isInteger(patch.amount) || patch.amount === 0 || Math.abs(patch.amount) > MAX_AMOUNT) {
        throw new ActionError(`Points must be a whole number from -${MAX_AMOUNT} to ${MAX_AMOUNT}, and not 0.`);
      }
      clean.amount = patch.amount;
    }
    if (patch.block !== undefined) {
      if (!POINTS_BLOCKS.some((b) => b.key === patch.block)) throw new ActionError("Unknown block.");
      clean.block = patch.block;
    }
    if (patch.note !== undefined) {
      const note = patch.note?.trim() || null;
      if (note && note.length > MAX_NOTE) throw new ActionError(`Keep the note to ${MAX_NOTE} characters.`);
      clean.note = note;
    }
    if (Object.keys(clean).length === 0) return null;

    const current = check(
      await reader().from("vo_points").select("*").eq("id", entryId).maybeSingle()
    ) as VoPointsEntry | null;
    if (!current) throw new ActionError("That entry no longer exists.", "conflict");
    if (!current.earner_key && clean.note === null) {
      throw new ActionError("A custom entry needs a note saying what it's for.");
    }

    check(await writer(actor, "Edit points entry").from("vo_points").update(clean).eq("id", entryId));
    return null;
  });
}

/** Void an entry (it stops counting but stays in the ledger), or restore it. */
export async function setPointsVoided(entryId: string, voided: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const res = check(
      await writer(actor, voided ? "Void points entry" : "Restore points entry")
        .from("vo_points")
        .update({
          voided: !!voided,
          voided_at: voided ? new Date().toISOString() : null,
          voided_by: voided ? actor.userId : null,
        })
        .eq("id", entryId)
        .select("id")
    );
    if (!res?.length) throw new ActionError("That entry no longer exists.", "conflict");
    return null;
  });
}

/**
 * Void every entry from one save, or restore them all. Entries already in the
 * target state are left as they are, so voiding a save keeps the original
 * stamp on entries that were already voided one by one.
 */
export async function setBatchVoided(
  batchId: string,
  voided: boolean
): Promise<ActionResult<{ changed: number }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    if (!batchId) throw new ActionError("That save has no batch to act on.");

    const res = check(
      await writer(actor, voided ? "Void a whole save" : "Restore a whole save")
        .from("vo_points")
        .update({
          voided: !!voided,
          voided_at: voided ? new Date().toISOString() : null,
          voided_by: voided ? actor.userId : null,
        })
        .eq("batch_id", batchId)
        .eq("voided", !voided)
        .select("id")
    );
    return { changed: res?.length ?? 0 };
  });
}

/** The most entries one reset may touch: far more than the event will have. */
const MAX_RESET = 5000;

/**
 * Void a set of entries at once: every live entry the ledger is showing, which
 * with no filters is a full reset to zero. Every entry voided here gets the
 * same timestamp, which is the handle `undoReset` uses to bring exactly these
 * back.
 */
export async function voidEntries(
  entryIds: string[]
): Promise<ActionResult<{ changed: number; stamp: string }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const ids = [...new Set((entryIds ?? []).filter(Boolean))];
    if (ids.length === 0) throw new ActionError("There's nothing to void.");
    if (ids.length > MAX_RESET) throw new ActionError("That's too many entries to void at once.");

    const stamp = new Date().toISOString();
    const res = check(
      await writer(actor, `Reset scores: void ${ids.length} entries`)
        .from("vo_points")
        .update({ voided: true, voided_at: stamp, voided_by: actor.userId })
        .in("id", ids)
        .eq("voided", false)
        .select("id")
    );
    return { changed: res?.length ?? 0, stamp };
  });
}

/** Undo a reset: restore exactly the entries `voidEntries` voided at `stamp`. */
export async function undoReset(stamp: string): Promise<ActionResult<{ changed: number }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    if (!stamp || Number.isNaN(Date.parse(stamp))) throw new ActionError("Nothing to undo.");
    const res = check(
      await writer(actor, "Undo score reset")
        .from("vo_points")
        .update({ voided: false, voided_at: null, voided_by: null })
        .eq("voided", true)
        .eq("voided_at", stamp)
        .select("id")
    );
    if (!res?.length) {
      throw new ActionError("Those entries have already been restored or changed since.", "conflict");
    }
    return { changed: res.length };
  });
}
