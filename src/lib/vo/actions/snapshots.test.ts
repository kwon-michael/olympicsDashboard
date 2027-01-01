// Save points: the RESET tab's server actions, against an in-memory database.
// The save and restore themselves run in the database (migrate_snapshots.sql);
// these check who may call them, the confirm step, and what gets sent.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb } from "@/lib/vo/testing/fake-db";

const holder = vi.hoisted(() => ({ db: null as unknown }));
const fake = () => holder.db as FakeDb;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake().client() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, _key: string, options: { global: { headers: Record<string, string> } }) =>
    fake().client(options.global.headers),
}));

import { deleteSnapshot, restoreSnapshot, saveSnapshot } from "@/lib/vo/actions/snapshots";

beforeEach(() => {
  const db = new FakeDb();
  holder.db = db;
  db.tables = {
    users: [
      { id: "derek", role: "admin", display_name: "Derek" },
      { id: "pat", role: "participant", display_name: "Pat" },
    ],
    vo_snapshots: [{ id: "s1", label: "Before the practice", kind: "save" }],
  };
  db.userId = "derek";
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://fake.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("save points", () => {
  it("only lets admins save, restore or delete", async () => {
    fake().userId = "pat";
    expect((await saveSnapshot("x")).ok).toBe(false);
    expect((await restoreSnapshot("s1", true)).ok).toBe(false);
    expect((await deleteSnapshot("s1", true)).ok).toBe(false);
    expect(fake().rpcs).toHaveLength(0);
  });

  it("saves under the given name, as the admin, in the audit log", async () => {
    fake().rpcResult = "s2";
    const r = await saveSnapshot("  Before the practice run  ");
    expect(r).toEqual({ ok: true, data: "s2" });
    const call = fake().rpcs[0];
    expect(call.fn).toBe("vo_take_snapshot");
    expect(call.args).toEqual({ p_label: "Before the practice run", p_kind: "save", p_actor: "derek" });
    expect(call.headers["x-vo-actor"]).toBe("derek");
    expect(call.headers["x-vo-action"]).toBe("Save point: Before the practice run");
  });

  it("names a blank save point", async () => {
    await saveSnapshot("   ");
    expect(fake().rpcs[0].args.p_label).toBe("Save point");
  });

  it("asks before restoring, then restores and returns the undo point", async () => {
    const ask = await restoreSnapshot("s1");
    expect(ask.ok).toBe(false);
    expect(!ask.ok && ask.code).toBe("needs_confirm");
    expect(fake().rpcs).toHaveLength(0);

    fake().rpcResult = "undo-1";
    const r = await restoreSnapshot("s1", true);
    expect(r).toEqual({ ok: true, data: "undo-1" });
    expect(fake().rpcs[0]).toMatchObject({ fn: "vo_restore_snapshot", args: { p_id: "s1", p_actor: "derek" } });
  });

  it("says so when the save point is gone", async () => {
    const r = await restoreSnapshot("nope", true);
    expect(!r.ok && r.code).toBe("conflict");
    expect(fake().rpcs).toHaveLength(0);
  });

  it("asks before deleting", async () => {
    const ask = await deleteSnapshot("s1");
    expect(!ask.ok && ask.code).toBe("needs_confirm");
    expect((await deleteSnapshot("s1", true)).ok).toBe(true);
    expect(fake().rpcs[0]).toMatchObject({ fn: "vo_delete_snapshot", args: { p_id: "s1", p_actor: "derek" } });
  });
});
