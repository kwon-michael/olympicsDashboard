// The week's schedule and team managers, through the real server actions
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

import { createWeek, setTeamManager, splitPools } from "@/lib/vo/actions/schedule";
import { planWeek, samePair } from "@/lib/vo/schedule";
import type { VoMatch, VoTeam } from "@/lib/vo/types";

const as = (id: string | null) => {
  fake().userId = id;
};
const teams = () => fake().rows<VoTeam>("vo_teams");
const matches = () => fake().rows<VoMatch>("vo_matches");
const team = (n: number, pool: "A" | "B" | null = null) => ({
  id: `t${n}`,
  name: `Team ${n}`,
  pool,
  sort_order: n,
  manager: null,
});
const starts = [
  { block: "block1" as const, round: 1, scheduledAt: "2027-01-05T00:30:00.000Z" },
  { block: "block2" as const, round: 2, scheduledAt: "2027-01-08T02:00:00.000Z" },
];

beforeEach(() => {
  const db = new FakeDb();
  holder.db = db;
  db.tables = {
    users: [
      { id: "admin", role: "admin", display_name: "Admin" },
      { id: "pat", role: "participant", display_name: "Pat" },
    ],
    vo_teams: [1, 2, 3, 4, 5, 6].map((n) => team(n)),
    vo_matches: [],
  };
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://fake.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake");
  as("admin");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("planWeek", () => {
  const A = ["a1", "a2", "a3"];
  const B = ["b1", "b2", "b3"];
  const plan = planWeek(A, B);

  it("has every pool pairing once in Block 1, one match per pool per round", () => {
    const b1 = plan.filter((m) => m.block === "block1");
    expect(b1).toHaveLength(6);
    for (const pool of [A, B]) {
      for (const [x, y] of [[0, 1], [1, 2], [0, 2]]) {
        expect(b1.filter((m) => samePair(m, { teamAId: pool[x], teamBId: pool[y] }))).toHaveLength(1);
      }
    }
    for (const r of [1, 2, 3]) expect(b1.filter((m) => m.round === r)).toHaveLength(2);
  });

  it("gives every team 2 different cross-pool opponents in Block 2, once a round", () => {
    const b2 = plan.filter((m) => m.block === "block2");
    expect(b2).toHaveLength(6);
    for (const t of [...A, ...B]) {
      const mine = b2.filter((m) => m.teamAId === t || m.teamBId === t);
      expect(mine.map((m) => m.round).sort()).toEqual([1, 2]);
      const opp = mine.map((m) => (m.teamAId === t ? m.teamBId : m.teamAId));
      expect(new Set(opp).size).toBe(2);
      expect(opp.every((o) => A.includes(t) !== A.includes(o))).toBe(true);
    }
  });

  it("refuses pools that aren't 3 and 3", () => {
    expect(() => planWeek(["a1", "a2"], B)).toThrow();
  });
});

describe("the schedule actions", () => {
  it("lets only admins use them", async () => {
    as("pat");
    expect((await setTeamManager("t1", "Derek")).ok).toBe(false);
    expect((await splitPools()).ok).toBe(false);
    expect((await createWeek(starts)).ok).toBe(false);
    expect(matches()).toHaveLength(0);
  });

  it("sets and clears a team's manager", async () => {
    expect((await setTeamManager("t1", "  Derek ")).ok).toBe(true);
    expect(teams().find((t) => t.id === "t1")!.manager).toBe("Derek");
    expect((await setTeamManager("t1", "")).ok).toBe(true);
    expect(teams().find((t) => t.id === "t1")!.manager).toBe(null);
  });

  it("splits teams 1-3 into Pool A and 4-6 into Pool B, asking before it moves anyone", async () => {
    expect((await splitPools()).ok).toBe(true);
    expect(teams().map((t) => t.pool)).toEqual(["A", "A", "A", "B", "B", "B"]);
    fake().tables.vo_teams[0].pool = "B";
    const asked = await splitPools();
    expect(asked.ok).toBe(false);
    expect(await splitPools(true)).toMatchObject({ ok: true });
    expect(teams()[0].pool).toBe("A");
  });

  it("needs both pools full before creating the week", async () => {
    const res = await createWeek(starts);
    expect(res.ok).toBe(false);
    expect(matches()).toHaveLength(0);
  });

  it("creates all 12 matches with their round times, and skips them the second time", async () => {
    await splitPools();
    const first = await createWeek(starts);
    expect(first).toMatchObject({ ok: true, data: { created: 12, skipped: 0 } });
    expect(matches()).toHaveLength(12);
    const r1 = matches().filter((m) => m.block === "block1" && m.round === 1);
    expect(r1.every((m) => m.scheduled_at === "2027-01-05T00:30:00.000Z")).toBe(true);
    expect(matches().filter((m) => m.block === "block1" && m.round === 2).every((m) => m.scheduled_at === null)).toBe(
      true
    );
    const again = await createWeek(starts);
    expect(again).toMatchObject({ ok: true, data: { created: 0, skipped: 12 } });
    expect(matches()).toHaveLength(12);
  });
});
