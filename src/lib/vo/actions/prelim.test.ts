// Torch Run's scores and the USERS tab, through the real server actions
// against an in-memory database.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb } from "@/lib/vo/testing/fake-db";

const holder = vi.hoisted(() => ({ db: null as unknown }));
const fake = () => holder.db as FakeDb;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake().client() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, _key: string, options: { global: { headers: Record<string, string> } }) =>
    fake().client(options.global.headers),
}));

import { play } from "@/lib/torch/bot";
import { TICK_HZ, scoreOf } from "@/lib/torch/engine";
import {
  beginRun,
  finishRun,
  removeRuns,
  requestRun,
  restoreRuns,
  setPrelimWindow,
  setRunRemoved,
  setTorchHidden,
} from "@/lib/vo/actions/prelim";
import { setUserRole } from "@/lib/vo/actions/users";
import { prelimState, rankPrelim, type PrelimBest } from "@/lib/vo/prelim";
import type { VoPrelimRun } from "@/lib/vo/types";

const as = (id: string | null) => {
  fake().userId = id;
};
const runs = () => fake().rows<VoPrelimRun>("vo_prelim_runs");
const roleOf = (id: string) => fake().rows("users").find((u) => u.id === id)!.role;
const settings = () => fake().rows("vo_settings")[0];
const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

async function ok<T>(p: Promise<{ ok: true; data: T } | { ok: false; error: string }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

/** Deals a course and works out a shaky run on it: the presses, and its score. */
async function deal() {
  const dealt = await ok(requestRun());
  if (!dealt) throw new Error("scores aren't open");
  let n = dealt.seed;
  const { run, inputs } = play(dealt.seed, 300, () => ((n = (n * 48271) % 2147483647) % 25) - 12);
  return { runId: dealt.runId, inputs, score: scoreOf(run), ms: (run.tick / TICK_HZ) * 1000 };
}

beforeEach(() => {
  const db = new FakeDb();
  holder.db = db;
  db.tables = {
    users: [
      { id: "admin", role: "admin", display_name: "Admin" },
      { id: "admin2", role: "admin", display_name: "Admin Two" },
      { id: "pat", role: "participant", display_name: "Pat" },
      { id: "sam", role: "captain", display_name: "Sam" },
    ],
    vo_teams: [{ id: "t1", name: "Team 1", captain_user_id: "sam" }],
    vo_settings: [{ id: 1 }],
  };
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://fake.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-28T20:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("a Torch Run score", () => {
  it("is worked out by the server from the button presses", async () => {
    as("pat");
    const run = await deal();
    await ok(beginRun(run.runId));
    wait(run.ms + 400);
    expect(await ok(finishRun(run.runId, run.inputs))).toEqual({ score: run.score, best: run.score, newBest: true });
    expect(runs()[0]).toMatchObject({ user_id: "pat", player_name: "Pat", score: run.score, flagged: false });
  });

  it("keeps the best of several", async () => {
    runs().push({ id: "old", user_id: "pat", score: 99_999, removed: false, started_at: "x", finished_at: "x" } as VoPrelimRun);
    as("pat");
    const run = await deal();
    await ok(beginRun(run.runId));
    wait(run.ms);
    expect(await ok(finishRun(run.runId, run.inputs))).toEqual({ score: run.score, best: 99_999, newBest: false });
  });

  it("can't be saved twice, for someone else, or signed out", async () => {
    as("pat");
    const run = await deal();
    await ok(beginRun(run.runId));
    wait(run.ms);
    as("sam");
    expect((await finishRun(run.runId, run.inputs)).ok).toBe(false);
    as(null);
    expect((await finishRun(run.runId, run.inputs)).ok).toBe(false);
    expect((await requestRun()).ok).toBe(false);
    as("pat");
    const both = await Promise.all([finishRun(run.runId, run.inputs), finishRun(run.runId, run.inputs)]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
  });

  it("is refused if it came in faster than it could be played, and marked if much slower", async () => {
    as("pat");
    const run = await deal();
    await ok(beginRun(run.runId));
    wait(run.ms - 4_000);
    expect((await finishRun(run.runId, run.inputs)).ok).toBe(false);
    wait(30_000);
    await ok(finishRun(run.runId, run.inputs));
    expect(runs()[0].flagged).toBe(true);
  });

  it("deals the same course again until it's been run", async () => {
    as("pat");
    const a = await ok(requestRun());
    expect(await ok(requestRun())).toEqual(a);
    await ok(beginRun(a!.runId));
    expect((await ok(requestRun()))!.runId).not.toBe(a!.runId);
  });
});

describe("the cutoff", () => {
  it("counts a run started in time, and none started after", async () => {
    as("admin");
    await ok(setPrelimWindow(null, "2026-12-28T20:01:00Z"));
    as("pat");
    const run = await deal();
    wait(59_000);
    await ok(beginRun(run.runId));
    const late = await ok(requestRun());
    wait(run.ms + 1_500);
    await ok(finishRun(run.runId, run.inputs));

    expect(await ok(requestRun())).toBeNull();
    await ok(beginRun(late!.runId));
    wait(60_000);
    expect((await finishRun(late!.runId, [])).ok).toBe(false);
  });

  it("picks nobody", async () => {
    as("pat");
    const run = await deal();
    await ok(beginRun(run.runId));
    wait(run.ms);
    await ok(finishRun(run.runId, run.inputs));
    as("admin");
    await ok(setPrelimWindow(null, "2026-12-28T20:00:01Z"));
    as("pat");
    await ok(requestRun());
    expect(roleOf("pat")).toBe("participant");
  });

  it("is an admin's to set, and has to make sense", async () => {
    as("pat");
    expect((await setPrelimWindow(null, null)).ok).toBe(false);
    as("admin");
    expect((await setPrelimWindow("2026-12-30T00:00:00Z", "2026-12-29T00:00:00Z")).ok).toBe(false);
    expect((await setPrelimWindow("whenever", null)).ok).toBe(false);
    await ok(setPrelimWindow("2026-12-29T00:00:00Z", "2026-12-30T00:00:00Z"));
    const at = (t: string) => prelimState(settings(), Date.parse(t));
    expect([at("2026-12-28T23:59:59Z"), at("2026-12-29T00:00:00Z"), at("2026-12-30T00:00:00Z")]).toEqual(["soon", "open", "closed"]);
  });
});

describe("hiding Torch Run", () => {
  it("shuts players out until an admin shows it again, but never admins", async () => {
    as("pat");
    expect((await setTorchHidden(true)).ok).toBe(false);
    as("admin");
    expect((await setTorchHidden(true)).ok).toBe(true);
    expect(settings().torch_hidden).toBe(true);
    expect((await deal()).score).toBeGreaterThan(0);
    as("pat");
    expect((await requestRun()).ok).toBe(false);
    as("admin");
    await ok(setTorchHidden(false));
    as("pat");
    const run = await deal();
    expect(run.score).toBeGreaterThan(0);
  });
});

describe("the leaderboard", () => {
  it("ranks best first; level scores share a rank, earliest on top", () => {
    const row = (id: string, score: number, finished_at: string) => ({ id, score, finished_at }) as PrelimBest;
    const ranked = rankPrelim([row("a", 50, "2026-12-28"), row("b", 90, "2026-12-29"), row("c", 90, "2026-12-28"), row("d", 10, "2026-12-28")]);
    expect(ranked.map((r) => [r.id, r.rank])).toEqual([["c", 1], ["b", 1], ["a", 3], ["d", 4]]);
  });

  it("lets only an admin take a score down", async () => {
    runs().push({ id: "r1", player_name: "Pat", score: 9 } as VoPrelimRun);
    as("pat");
    expect((await setRunRemoved("r1", true)).ok).toBe(false);
    as("admin");
    await ok(setRunRemoved("r1", true));
    expect(runs()[0].removed).toBe(true);
  });
});

describe("clearing runs", () => {
  const run = (id: string, user_id: string, finished = true, removed = false) =>
    ({ id, user_id, player_name: user_id, score: 5, finished_at: finished ? "2026-12-28" : null, removed }) as VoPrelimRun;

  it("takes every finished run down, or one player's, and puts them back", async () => {
    runs().push(run("a1", "pat"), run("a2", "pat"), run("b1", "sam"), run("b2", "sam", false));
    as("pat");
    expect((await removeRuns(null)).ok).toBe(false);

    as("admin");
    expect(await ok(removeRuns("pat"))).toEqual({ changed: 2 });
    expect(runs().filter((r) => r.removed).map((r) => r.id)).toEqual(["a1", "a2"]);

    expect(await ok(removeRuns(null))).toEqual({ changed: 1 });
    // A run still being played is left alone.
    expect(runs().find((r) => r.id === "b2")!.removed).toBe(false);

    expect(await ok(restoreRuns(null))).toEqual({ changed: 3 });
    expect(runs().some((r) => r.removed)).toBe(false);
  });
});

describe("roles", () => {
  it("are changed by admins only, and never your own", async () => {
    for (const who of ["pat", "sam", null]) {
      as(who);
      expect((await setUserRole("pat", "admin", true)).ok).toBe(false);
    }
    as("admin");
    expect((await setUserRole("admin", "participant", true)).ok).toBe(false);
    await ok(setUserRole("pat", "captain"));
    expect(roleOf("pat")).toBe("captain");
  });

  it("asks before making or unmaking an admin", async () => {
    as("admin");
    expect(await setUserRole("pat", "admin")).toMatchObject({ code: "needs_confirm" });
    expect(await setUserRole("admin2", "captain")).toMatchObject({ code: "needs_confirm" });
    expect(roleOf("pat")).toBe("participant");
    await ok(setUserRole("pat", "admin", true));
    expect(roleOf("pat")).toBe("admin");
  });

  it("takes a captain off their team when they go back to being a player", async () => {
    as("admin");
    expect(await setUserRole("sam", "participant")).toMatchObject({ code: "needs_confirm" });
    await ok(setUserRole("sam", "participant", true));
    expect(fake().rows("vo_teams")[0].captain_user_id).toBeNull();
    expect((await setUserRole("pat", "boss" as never, true)).ok).toBe(false);
  });
});
