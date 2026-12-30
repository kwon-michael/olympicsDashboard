import { describe, expect, it } from "vitest";
import {
  DEFAULT_EARNERS,
  DEFAULT_GAMES,
  DEFAULT_TEMPLATES,
  PLACEHOLDER_TEAMS,
} from "@/lib/vo/defaults";
import { canAccessAdminPath, canAccessCaptainPath, canSignIn, landingPath, safeRedirect } from "@/lib/auth";

const template = (id: string) => {
  const t = DEFAULT_TEMPLATES.find((t) => t.id === id);
  if (!t) throw new Error(`missing template ${id}`);
  return t;
};

const steps = (id: string) => template(id).steps.map((s) => `${s.actor} ${s.type}`);

describe("default draft templates", () => {
  it("runs the duel draft in exactly the official order", () => {
    expect(steps("duel")).toEqual([
      "high ban",
      "low ban",
      "low pick",
      "high pick",
      "low pick",
      "high pick",
      "spin random",
    ]);
    // Games are played in pick order, with the spin as game 5.
    expect(template("duel").steps.map((s) => s.game ?? null)).toEqual([
      null, null, 1, 2, 3, 4, 5,
    ]);
  });

  it("runs Block 2 as high pick, low pick, then a spin only at 1-1", () => {
    expect(steps("block2")).toEqual(["high pick", "low pick", "spin random"]);
    expect(template("block2").steps[2].when).toBe("series_tied");
  });

  it("lets a captain spin for Block 2 game 3 but not for duels", () => {
    expect(template("block2").options.captainCanSpin).toBe(true);
    expect(template("duel").options.captainCanSpin).toBe(false);
  });

  it("runs Block 1 as one simultaneous agree step", () => {
    expect(steps("block1")).toEqual(["both agree"]);
  });

  it("has enough active games in each pool for its template", () => {
    for (const t of DEFAULT_TEMPLATES) {
      const pool = DEFAULT_GAMES.filter((g) => g.category === t.game_category && g.active);
      expect(pool.length, t.id).toBeGreaterThanOrEqual(t.steps.length);
    }
    expect(DEFAULT_GAMES.filter((g) => g.category === "block1")).toHaveLength(3);
    expect(DEFAULT_GAMES.filter((g) => g.category === "block2")).toHaveLength(3);
    expect(DEFAULT_GAMES.filter((g) => g.category === "duel")).toHaveLength(9);
  });
});

describe("default config ids", () => {
  it("never repeats a game id or an earner key", () => {
    const gameIds = DEFAULT_GAMES.map((g) => g.id);
    const earnerKeys = DEFAULT_EARNERS.map((e) => e.key);
    expect(new Set(gameIds).size).toBe(gameIds.length);
    expect(new Set(earnerKeys).size).toBe(earnerKeys.length);
  });
});

describe("default points earners", () => {
  const points = (key: string) => DEFAULT_EARNERS.find((e) => e.key === key)?.points;

  it("pays +3 per duel won, +6 for the series and +2 for a 5-0 sweep", () => {
    expect(points("duel_win")).toBe(3);
    expect(points("duel_series_win")).toBe(6);
    expect(points("duel_sweep")).toBe(2);
  });

  it("pays the Block 1 and Block 2 match values from the format", () => {
    expect(points("b1_match_win")).toBe(10);
    expect(points("b1_match_loss")).toBe(3);
    expect(points("b2_series_win")).toBe(8);
    expect(points("b2_game_win")).toBe(2);
    expect(points("b2_sweep")).toBe(2);
  });

  it("only takes points away for conduct", () => {
    for (const e of DEFAULT_EARNERS.filter((e) => e.points < 0)) {
      expect(e.block, e.key).toBe("conduct");
    }
  });
});

describe("placeholder teams", () => {
  it("is six teams of five with exactly one captain each", () => {
    expect(PLACEHOLDER_TEAMS).toHaveLength(6);
    for (const t of PLACEHOLDER_TEAMS) {
      expect(t.players).toHaveLength(5);
      expect(t.players.filter((p) => p.is_captain)).toHaveLength(1);
    }
    expect(new Set(PLACEHOLDER_TEAMS.map((t) => t.color)).size).toBe(6);
  });
});

describe("sign-in roles", () => {
  it("lets every account in, but keeps players off the captain's screen", () => {
    expect((["admin", "captain", "volunteer", "participant"] as const).every(canSignIn)).toBe(true);
    expect((["admin", "captain"] as const).every(canAccessCaptainPath)).toBe(true);
    expect((["volunteer", "participant"] as const).some(canAccessCaptainPath)).toBe(false);
    expect(canAccessCaptainPath(null)).toBe(false);
    expect(canSignIn(null)).toBe(false);
  });

  it("keeps the control panel to admins and lands each role on its own page", () => {
    expect(canAccessAdminPath("admin")).toBe(true);
    expect(canAccessAdminPath("captain")).toBe(false);
    expect(landingPath("admin")).toBe("/admin");
    expect(landingPath("captain")).toBe("/captain");
    expect(landingPath("participant")).toBe("/play");
  });

  it("only follows a redirect that stays on the site", () => {
    expect(safeRedirect("/draft/1")).toBe("/draft/1");
    for (const bad of [null, "", "https://evil.test", "//evil.test", "/\\evil.test", "@evil.test"]) {
      expect(safeRedirect(bad)).toBe(null);
    }
  });
});
