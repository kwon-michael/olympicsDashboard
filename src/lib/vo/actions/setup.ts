"use server";

// ============================================
// Server actions — event setup (teams, players, config, panic switch)
// ============================================
// Admin-only. See lib/vo/server.ts for how every action is shaped.

import {
  ActionError,
  check,
  reader,
  requireAdmin,
  runAction,
  writer,
  type ActionResult,
} from "@/lib/vo/server";
import {
  DEFAULT_EARNERS,
  DEFAULT_GAMES,
  DEFAULT_TEMPLATES,
  PLACEHOLDER_TEAMS,
} from "@/lib/vo/defaults";
import type { Pool, VoDraftTemplate, VoGame, VoTeam } from "@/lib/vo/types";

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Insert the default games, earners and draft templates, plus the six
 * placeholder teams if there are no teams yet. Never overwrites: anything
 * already in the database (and possibly edited) is left alone.
 */
export async function loadDefaults(): Promise<
  ActionResult<{ games: number; earners: number; templates: number; teams: number }>
> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const db = writer(actor, "Load default event config");

    const games = check(
      await db
        .from("vo_games")
        .upsert(DEFAULT_GAMES, { onConflict: "id", ignoreDuplicates: true })
        .select("id")
    );
    const earners = check(
      await db
        .from("vo_earners")
        .upsert(DEFAULT_EARNERS, { onConflict: "key", ignoreDuplicates: true })
        .select("key")
    );
    const templates = check(
      await db
        .from("vo_draft_templates")
        .upsert(DEFAULT_TEMPLATES, { onConflict: "id", ignoreDuplicates: true })
        .select("id")
    );

    let teams = 0;
    const { count } = await db.from("vo_teams").select("id", { count: "exact", head: true });
    if (!count) {
      for (const t of PLACEHOLDER_TEAMS) {
        const row = check(
          await db
            .from("vo_teams")
            .insert({ name: t.name, color: t.color, sort_order: t.sort_order })
            .select("id")
            .single()
        );
        check(
          await db
            .from("vo_players")
            .insert(t.players.map((p) => ({ ...p, team_id: row!.id })))
        );
        teams++;
      }
    }

    return {
      games: games?.length ?? 0,
      earners: earners?.length ?? 0,
      templates: templates?.length ?? 0,
      teams,
    };
  });
}

export interface TeamPatch {
  name?: string;
  color?: string;
  banner_url?: string | null;
  pool?: Pool | null;
  seed?: number | null;
  seed_locked?: boolean;
  sort_order?: number;
}

export async function updateTeam(
  teamId: string,
  patch: TeamPatch,
  confirm = false
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const clean: TeamPatch = {};

    if (patch.name !== undefined) {
      const name = String(patch.name).trim();
      if (!name) throw new ActionError("A team needs a name.");
      if (name.length > 40) throw new ActionError("Keep the name to 40 characters.");
      clean.name = name;
    }
    if (patch.color !== undefined) {
      if (!HEX.test(patch.color)) throw new ActionError("Colour must be a hex value like #16BA9F.");
      clean.color = patch.color.toUpperCase();
    }
    if (patch.banner_url !== undefined) {
      const url = patch.banner_url ? String(patch.banner_url).trim() : null;
      if (url && !/^https?:\/\//.test(url)) throw new ActionError("Banner must be an http(s) link.");
      clean.banner_url = url;
    }
    if (patch.pool !== undefined) {
      if (patch.pool !== null && patch.pool !== "A" && patch.pool !== "B") {
        throw new ActionError("Pool must be A or B.");
      }
      clean.pool = patch.pool;
    }
    if (patch.seed !== undefined) {
      if (patch.seed !== null && (!Number.isInteger(patch.seed) || patch.seed < 1 || patch.seed > 6)) {
        throw new ActionError("Seed must be a whole number from 1 to 6.");
      }
      clean.seed = patch.seed;
    }
    if (patch.seed_locked !== undefined) clean.seed_locked = !!patch.seed_locked;
    if (patch.sort_order !== undefined) clean.sort_order = Math.trunc(Number(patch.sort_order));

    const current = check(
      await reader().from("vo_teams").select("*").eq("id", teamId).maybeSingle()
    ) as VoTeam | null;
    if (!current) throw new ActionError("That team no longer exists.", "conflict");

    if (
      current.seed_locked &&
      clean.seed !== undefined &&
      clean.seed !== current.seed &&
      !confirm
    ) {
      throw new ActionError(
        `${current.name}'s seed is locked. Change it anyway?`,
        "needs_confirm"
      );
    }

    check(
      await writer(actor, `Edit team ${current.name}`)
        .from("vo_teams")
        .update(clean)
        .eq("id", teamId)
    );
    return null;
  });
}

/**
 * Link a sign-in account to a team as its captain, or unlink it (null). An
 * account captains at most one team, so linking it here unlinks it elsewhere.
 */
export async function setTeamCaptain(
  teamId: string,
  userId: string | null
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const db = writer(actor, "Set team captain account");

    if (userId) {
      const user = check(
        await db.from("users").select("id, role").eq("id", userId).maybeSingle()
      );
      if (!user) throw new ActionError("That account no longer exists.", "conflict");
      if (user.role !== "captain" && user.role !== "admin") {
        throw new ActionError("Only captain or admin accounts can captain a team.");
      }
      check(
        await db
          .from("vo_teams")
          .update({ captain_user_id: null })
          .eq("captain_user_id", userId)
          .neq("id", teamId)
      );
    }

    check(
      await db.from("vo_teams").update({ captain_user_id: userId }).eq("id", teamId)
    );
    return null;
  });
}

export async function addPlayer(
  teamId: string | null,
  name: string
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const clean = String(name ?? "").trim();
    if (!clean) throw new ActionError("A player needs a name.");

    const db = writer(actor, `Add player ${clean}`);
    const base = db.from("vo_players").select("id", { count: "exact", head: true });
    const { count } = await (teamId ? base.eq("team_id", teamId) : base.is("team_id", null));
    check(
      await db
        .from("vo_players")
        .insert({ team_id: teamId, name: clean, sort_order: (count ?? 0) + 1 })
    );
    return null;
  });
}

export interface PlayerPatch {
  name?: string;
  team_id?: string | null;
  is_captain?: boolean;
}

export async function updatePlayer(
  playerId: string,
  patch: PlayerPatch
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const clean: PlayerPatch = {};
    if (patch.name !== undefined) {
      const name = String(patch.name).trim();
      if (!name) throw new ActionError("A player needs a name.");
      clean.name = name;
    }
    if (patch.team_id !== undefined) clean.team_id = patch.team_id || null;
    if (patch.is_captain !== undefined) clean.is_captain = !!patch.is_captain;

    const db = writer(actor, "Edit player");
    const player = check(
      await db.from("vo_players").select("team_id").eq("id", playerId).maybeSingle()
    );
    if (!player) throw new ActionError("That player no longer exists.", "conflict");

    // One captain per team: naming a new one stands the old one down.
    if (clean.is_captain) {
      const team = clean.team_id !== undefined ? clean.team_id : player.team_id;
      if (team) {
        check(
          await db
            .from("vo_players")
            .update({ is_captain: false })
            .eq("team_id", team)
            .neq("id", playerId)
        );
      }
    }

    check(await db.from("vo_players").update(clean).eq("id", playerId));
    return null;
  });
}

export async function removePlayer(playerId: string): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    check(
      await writer(actor, "Remove player").from("vo_players").delete().eq("id", playerId)
    );
    return null;
  });
}

/** The panic switch. Freezes every captain action; admins keep working. */
export async function setCaptainsFrozen(
  frozen: boolean,
  reason: string | null
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    check(
      await writer(actor, frozen ? "Freeze captain actions" : "Unfreeze captain actions")
        .from("vo_settings")
        .upsert({
          id: 1,
          captains_frozen: !!frozen,
          freeze_reason: frozen ? reason?.trim() || null : null,
          updated_at: new Date().toISOString(),
          updated_by: actor.userId,
        })
    );
    return null;
  });
}

/**
 * Take a game out of the pool, or put it back. Out of the pool means gone
 * from future drafts; drafts that already used it keep it. Refused if it
 * would leave a draft with too few games to run.
 */
export async function setGameActive(gameId: string, active: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireAdmin();
    const db = reader();
    const game = check(await db.from("vo_games").select("*").eq("id", gameId).maybeSingle()) as VoGame | null;
    if (!game) throw new ActionError("That game no longer exists.", "conflict");
    if (!active) {
      const [pool, templates] = await Promise.all([
        db.from("vo_games").select("id").eq("category", game.category).eq("active", true).then(check) as Promise<{ id: string }[]>,
        db.from("vo_draft_templates").select("*").eq("game_category", game.category).then(check) as Promise<VoDraftTemplate[]>,
      ]);
      // Block 1's one secret choice needs three games to choose between;
      // every other draft needs one game per step.
      const needed = Math.max(0, ...templates.map((t) => (t.steps.some((s) => s.type === "agree") ? 3 : t.steps.length)));
      const left = pool.filter((g) => g.id !== gameId).length;
      if (left < needed) throw new ActionError(`That would leave ${left} games, and this draft needs ${needed}.`);
    }
    check(
      await writer(actor, `${active ? "Add" : "Remove"} ${game.name} ${active ? "to" : "from"} the pool`)
        .from("vo_games")
        .update({ active })
        .eq("id", gameId)
    );
    return null;
  });
}
