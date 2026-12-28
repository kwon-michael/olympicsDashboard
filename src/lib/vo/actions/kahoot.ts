"use server";

// ============================================
// The Kahoot: scores, accounts and opt-outs, for picking captains
// ============================================
// Admins only. Captains are the top 6 of Torch Run plus Kahoot, but nobody is
// made captain here: an admin still picks them by hand on the USERS tab.

import {
  ActionError,
  check,
  reader,
  requireAdmin,
  runAction,
  writer,
  type ActionResult,
} from "@/lib/vo/server";
import type { VoKahoot } from "@/lib/vo/types";

/** More than any Kahoot could give: anything higher is a typo. */
const MAX_SCORE = 10_000_000;
const MAX_NAME = 40;

async function entry(id: string): Promise<VoKahoot> {
  const row = check(await reader().from("vo_kahoot").select("*").eq("id", id).maybeSingle()) as VoKahoot | null;
  if (!row) throw new ActionError("That player is no longer on the list.", "conflict");
  return row;
}

/** Enters or clears (null) a player's Kahoot score. */
export async function setKahootScore(id: string, score: number | null): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    if (score !== null && (!Number.isInteger(score) || score < 0 || score > MAX_SCORE)) {
      throw new ActionError("A Kahoot score is a whole number, 0 or more.");
    }
    const row = await entry(id);
    check(
      await writer(actor, score === null ? `Clear Kahoot score: ${row.name}` : `Kahoot score: ${row.name}, ${score}`)
        .from("vo_kahoot")
        .update({ score })
        .eq("id", id)
    );
    return null;
  });
}

/** Links a name to its account (null to unlink), so their Torch Run best counts. */
export async function linkKahoot(id: string, userId: string | null): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const row = await entry(id);
    let label = `Unlink Kahoot player: ${row.name}`;
    if (userId) {
      const account = check(await reader().from("users").select("id, display_name").eq("id", userId).maybeSingle()) as {
        id: string;
        display_name: string | null;
      } | null;
      if (!account) throw new ActionError("That account no longer exists.", "conflict");
      const taken = check(await reader().from("vo_kahoot").select("id, name").eq("user_id", userId).maybeSingle()) as Pick<
        VoKahoot,
        "id" | "name"
      > | null;
      if (taken && taken.id !== id) throw new ActionError(`That account is already linked to ${taken.name}.`);
      label = `Link Kahoot player: ${row.name} to ${account.display_name ?? "an account"}`;
    }
    check(await writer(actor, label).from("vo_kahoot").update({ user_id: userId }).eq("id", id));
    return null;
  });
}

/** Marks a player as not wanting to be captain, or back in the running. */
export async function setKahootOptOut(id: string, optedOut: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const row = await entry(id);
    check(
      await writer(actor, `${optedOut ? "Opt out of captain" : "Back in the running for captain"}: ${row.name}`)
        .from("vo_kahoot")
        .update({ opted_out: !!optedOut })
        .eq("id", id)
    );
    return null;
  });
}

/** Adds a name to the list. */
export async function addKahootPlayer(name: string): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const clean = name.trim().replace(/\s+/g, " ");
    if (!clean || clean.length > MAX_NAME) throw new ActionError(`A name is 1 to ${MAX_NAME} characters.`);
    const all = check(await reader().from("vo_kahoot").select("name, sort_order")) as Pick<VoKahoot, "name" | "sort_order">[];
    if (all.some((e) => e.name.toLowerCase() === clean.toLowerCase())) {
      throw new ActionError(`${clean} is already on the list. Add a last initial to tell them apart.`);
    }
    const last = all.reduce((m, e) => Math.max(m, e.sort_order), 0);
    check(await writer(actor, `Add Kahoot player: ${clean}`).from("vo_kahoot").insert({ name: clean, sort_order: last + 1 }));
    return null;
  });
}

/** Takes a name off the list, score and all. Asks first if they have a score. */
export async function removeKahootPlayer(id: string, confirm = false): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const row = await entry(id);
    if (row.score !== null && !confirm) {
      throw new ActionError(`Take ${row.name} off the list? Their Kahoot score of ${row.score} goes too.`, "needs_confirm");
    }
    check(await writer(actor, `Remove Kahoot player: ${row.name}`).from("vo_kahoot").delete().eq("id", id));
    return null;
  });
}
