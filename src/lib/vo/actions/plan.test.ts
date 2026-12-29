// The PLAN tab: admin duties, the to-do list, and calling duel winners,
// through the real server actions against an in-memory database.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb } from "@/lib/vo/testing/fake-db";

const holder = vi.hoisted(() => ({ db: null as unknown }));
const fake = () => holder.db as FakeDb;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake().client() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, _key: string, options: { global: { headers: Record<string, string> } }) =>
    fake().client(options.global.headers),
}));

import { addPlanTask, removePlanTask, setDutyHolder, setPlanTaskDone, updatePlanTask } from "@/lib/vo/actions/plan";
import { declareDuelWinner } from "@/lib/vo/actions/matches";
import { readResult } from "@/lib/vo/results";
import type { VoAdminDuty, VoMatch, VoPlanTask } from "@/lib/vo/types";

const as = (id: string | null) => {
  fake().userId = id;
};
const duties = () => fake().rows<VoAdminDuty>("vo_admin_duties");
const tasks = () => fake().rows<VoPlanTask>("vo_plan_tasks");
const duel = () => fake().rows<VoMatch>("vo_matches")[0];
const earner = (key: string, points: number) => ({ key, label: key, points, block: "duel", active: true });

beforeEach(() => {
  const db = new FakeDb();
  holder.db = db;
  db.tables = {
    users: [
      { id: "derek", role: "admin", display_name: "Derek" },
      { id: "cat", role: "admin", display_name: "Cat" },
      { id: "pat", role: "participant", display_name: "Pat" },
    ],
    vo_admin_duties: [
      { duty: "logistics", user_id: null },
      { duty: "broadcast", user_id: null },
    ],
    vo_plan_tasks: [],
    vo_teams: [
      { id: "A", name: "Team 1" },
      { id: "B", name: "Team 2" },
    ],
    vo_matches: [
      { id: "m1", block: "duel", round: 1, team_a_id: "A", team_b_id: "B", status: "ready", result: {} },
    ],
    vo_drafts: [],
    vo_points: [],
    vo_games: [],
    vo_earners: [earner("duel_win", 3), earner("duel_series_win", 6), earner("duel_sweep", 2)],
  };
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://fake.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake");
  as("derek");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("admin duties", () => {
  it("go to admins only, and only admins can hand them out", async () => {
    as("pat");
    expect((await setDutyHolder("logistics", "pat")).ok).toBe(false);
    as("derek");
    expect((await setDutyHolder("logistics", "pat")).ok).toBe(false);
    expect((await setDutyHolder("logistics", "derek")).ok).toBe(true);
    expect((await setDutyHolder("broadcast", "cat")).ok).toBe(true);
    expect(duties().find((d) => d.duty === "logistics")!.user_id).toBe("derek");
    expect(duties().find((d) => d.duty === "broadcast")!.user_id).toBe("cat");
    expect((await setDutyHolder("broadcast", null)).ok).toBe(true);
    expect(duties().find((d) => d.duty === "broadcast")!.user_id).toBe(null);
  });
});

describe("the to-do list", () => {
  it("adds, edits, ticks off (remembering who), and removes tasks", async () => {
    expect((await addPlanTask({ title: "  Book the Discord  ", duty: "logistics", due: "sun 3" })).ok).toBe(true);
    const t = tasks()[0];
    expect(t).toMatchObject({ title: "Book the Discord", duty: "logistics", due: "SUN 3", done: false });
    expect((await addPlanTask({ title: "" })).ok).toBe(false);

    expect((await updatePlanTask(t.id, { duty: "both" })).ok).toBe(true);
    as("cat");
    expect((await setPlanTaskDone(t.id, true)).ok).toBe(true);
    expect(tasks()[0]).toMatchObject({ done: true, done_by: "cat", done_by_name: "Cat", duty: "both" });
    expect((await setPlanTaskDone(t.id, false)).ok).toBe(true);
    expect(tasks()[0]).toMatchObject({ done: false, done_by_name: null });

    as("pat");
    expect((await removePlanTask(t.id)).ok).toBe(false);
    as("derek");
    expect((await removePlanTask(t.id)).ok).toBe(true);
    expect(tasks()).toHaveLength(0);
  });
});

describe("calling duel winners", () => {
  it("takes games in any order, remembers who called each, and scores once all five are in", async () => {
    expect((await declareDuelWinner("m1", 2, "A")).ok).toBe(true);
    as("cat");
    expect((await declareDuelWinner("m1", 0, "B")).ok).toBe(true);
    let r = readResult(duel().result);
    expect(r.games).toEqual(["B", null, "A"]);
    expect(r.calls?.map((c) => c?.name ?? null)).toEqual(["Cat", null, "Derek"]);
    expect(fake().rows("vo_points")).toHaveLength(0);
    expect(duel().status).toBe("live");

    await declareDuelWinner("m1", 1, "A");
    await declareDuelWinner("m1", 3, "A");
    expect((await declareDuelWinner("m1", 4, "B")).ok).toBe(true);
    r = readResult(duel().result);
    expect(duel()).toMatchObject({ status: "final", winner_team_id: "A", score_a: 3, score_b: 2 });
    expect(r.calls?.every(Boolean)).toBe(true);
    // 5 duel wins of +3, and the series to A.
    const points = fake().rows<{ team_id: string; amount: number; voided?: boolean }>("vo_points");
    expect(points.filter((p) => p.team_id === "A").reduce((s, p) => s + p.amount, 0)).toBe(3 * 3 + 6);
    expect(points.filter((p) => p.team_id === "B").reduce((s, p) => s + p.amount, 0)).toBe(2 * 3);
  });

  it("asks before changing a call once the points are in, and keeps the others' callers", async () => {
    for (const [i, w] of ["A", "A", "A", "B", "B"].entries()) await declareDuelWinner("m1", i, w);
    as("cat");
    const asked = await declareDuelWinner("m1", 4, "A");
    expect(asked).toMatchObject({ ok: false, code: "needs_confirm" });
    expect((await declareDuelWinner("m1", 4, "A", true)).ok).toBe(true);
    const r = readResult(duel().result);
    expect(r.calls?.map((c) => c!.name)).toEqual(["Derek", "Derek", "Derek", "Derek", "Cat"]);
  });

  it("refuses non-admins, non-duels and games out of range", async () => {
    as("pat");
    expect((await declareDuelWinner("m1", 0, "A")).ok).toBe(false);
    as("derek");
    expect((await declareDuelWinner("m1", 5, "A")).ok).toBe(false);
    expect((await declareDuelWinner("m1", 0, "someone")).ok).toBe(false);
    expect(readResult(duel().result).games ?? []).toEqual([]);
  });
});
