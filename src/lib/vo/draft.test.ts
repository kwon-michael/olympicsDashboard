import { describe, expect, it } from "vitest";
import {
  applyChoice,
  availableGames,
  buildSteps,
  canRevoke,
  checkAgree,
  checkChoose,
  checkSpin,
  conditionMet,
  currentStep,
  finalAt,
  isComplete,
  overrideStep,
  pickHigherSeed,
  playOrder,
  resetSteps,
  resolveAgree,
  settleConditions,
  settledSecrets,
  undoLast,
  usesLockIn,
  lockInMs,
  type MoveContext,
  type Mover,
} from "@/lib/vo/draft";
import { DEFAULT_GAMES, DEFAULT_TEMPLATES } from "@/lib/vo/defaults";
import type { DraftStep, VoDraft } from "@/lib/vo/types";

const HIGH = "team-high";
const LOW = "team-low";
const high: Mover = { isAdmin: false, teamId: HIGH };
const low: Mover = { isAdmin: false, teamId: LOW };
const admin: Mover = { isAdmin: true, teamId: null };
const other: Mover = { isAdmin: false, teamId: "team-other" };

const template = (id: string) => DEFAULT_TEMPLATES.find((t) => t.id === id)!;
// Every game of the category, switched on: the rules are tested against a full pool,
// whatever the defaults happen to have turned off.
const pool = (category: string) => DEFAULT_GAMES.filter((g) => g.category === category).map((g) => ({ ...g, active: true }));

type DraftState = Pick<VoDraft, "status" | "steps" | "current_step_index" | "high_seed_team_id" | "low_seed_team_id">;

function newDraft(templateId: string): DraftState {
  return {
    status: "in_progress",
    steps: buildSteps(template(templateId).steps, HIGH, LOW),
    current_step_index: 0,
    high_seed_team_id: HIGH,
    low_seed_team_id: LOW,
  };
}

function ctx(draft: DraftState, category: string, winners: (string | null)[] = []): MoveContext {
  return {
    draft,
    pool: pool(category),
    winners,
    captainCanSpin: !!template(category).options.captainCanSpin,
  };
}

/** Make a move the way the server does: check, then apply. */
function move(draft: DraftState, category: string, mover: Mover, gameId: string, winners: (string | null)[] = []): DraftState {
  const reason = checkChoose(ctx(draft, category, winners), mover, gameId);
  if (reason) throw new Error(reason);
  return { ...draft, ...applyChoice(draft, gameId, { actedBy: mover.teamId ?? "admin", at: "t" }, winners) };
}

function spin(draft: DraftState, category: string, mover: Mover, gameId: string, winners: (string | null)[] = []): DraftState {
  const reason = checkSpin(ctx(draft, category, winners), mover);
  if (reason) throw new Error(reason);
  return { ...draft, ...applyChoice(draft, gameId, { actedBy: "x", at: "t", spinId: "spin-1" }, winners) };
}

describe("duel draft", () => {
  it("runs high ban, low ban, low pick, high pick, low pick, high pick, then the spinner", () => {
    const steps = newDraft("duel").steps;
    expect(steps.map((s) => [s.type, s.acting_team_id, s.game ?? null])).toEqual([
      ["ban", HIGH, null],
      ["ban", LOW, null],
      ["pick", LOW, 1],
      ["pick", HIGH, 2],
      ["pick", LOW, 3],
      ["pick", HIGH, 4],
      ["random", null, 5],
    ]);
  });

  it("plays through in order, and refuses every out-of-turn move along the way", () => {
    let d = newDraft("duel");
    const sequence: [Mover, Mover, string][] = [
      [high, low, "chess"],
      [low, high, "osu"],
      [low, high, "wordle"],
      [high, low, "tetris"],
      [low, high, "krunker"],
      [high, low, "typeracer"],
    ];
    for (const [turn, notTurn, game] of sequence) {
      expect(checkChoose(ctx(d, "duel"), notTurn, game)).toBe("It's not your turn.");
      expect(checkChoose(ctx(d, "duel"), other, game)).toBe("It's not your turn.");
      d = move(d, "duel", turn, game);
    }
    // Captains can't spin a duel; an admin can.
    expect(checkSpin(ctx(d, "duel"), high)).toMatch(/Only an admin/);
    d = spin(d, "duel", admin, "battleship");
    expect(isComplete(d.steps)).toBe(true);
    expect(currentStep(d)).toBeNull();
    expect(playOrder(d.steps).map((p) => p.gameId)).toEqual(["wordle", "tetris", "krunker", "typeracer", "battleship"]);
  });

  it("never lets a banned or picked game be chosen again", () => {
    let d = newDraft("duel");
    d = move(d, "duel", high, "chess");
    expect(checkChoose(ctx(d, "duel"), low, "chess")).toMatch(/already been banned or picked/);
    d = move(d, "duel", low, "osu");
    expect(checkChoose(ctx(d, "duel"), low, "chess")).toMatch(/already/);
    expect(checkChoose(ctx(d, "duel"), low, "osu")).toMatch(/already/);
    d = move(d, "duel", low, "wordle");
    expect(checkChoose(ctx(d, "duel"), high, "wordle")).toMatch(/already/);
    expect(availableGames(d.steps, pool("duel")).map((g) => g.id)).not.toContain("wordle");
    expect(availableGames(d.steps, pool("duel"))).toHaveLength(11 - 3);
  });

  it("refuses games from another category, and switched-off games", () => {
    const d = newDraft("duel");
    expect(checkChoose(ctx(d, "duel"), high, "lol")).toMatch(/isn't in this draft's pool/);
    const off = { ...ctx(d, "duel"), pool: pool("duel").map((g) => (g.id === "chess" ? { ...g, active: false } : g)) };
    expect(checkChoose(off, high, "chess")).toMatch(/taken out of the pool/);
  });

  it("won't take a hand-picked game on the spinner's step, or a spin on a captain's step", () => {
    let d = newDraft("duel");
    const turns: [Mover, string][] = [
      [high, "chess"], [low, "osu"], [low, "wordle"], [high, "tetris"], [low, "krunker"], [high, "typeracer"],
    ];
    for (const [m, game] of turns) d = move(d, "duel", m, game);
    expect(checkChoose(ctx(d, "duel"), admin, "battleship")).toMatch(/unboxing/);
    expect(checkSpin(ctx(newDraft("duel"), "duel"), admin)).toMatch(/nothing to open/);
  });

  it("lets nobody move before the start or after the lock; admins only while paused", () => {
    const d = newDraft("duel");
    expect(checkChoose(ctx({ ...d, status: "pending" }, "duel"), high, "chess")).toMatch(/hasn't started/);
    expect(checkChoose(ctx({ ...d, status: "locked" }, "duel"), admin, "chess")).toMatch(/locked/);
    expect(checkChoose(ctx({ ...d, status: "paused" }, "duel"), high, "chess")).toMatch(/paused/);
    expect(checkChoose(ctx({ ...d, status: "paused" }, "duel"), admin, "chess")).toBeNull();
  });

  it("lets an admin act on any team's turn", () => {
    const d = newDraft("duel");
    expect(checkChoose(ctx(d, "duel"), admin, "chess")).toBeNull();
  });
});

describe("block 1: agree", () => {
  it("is the same game when both captains choose it, else the third game", () => {
    const ids = pool("block1").map((g) => g.id);
    expect(resolveAgree("valorant", "valorant", ids)).toBe("valorant");
    expect(resolveAgree("lol", "valorant", ids)).toBe("overwatch2");
    expect(resolveAgree("overwatch2", "lol", ids)).toBe("valorant");
  });

  it("gives up (for an admin to settle) when the pool isn't three games", () => {
    expect(resolveAgree("a", "b", ["a", "b", "c", "d"])).toBeNull();
  });

  it("takes a choice only from a captain on the match, for their own team", () => {
    const d = newDraft("block1");
    expect(checkAgree(ctx(d, "block1"), high, HIGH, "lol")).toBeNull();
    expect(checkAgree(ctx(d, "block1"), high, LOW, "lol")).toMatch(/your own team/);
    expect(checkAgree(ctx(d, "block1"), other, "team-other", "lol")).toMatch(/isn't in this draft/);
    expect(checkAgree(ctx(d, "block1"), admin, LOW, "lol")).toBeNull();
    expect(checkChoose(ctx(d, "block1"), high, "lol")).toMatch(/in secret/);
  });
});

describe("block 2: game 3 only at 1-1", () => {
  const played = (d: DraftState) => {
    d = move(d, "block2", high, "rocket-league");
    return move(d, "block2", low, "codenames");
  };

  it("waits for both results before game 3 can be spun", () => {
    const d = played(newDraft("block2"));
    expect(currentStep(d)?.type).toBe("random");
    expect(checkSpin(ctx(d, "block2", []), high)).toMatch(/results of the earlier games/);
    expect(checkSpin(ctx(d, "block2", [HIGH]), high)).toMatch(/results of the earlier games/);
  });

  it("spins at 1-1, from the games not yet played, and either captain may spin", () => {
    const d = played(newDraft("block2"));
    const tied = [HIGH, LOW];
    expect(checkSpin(ctx(d, "block2", tied), low)).toBeNull();
    expect(checkSpin(ctx(d, "block2", tied), other)).toMatch(/two captains/);
    expect(availableGames(d.steps, pool("block2")).map((g) => g.id)).toEqual(["bobble-league", "trackmania"]);
    const done = spin(d, "block2", high, "trackmania", tied);
    expect(isComplete(done.steps)).toBe(true);
    expect(playOrder(done.steps).map((p) => p.gameId)).toEqual(["rocket-league", "codenames", "trackmania"]);
  });

  it("is skipped at 2-0, and comes back if a result is corrected to 1-1", () => {
    const d = played(newDraft("block2"));
    expect(checkSpin(ctx(d, "block2", [HIGH, HIGH]), admin)).toMatch(/isn't needed/);

    const swept = { ...d, ...settleConditions(d, [HIGH, HIGH]) };
    expect(swept.steps[2].status).toBe("skipped");
    expect(isComplete(swept.steps)).toBe(true);
    expect(currentStep(swept)).toBeNull();

    const corrected = { ...swept, ...settleConditions(swept, [HIGH, LOW]) };
    expect(corrected.steps[2].status).toBe("pending");
    expect(currentStep(corrected)?.type).toBe("random");
  });

  it("reads the series as tied only when the earlier games are split evenly", () => {
    const step = { type: "random" as const, actor: "spin" as const, game: 3, when: "series_tied" as const };
    expect(conditionMet(step, [HIGH, LOW])).toBe("yes");
    expect(conditionMet(step, [LOW, LOW])).toBe("no");
    expect(conditionMet(step, [LOW, null])).toBe("unknown");
    expect(conditionMet({ type: "pick", actor: "high" }, [])).toBe("yes");
  });
});

describe("admin fixes", () => {
  const twoMoves = () => {
    let d = newDraft("duel");
    d = move(d, "duel", high, "chess");
    return move(d, "duel", low, "osu");
  };

  it("undo puts the last step back exactly as it was before it was taken", () => {
    const before = move(newDraft("duel"), "duel", high, "chess");
    const after = move(before, "duel", low, "osu");
    const undone = undoLast(after)!;
    expect(undone.stepIndex).toBe(1);
    expect(undone.current_step_index).toBe(before.current_step_index);
    expect(undone.steps).toEqual(before.steps);
    expect(checkChoose(ctx({ ...after, ...undone }, "duel"), low, "osu")).toBeNull();
  });

  it("undo of a spin hands back the spin to clear", () => {
    let d = newDraft("block2");
    d = move(d, "block2", high, "rocket-league");
    d = move(d, "block2", low, "codenames");
    const spun = spin(d, "block2", high, "trackmania", [HIGH, LOW]);
    const undone = undoLast(spun)!;
    expect(undone.clearedSpinId).toBe("spin-1");
    expect(undone.steps).toEqual(d.steps);
  });

  it("undo with nothing done does nothing", () => {
    expect(undoLast(newDraft("duel"))).toBeNull();
  });

  it("override changes a done step's game and records who did it", () => {
    const d = twoMoves();
    const steps = overrideStep(d.steps, 0, "brawlhalla", { by: "admin-1", at: "t2" });
    expect(steps[0]).toMatchObject({ game_id: "brawlhalla", overridden_by: "admin-1", status: "done" });
    expect(steps[1]).toEqual(d.steps[1]);
  });

  it("reset puts every step back to the start", () => {
    const d = twoMoves();
    expect(resetSteps(d.steps)).toEqual(newDraft("duel").steps);
  });

  it("does not change the steps it was given", () => {
    const d = newDraft("duel");
    const snapshot = structuredClone(d.steps) as DraftStep[];
    move(d, "duel", high, "chess");
    expect(d.steps).toEqual(snapshot);
  });
});

describe("pickHigherSeed", () => {
  const t = (id: string, seed: number | null, sort_order: number) => ({ id, seed, sort_order });
  const ranks: Record<string, number> = { a: 3, b: 1, c: 3 };

  it("takes the team higher on the leaderboard", () => {
    expect(pickHigherSeed(t("a", 1, 1), t("b", 2, 2), (id) => ranks[id]).high.id).toBe("b");
  });

  it("breaks a tie on rank by seed, then by listing order", () => {
    expect(pickHigherSeed(t("a", 4, 1), t("c", 2, 2), (id) => ranks[id]).high.id).toBe("c");
    expect(pickHigherSeed(t("c", null, 2), t("a", null, 1), (id) => ranks[id]).high.id).toBe("a");
  });
});

describe("block 1: locking in", () => {
  const at = (iso: string) => Date.parse(iso);
  const secret = (team_id: string, game_id: string, submitted_at: string) => ({ team_id, game_id, submitted_at });

  it("can be taken back for 10 seconds, then it's final", () => {
    const s = secret(HIGH, "lol", "2027-01-04T20:00:00.000Z");
    expect(canRevoke(s, at("2027-01-04T20:00:09.999Z"))).toBe(true);
    expect(canRevoke(s, at("2027-01-04T20:00:10.000Z"))).toBe(false);
    expect(finalAt(s)).toBe(at("2027-01-04T20:00:10.000Z"));
  });

  it("settles only once both are in and both are final", () => {
    const high = secret(HIGH, "lol", "2027-01-04T20:00:00.000Z");
    const low = secret(LOW, "valorant", "2027-01-04T20:00:05.000Z");
    expect(settledSecrets([high], HIGH, LOW, at("2027-01-04T20:05:00.000Z"))).toBeNull();
    expect(settledSecrets([high, low], HIGH, LOW, at("2027-01-04T20:00:12.000Z"))).toBeNull();
    expect(settledSecrets([high, low], HIGH, LOW, at("2027-01-04T20:00:15.000Z"))).toEqual({ high, low });
  });

  it("ignores choices from teams that aren't in the draft", () => {
    const stray = secret("team-other", "lol", "2027-01-04T20:00:00.000Z");
    const high = secret(HIGH, "lol", "2027-01-04T20:00:00.000Z");
    expect(settledSecrets([stray, high], HIGH, LOW, at("2027-01-04T21:00:00.000Z"))).toBeNull();
  });
});

describe("which steps lock in", () => {
  const step = (type: DraftStep["type"]) => ({ type });
  it("Block 1's secret choice, Block 2's picks, and duel bans and picks; never spins", () => {
    expect(usesLockIn(template("block1"), step("agree"))).toBe(true);
    expect(usesLockIn(template("block2"), step("pick"))).toBe(true);
    expect(usesLockIn(template("block2"), step("random"))).toBe(false);
    expect(usesLockIn(template("duel"), step("pick"))).toBe(true);
    expect(usesLockIn(template("duel"), step("ban"))).toBe(true);
    expect(usesLockIn(template("duel"), step("random"))).toBe(false);
  });

  it("can be switched off per template", () => {
    expect(usesLockIn({ ...template("duel"), options: { lockIn: false } }, step("ban"))).toBe(false);
  });

  it("treats Block 2 as lock-in even when its stored options predate the switch", () => {
    expect(usesLockIn({ ...template("block2"), options: { captainCanSpin: true } }, step("pick"))).toBe(true);
    expect(usesLockIn({ ...template("duel"), options: { captainCanSpin: false } }, step("ban"))).toBe(true);
  });
});

describe("how long a lock-in can be taken back", () => {
  it("is 5 seconds on duels and 10 elsewhere, unless the template says", () => {
    expect(lockInMs(template("duel"))).toBe(5000);
    expect(lockInMs(template("block2"))).toBe(10000);
    expect(lockInMs({ ...template("block1"), options: { lockInSeconds: 3 } })).toBe(3000);
    const at = new Date(0).toISOString();
    expect(canRevoke({ submitted_at: at }, 4999, 5000)).toBe(true);
    expect(canRevoke({ submitted_at: at }, 5000, 5000)).toBe(false);
  });
});
