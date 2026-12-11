"use server";

// ============================================
// Server actions — the free spinner, and the server's clock
// ============================================
// Draft spins live with the draft (actions/drafts.ts). This is the admin's
// spinner for anything else: who goes first, a tiebreak, a random game for a
// show. Same rules: the server picks, every screen animates to it.

import { randomBytes, randomInt } from "node:crypto";
import { ActionError, check, requireAdmin, runAction, writer, type ActionResult } from "@/lib/vo/server";
import { MAX_SPIN_OPTIONS, SPIN_DURATION_MS, SPIN_LEAD_MS } from "@/lib/vo/spin";


export async function adhocSpin(labels: string[]): Promise<ActionResult<{ spinId: string }>> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const clean = (labels ?? []).map((l) => String(l).trim().slice(0, 40)).filter(Boolean);
    if (clean.length < 2) throw new ActionError("It needs at least two options.");
    if (clean.length > MAX_SPIN_OPTIONS) throw new ActionError(`Keep it to ${MAX_SPIN_OPTIONS} options.`);

    const spin = check(
      await writer(actor, `Unbox (${clean.length} options)`)
        .from("vo_spins")
        .insert({
          purpose: "adhoc",
          options: clean.map((label, i) => ({ id: String(i), label })),
          result_index: randomInt(clean.length),
          nonce: randomBytes(8).toString("hex"),
          started_at: new Date(Date.now() + SPIN_LEAD_MS).toISOString(),
          duration_ms: SPIN_DURATION_MS,
          triggered_by: actor.userId,
        })
        .select("id")
        .single()
    ) as { id: string };
    return { spinId: spin.id };
  });
}

/** The server's clock, for screens to correct their own against. */
export async function serverNow(): Promise<number> {
  return Date.now();
}
