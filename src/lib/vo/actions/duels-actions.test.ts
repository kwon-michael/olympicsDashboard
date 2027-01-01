// The duel draw and squad-match buttons, through the real server actions
// against an in-memory database. Cancelled matches are history: they must
// never block redoing the draw or making the squad matches.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb } from "@/lib/vo/testing/fake-db";

const holder = vi.hoisted(() => ({ db: null as unknown }));
const fake = () => holder.db as FakeDb;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake().client() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, _key: string, options: { global: { headers: Record<string, string> } }) =>
    fake().client(options.global.headers),
}));

import { createBlock2, resetDraw } from "@/lib/vo/actions/duels";
import type { VoMatch } from "@/lib/vo/types";

const team = (id: string, pool: "A" | "B", sort_order: number) => ({ id, name: `Team ${id}`, pool, sort_order });
const match = (id: string, block: string, a: string, b: string, status = "scheduled") => ({
  id,
  block,
  round: 1,
  team_a_id: a,
  team_b_id: b,
  status,
  result: {},
});
const live = (block: string) => fake().rows<VoMatch>("vo_matches").filter((m) => m.block === block && m.status !== "cancelled");

beforeEach(() => {
  const db = new FakeDb();
  holder.db = db;
  db.tables = {
    users: [{ id: "derek", role: "admin", display_name: "Derek" }],
    vo_teams: [team("1", "A", 1), team("2", "A", 2), team("3", "A", 3), team("4", "B", 4), team("5", "B", 5), team("6", "B", 6)],
    vo_matches: [
      // The draw: 1v4, 2v6, 3v5.
      match("d1", "duel", "1", "4"),
      match("d2", "duel", "2", "6"),
      match("d3", "duel", "3", "5"),
      // An old draw and squad match that were cancelled, with drafts left on them.
      match("old-duel", "duel", "3", "6", "cancelled"),
      match("old-squad", "block2", "1", "2", "cancelled"),
    ],
    vo_drafts: [
      { id: "x1", match_id: "old-duel", status: "pending" },
      { id: "x2", match_id: "old-squad", status: "locked" },
    ],
    vo_spins: [],
  };
  db.userId = "derek";
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://fake.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("creating the squad matches", () => {
  it("isn't blocked by a cancelled squad match with a draft, and leaves it alone", async () => {
    const r = await createBlock2([]);
    expect(r).toEqual({ ok: true, data: { created: 6 } });
    expect(live("block2")).toHaveLength(6);
    expect(fake().rows<VoMatch>("vo_matches").find((m) => m.id === "old-squad")?.status).toBe("cancelled");
    expect(fake().rows("vo_drafts")).toHaveLength(2);
  });

  it("gives each team the two other-pool teams it didn't duel", async () => {
    await createBlock2([]);
    const pairs = live("block2").map((m) => [m.team_a_id, m.team_b_id].sort().join("v")).sort();
    expect(pairs).toEqual(["1v5", "1v6", "2v4", "2v5", "3v4", "3v6"]);
  });

  it("still refuses to replace a squad match that has started", async () => {
    await createBlock2([]);
    const first = live("block2")[0];
    fake().rows("vo_drafts").push({ id: "x3", match_id: first.id, status: "pending" });
    const r = await createBlock2([], true);
    expect(r.ok).toBe(false);
  });
});

describe("resetting the draw", () => {
  it("isn't blocked by a cancelled duel with a draft", async () => {
    const ask = await resetDraw();
    expect(!ask.ok && ask.code).toBe("needs_confirm");
    expect((await resetDraw(true)).ok).toBe(true);
    expect(live("duel")).toHaveLength(0);
    expect(fake().rows<VoMatch>("vo_matches").find((m) => m.id === "old-duel")?.status).toBe("cancelled");
  });
});
