"use server";

// ============================================
// Server actions — the admins' PLAN tab
// ============================================
// Admin-only: who holds each duty, and the to-do list.

import { ActionError, check, reader, requireAdmin, runAction, writer, type ActionResult } from "@/lib/vo/server";
import type { AdminDuty, VoPlanTask } from "@/lib/vo/types";

const DUTIES: AdminDuty[] = ["logistics", "broadcast"];
const TASK_DUTIES: (VoPlanTask["duty"])[] = ["logistics", "broadcast", "both", null];
const DUTY_NAME: Record<AdminDuty, string> = { logistics: "Logistics", broadcast: "Broadcast + points" };

/** Give a duty to an admin, or to nobody (null). */
export async function setDutyHolder(duty: AdminDuty, userId: string | null): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    if (!DUTIES.includes(duty)) throw new ActionError("That isn't a duty.");
    let name = "nobody";
    if (userId) {
      const user = check(await reader().from("users").select("id, role, display_name").eq("id", userId).maybeSingle()) as
        | { id: string; role: string; display_name: string }
        | null;
      if (!user) throw new ActionError("That account no longer exists.", "conflict");
      if (user.role !== "admin") throw new ActionError(`${user.display_name} isn't an admin. Make them one on USERS first.`);
      name = user.display_name;
    }
    check(
      await writer(actor, `${DUTY_NAME[duty]}: ${name}`)
        .from("vo_admin_duties")
        .upsert({ duty, user_id: userId || null, updated_at: new Date().toISOString() }, { onConflict: "duty" })
    );
    return null;
  });
}

function cleanTitle(title: string): string {
  const t = String(title ?? "").trim();
  if (!t) throw new ActionError("Give the task a name.");
  if (t.length > 200) throw new ActionError("Keep it to 200 characters.");
  return t;
}

function cleanDue(due: string | null | undefined): string | null {
  const d = String(due ?? "").trim().toUpperCase();
  if (d.length > 30) throw new ActionError("Keep the day to 30 characters.");
  return d || null;
}

function cleanDuty(duty: VoPlanTask["duty"] | undefined): VoPlanTask["duty"] {
  const d = duty ?? null;
  if (!TASK_DUTIES.includes(d)) throw new ActionError("That isn't a duty.");
  return d;
}

export async function addPlanTask(input: { title: string; duty?: VoPlanTask["duty"]; due?: string | null }): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const title = cleanTitle(input.title);
    const last = check(
      await reader().from("vo_plan_tasks").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle()
    ) as { sort_order: number } | null;
    check(
      await writer(actor, `Add task: ${title}`)
        .from("vo_plan_tasks")
        .insert({
          title,
          duty: cleanDuty(input.duty),
          due: cleanDue(input.due),
          done: false,
          sort_order: (last?.sort_order ?? 0) + 10,
        })
    );
    return null;
  });
}

export async function updatePlanTask(
  taskId: string,
  patch: { title?: string; duty?: VoPlanTask["duty"]; due?: string | null }
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const task = await findTask(taskId);
    const clean: Partial<VoPlanTask> = {};
    if (patch.title !== undefined) clean.title = cleanTitle(patch.title);
    if (patch.duty !== undefined) clean.duty = cleanDuty(patch.duty);
    if (patch.due !== undefined) clean.due = cleanDue(patch.due);
    check(await writer(actor, `Edit task: ${task.title}`).from("vo_plan_tasks").update(clean).eq("id", taskId));
    return null;
  });
}

/** Tick a task off (remembering who), or untick it. */
export async function setPlanTaskDone(taskId: string, done: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const task = await findTask(taskId);
    check(
      await writer(actor, `${done ? "Done" : "Not done"}: ${task.title}`)
        .from("vo_plan_tasks")
        .update(
          done
            ? { done: true, done_by: actor.userId, done_by_name: actor.name, done_at: new Date().toISOString() }
            : { done: false, done_by: null, done_by_name: null, done_at: null }
        )
        .eq("id", taskId)
    );
    return null;
  });
}

export async function removePlanTask(taskId: string): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const task = check(await reader().from("vo_plan_tasks").select("*").eq("id", taskId).maybeSingle()) as VoPlanTask | null;
    if (!task) return null;
    check(await writer(actor, `Remove task: ${task.title}`).from("vo_plan_tasks").delete().eq("id", taskId));
    return null;
  });
}

async function findTask(taskId: string): Promise<VoPlanTask> {
  const task = check(await reader().from("vo_plan_tasks").select("*").eq("id", taskId).maybeSingle()) as VoPlanTask | null;
  if (!task) throw new ActionError("That task no longer exists.", "conflict");
  return task;
}
