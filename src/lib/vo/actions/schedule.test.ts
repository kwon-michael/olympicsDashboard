// Pools and team managers, through the real server actions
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

import { setTeamManager, splitPools } from "@/lib/vo/actions/schedule";
import type { VoTeam } from "@/lib/vo/types";

const as = (id: string | null) => {
  fake().userId = id;
};
const teams = () => fake().rows<VoTeam>("vo_teams");
const team = (n: number, pool: "A" | "B" | null = null) => ({
  id: `t${n}`,
  name: `Team ${n}`,
  pool,
  sort_order: n,
  manager: null,
});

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

describe("the schedule actions", () => {
  it("lets only admins use them", async () => {
    as("pat");
    expect((await setTeamManager("t1", "Derek")).ok).toBe(false);
    expect((await splitPools()).ok).toBe(false);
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
});
