// ============================================
// Draft night, end to end (server side)
// ============================================
// The spec's acceptance tests, run through the real server actions: sign-in,
// permissions, the rule checks and the writes. Only Supabase is swapped, for
// an in-memory one (testing/fake-db.ts).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb } from "@/lib/vo/testing/fake-db";

const holder = vi.hoisted(() => ({ db: null as unknown }));
const fake = () => holder.db as FakeDb;

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake().client() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, _key: string, options: { global: { headers: Record<string, string> } }) =>
    fake().client(options.global.headers),
}));

import {
  chooseGame,
  lockInChoice,
  overrideDoneStep,
  resetDraft,
  respinStep,
  revokeChoice,
  setCurrentStep,
  setDraftStatus,
  settleSecretStep,
  spinStep,
  undoStep,
} from "@/lib/vo/actions/drafts";
import { hideLineups, revealLineups, saveLineup } from "@/lib/vo/actions/duels";
import { setCaptainsFrozen } from "@/lib/vo/actions/setup";
import { buildSteps, playOrder } from "@/lib/vo/draft";
import { DEFAULT_GAMES, DEFAULT_TEMPLATES } from "@/lib/vo/defaults";
import type { MatchBlock, VoDraft, VoDraftSecret, VoLineup, VoSpin } from "@/lib/vo/types";

const D = "draft-1";
const HIGH = "team-high";
const LOW = "team-low";
type Who = "admin" | "high" | "low" | "other" | null;

const as = (who: Who) => {
  fake().userId = who && `user-${who}`;
};
const draft = () => fake().rows<VoDraft>("vo_drafts")[0];
const version = () => draft().version;
const match = () => fake().rows("vo_matches")[0];
const secrets = () => fake().rows<VoDraftSecret>("vo_draft_secrets");
const spins = () => fake().rows<VoSpin>("vo_spins");
const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

async function setup(templateId: "block1" | "block2" | "duel", status: VoDraft["status"] = "in_progress") {
  const db = new FakeDb();
  holder.db = db;
  const template = DEFAULT_TEMPLATES.find((t) => t.id === templateId)!;
  db.tables = {
    users: [
      { id: "user-admin", role: "admin", display_name: "Admin" },
      ...["high", "low", "other"].map((n) => ({ id: `user-${n}`, role: "captain", display_name: n })),
    ],
    vo_teams: ["high", "low", "other"].map((n) => ({ id: `team-${n}`, name: n, captain_user_id: `user-${n}` })),
    vo_players: [HIGH, LOW].flatMap((t) => [1, 2, 3, 4, 5].map((n) => ({ id: `${t}-p${n}`, team_id: t }))),
    vo_games: DEFAULT_GAMES.map((g, i) => ({ ...g, sort_order: i })),
    vo_draft_templates: [{ ...template }],
    vo_settings: [{ id: 1, captains_frozen: false, freeze_reason: null }],
    vo_matches: [
      { id: "match-1", block: templateId as MatchBlock, round: 1, team_a_id: HIGH, team_b_id: LOW, status: "drafting", result: {} },
    ],
    vo_drafts: [
      {
        id: D,
        match_id: "match-1",
        template_id: templateId,
        status,
        steps: buildSteps(template.steps, HIGH, LOW),
        current_step_index: 0,
        high_seed_team_id: HIGH,
        low_seed_team_id: LOW,
        lineups_revealed_at: null,
        lineups_locked_at: null,
        version: 1,
      },
    ],
  };
}

const ok = async <T>(p: Promise<{ ok: true; data: T } | { ok: false; error: string }>): Promise<T> => {
  const r = await p;
  if (!r.ok) throw new Error(r.error);
  return r.data;
};

/** A captain's whole turn: lock in, let the countdown run out, settle. */
async function turn(who: "high" | "low", gameId: string) {
  as(who);
  await ok(lockInChoice(D, `team-${who}`, gameId));
  wait(10_001);
  expect(await ok(settleSecretStep(D))).toEqual({ settled: true });
}

const duelGames = DEFAULT_GAMES.filter((g) => g.category === "duel").map((g) => g.id);
const block2Games = DEFAULT_GAMES.filter((g) => g.category === "block2").map((g) => g.id);
const block1Games = DEFAULT_GAMES.filter((g) => g.category === "block1").map((g) => g.id);

async function playDuelDraft() {
  const order = ["high", "low", "low", "high", "low", "high"] as const;
  for (const [i, who] of order.entries()) await turn(who, duelGames[i]);
  as("admin");
  await ok(spinStep(D, version()));
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://fake.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-08T20:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("a duel draft", () => {
  beforeEach(() => setup("duel"));

  it("runs start to finish: 2 bans, 4 picks, then the unboxing from what's left", async () => {
    await playDuelDraft();
    const steps = draft().steps;
    expect(steps.map((s) => s.type)).toEqual(["ban", "ban", "pick", "pick", "pick", "pick", "random"]);
    expect(steps.slice(0, 6).map((s) => s.acting_team_id)).toEqual([HIGH, LOW, LOW, HIGH, LOW, HIGH]);
    expect(duelGames.slice(6)).toContain(steps[6].game_id);
    expect(match().status).toBe("ready");
  });

  it("stores the spin every screen plays, landing on the game it filled in", async () => {
    await playDuelDraft();
    const [spin] = spins();
    expect(spin.options.map((o) => o.id).sort()).toEqual(duelGames.slice(6).sort());
    expect(spin.options[spin.result_index].id).toBe(draft().steps[6].game_id);
  });

  it("refuses a captain out of turn, one from another match, and a visitor", async () => {
    as("low");
    expect((await lockInChoice(D, LOW, duelGames[0])).ok).toBe(false);
    expect((await lockInChoice(D, HIGH, duelGames[0])).ok).toBe(false);
    as("other");
    expect((await lockInChoice(D, HIGH, duelGames[0])).ok).toBe(false);
    as(null);
    expect((await lockInChoice(D, HIGH, duelGames[0])).ok).toBe(false);
    expect(secrets()).toHaveLength(0);
  });

  it("refuses a banned game, and an instant pick that skips the countdown", async () => {
    await turn("high", duelGames[0]);
    as("low");
    expect((await lockInChoice(D, LOW, duelGames[0])).ok).toBe(false);
    expect((await chooseGame(D, version(), duelGames[1])).ok).toBe(false);
    expect(draft().current_step_index).toBe(1);
  });

  it("counts a double tap once", async () => {
    as("high");
    const both = await Promise.all([lockInChoice(D, HIGH, duelGames[0]), lockInChoice(D, HIGH, duelGames[1])]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(secrets()).toHaveLength(1);
  });

  it("can be taken back for 5 seconds, and settles once however many screens ask", async () => {
    as("high");
    await ok(lockInChoice(D, HIGH, duelGames[0]));
    expect(await ok(settleSecretStep(D))).toEqual({ settled: false });
    await ok(revokeChoice(D, HIGH));
    expect(secrets()).toHaveLength(0);

    await ok(lockInChoice(D, HIGH, duelGames[1]));
    wait(5_001);
    expect(await revokeChoice(D, HIGH)).toMatchObject({ ok: false, code: "conflict" });
    await Promise.all([settleSecretStep(D), settleSecretStep(D), settleSecretStep(D)]);
    expect(draft().current_step_index).toBe(1);
    expect(draft().steps[0].game_id).toBe(duelGames[1]);
  });

  it("only lets an admin open game 5", async () => {
    for (const [i, who] of (["high", "low", "low", "high", "low", "high"] as const).entries()) await turn(who, duelGames[i]);
    as("high");
    expect((await spinStep(D, version())).ok).toBe(false);
    expect(spins()).toHaveLength(0);
  });
});

describe("Block 1", () => {
  beforeEach(() => setup("block1"));

  const choose = async (a: string, b: string) => {
    as("high");
    await ok(lockInChoice(D, HIGH, a));
    wait(10_001);
    expect(await ok(settleSecretStep(D))).toEqual({ settled: false });
    as("low");
    await ok(lockInChoice(D, LOW, b));
    wait(10_001);
    await ok(settleSecretStep(D));
    return draft().steps[0].game_id;
  };

  it("plays the game both captains chose", async () => {
    expect(await choose(block1Games[0], block1Games[0])).toBe(block1Games[0]);
  });

  it("plays the third game when they differ", async () => {
    expect(await choose(block1Games[0], block1Games[1])).toBe(block1Games[2]);
  });
});

describe("Block 2", () => {
  beforeEach(() => setup("block2"));

  it("opens game 3 only at 1-1, from the unplayed games", async () => {
    await turn("high", block2Games[0]);
    await turn("low", block2Games[1]);
    as("high");
    expect((await spinStep(D, version())).ok).toBe(false);

    match().result = { games: [HIGH, LOW] };
    await ok(spinStep(D, version()));
    expect(block2Games.slice(2)).toContain(draft().steps[2].game_id);
  });

  it("won't open game 3 at 2-0", async () => {
    await turn("high", block2Games[0]);
    await turn("low", block2Games[1]);
    match().result = { games: [HIGH, HIGH] };
    as("admin");
    expect((await spinStep(D, version())).ok).toBe(false);
  });
});

describe("admins and clashes", () => {
  beforeEach(() => setup("duel"));

  it("refuses a move made against an old board", async () => {
    as("admin");
    const old = version();
    await ok(setCurrentStep(D, old, duelGames[0]));
    expect(await setCurrentStep(D, old, duelGames[1])).toMatchObject({ ok: false, code: "conflict" });
    expect(draft().steps[0].game_id).toBe(duelGames[0]);
  });

  it("lets only one of two moves made at the same moment through", async () => {
    as("admin");
    const v = version();
    const both = await Promise.all([setCurrentStep(D, v, duelGames[0]), setCurrentStep(D, v, duelGames[1])]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(draft().version).toBe(v + 1);
  });

  it("an admin stepping in mid-turn beats the captain's pending lock-in", async () => {
    as("high");
    await ok(lockInChoice(D, HIGH, duelGames[0]));
    as("admin");
    await ok(setCurrentStep(D, version(), duelGames[1]));
    wait(5_001);
    await settleSecretStep(D);
    expect(draft().steps[0].game_id).toBe(duelGames[1]);
    expect(draft().current_step_index).toBe(1);
  });

  it("undo puts the steps back exactly, and clears an undone unboxing", async () => {
    for (const [i, who] of (["high", "low", "low", "high", "low", "high"] as const).entries()) await turn(who, duelGames[i]);
    as("admin");
    const before = structuredClone(draft().steps);
    await ok(spinStep(D, version()));
    await ok(undoStep(D, version()));
    expect(draft().steps).toEqual(before);
    expect(draft().current_step_index).toBe(6);
    expect(spins()[0].status).toBe("cleared");
    expect(match().status).toBe("drafting");
  });

  it("a re-open keeps the old result, marked replaced", async () => {
    await playDuelDraft();
    await ok(respinStep(D, version()));
    expect(spins().map((s) => s.status)).toEqual(["replaced", "active"]);
    expect(draft().steps[6].spin_id).toBe(spins()[1].id);
  });

  it("captains can't use the admin fixes", async () => {
    as("high");
    const v = version();
    const tries = await Promise.all([
      setCurrentStep(D, v, duelGames[0]),
      overrideDoneStep(D, v, 0, duelGames[0]),
      undoStep(D, v),
      respinStep(D, v),
      resetDraft(D, v, true),
      setDraftStatus(D, v, "lock"),
      setCaptainsFrozen(true, null),
      revealLineups(D),
    ]);
    expect(tries.every((r) => !r.ok && r.code === "forbidden")).toBe(true);
    expect(fake().writes).toHaveLength(0);
  });

  it("a paused or locked draft takes no captain moves", async () => {
    as("admin");
    await ok(setDraftStatus(D, version(), "pause"));
    as("high");
    expect((await lockInChoice(D, HIGH, duelGames[0])).ok).toBe(false);
    as("admin");
    await ok(setDraftStatus(D, version(), "lock"));
    expect((await setCurrentStep(D, version(), duelGames[0])).ok).toBe(false);
  });
});

describe("the panic switch", () => {
  beforeEach(() => setup("duel"));

  it("stops captains, with the reason, but not admins, until it's off again", async () => {
    as("admin");
    await ok(setCaptainsFrozen(true, "fixing game 2"));
    as("high");
    expect(await lockInChoice(D, HIGH, duelGames[0])).toEqual({
      ok: false,
      code: "frozen",
      error: "Captain actions are paused: fixing game 2",
    });
    as("admin");
    await ok(setCurrentStep(D, version(), duelGames[0]));
    await ok(setCaptainsFrozen(false, null));
    as("low");
    await ok(lockInChoice(D, LOW, duelGames[1]));
  });
});

describe("duel lineups", () => {
  const lineup = (team: string) =>
    Object.fromEntries(playOrder(draft().steps).map((g, i) => [g.gameId, `${team}-p${i + 1}`]));
  const revealed = () => fake().rows<VoLineup>("vo_lineups").map((l) => l.revealed);

  beforeEach(async () => {
    await setup("duel");
    await playDuelDraft();
  });

  it("reveal both at once, then only an admin can change one", async () => {
    as("high");
    await ok(saveLineup(D, HIGH, lineup(HIGH)));
    expect((await saveLineup(D, LOW, lineup(LOW))).ok).toBe(false);
    as("admin");
    expect((await revealLineups(D)).ok).toBe(false);
    as("low");
    await ok(saveLineup(D, LOW, lineup(LOW)));
    expect(revealed()).toEqual([false, false]);

    as("admin");
    await ok(revealLineups(D));
    expect(revealed()).toEqual([true, true]);
    as("high");
    expect((await saveLineup(D, HIGH, lineup(HIGH), true)).ok).toBe(false);
    as("admin");
    expect(await saveLineup(D, HIGH, lineup(HIGH))).toMatchObject({ ok: false, code: "needs_confirm" });
    await ok(saveLineup(D, HIGH, lineup(HIGH), true));
    await ok(hideLineups(D, true));
    expect(revealed()).toEqual([false, false]);
  });

  it("never hands a lineup back in an answer", async () => {
    as("high");
    expect(await saveLineup(D, HIGH, lineup(HIGH))).toEqual({ ok: true, data: null });
  });
});

describe("the audit trail", () => {
  it("every write says what it was, and whose", async () => {
    await setup("duel");
    await playDuelDraft();
    const { writes } = fake();
    expect(writes.length).toBeGreaterThan(0);
    expect(writes.every((w) => w.action && w.request)).toBe(true);
    // Settling is the server's doing; everything else has a person on it.
    expect(writes.filter((w) => !w.actor).every((w) => w.action.startsWith("Draft "))).toBe(true);
  });
});
