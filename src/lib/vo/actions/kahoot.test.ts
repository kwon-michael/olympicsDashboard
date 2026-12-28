// The Kahoot list and the captain ranking, through the real server actions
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

import { addKahootPlayer, linkKahoot, removeKahootPlayer, setKahootOptOut, setKahootScore } from "@/lib/vo/actions/kahoot";
import { rankCaptains } from "@/lib/vo/prelim";
import type { VoKahoot } from "@/lib/vo/types";

const as = (id: string | null) => {
  fake().userId = id;
};
const list = () => fake().rows<VoKahoot>("vo_kahoot");
const byName = (name: string) => list().find((e) => e.name === name)!;
const entry = (name: string, extra: Partial<VoKahoot> = {}): VoKahoot => ({
  id: name.toLowerCase(),
  name,
  user_id: null,
  score: null,
  opted_out: false,
  sort_order: 0,
  ...extra,
});

beforeEach(() => {
  const db = new FakeDb();
  holder.db = db;
  db.tables = {
    users: [
      { id: "admin", role: "admin", display_name: "Admin" },
      { id: "pat", role: "participant", display_name: "Pat" },
      { id: "ryan", role: "participant", display_name: "Ryan T" },
    ],
    vo_kahoot: [{ ...entry("Ryan", { sort_order: 1 }) }, { ...entry("Leanne", { sort_order: 2 }) }],
  };
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://fake.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake");
  as("admin");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the Kahoot list", () => {
  it("lets only admins change it", async () => {
    as("pat");
    expect((await setKahootScore("ryan", 900)).ok).toBe(false);
    expect((await addKahootPlayer("Zed")).ok).toBe(false);
    expect(byName("Ryan").score).toBe(null);
  });

  it("takes scores, and clears them", async () => {
    expect((await setKahootScore("ryan", 9_120)).ok).toBe(true);
    expect(byName("Ryan").score).toBe(9_120);
    expect((await setKahootScore("ryan", -5)).ok).toBe(false);
    expect((await setKahootScore("ryan", 1.5)).ok).toBe(false);
    expect((await setKahootScore("ryan", null)).ok).toBe(true);
    expect(byName("Ryan").score).toBe(null);
  });

  it("links an account to one name only", async () => {
    expect((await linkKahoot("ryan", "ryan")).ok).toBe(true);
    expect(byName("Ryan").user_id).toBe("ryan");
    const twice = await linkKahoot("leanne", "ryan");
    expect(twice).toMatchObject({ ok: false, error: "That account is already linked to Ryan." });
    expect((await linkKahoot("ryan", null)).ok).toBe(true);
    expect(byName("Ryan").user_id).toBe(null);
  });

  it("adds names, but not the same one twice", async () => {
    expect((await addKahootPlayer("  Quin  ")).ok).toBe(true);
    expect(byName("Quin").sort_order).toBe(3);
    expect((await addKahootPlayer("ryan")).ok).toBe(false);
    expect((await addKahootPlayer("Ryan T")).ok).toBe(true);
  });

  it("asks before removing someone who has a score", async () => {
    await setKahootScore("ryan", 500);
    expect(await removeKahootPlayer("ryan")).toMatchObject({ ok: false, code: "needs_confirm" });
    expect(list()).toHaveLength(2);
    expect((await removeKahootPlayer("ryan", true)).ok).toBe(true);
    expect((await removeKahootPlayer("leanne")).ok).toBe(true);
    expect(list()).toHaveLength(0);
  });

  it("records opting out", async () => {
    expect((await setKahootOptOut("leanne", true)).ok).toBe(true);
    expect(byName("Leanne").opted_out).toBe(true);
  });
});

describe("the captain ranking", () => {
  const best = [
    { user_id: "u-a", score: 2_000 },
    { user_id: "u-b", score: 500 },
  ];

  it("adds Kahoot to Torch Run, highest first, sharing ranks on a tie", () => {
    const rows = rankCaptains(
      [
        entry("Ann", { user_id: "u-a", score: 1_000 }),
        entry("Bo", { user_id: "u-b", score: 2_500 }),
        entry("Cy", { score: 3_000 }),
        entry("Di"),
      ],
      best
    );
    expect(rows.map((r) => [r.name, r.torch, r.total, r.rank])).toEqual([
      ["Ann", 2_000, 3_000, 1],
      ["Bo", 500, 3_000, 1],
      ["Cy", null, 3_000, 1],
      ["Di", null, 0, 4],
    ]);
  });

  it("puts anyone who opted out at the bottom, unranked", () => {
    const rows = rankCaptains([entry("Ann", { user_id: "u-a", score: 9_000, opted_out: true }), entry("Bo", { score: 10 })], best);
    expect(rows.map((r) => [r.name, r.rank])).toEqual([
      ["Bo", 1],
      ["Ann", null],
    ]);
  });
});
