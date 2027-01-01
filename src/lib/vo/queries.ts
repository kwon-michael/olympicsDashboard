// ============================================
// The Virtualympics — shared read queries
// ============================================
// Fetchers for useLive. Each says which tables it reads, so a page can't
// forget to subscribe to one of them: pass the fetcher and its `tables`
// together (see `TEAMS`, below).

import type { SupabaseClient } from "@supabase/supabase-js";
import { rows } from "@/lib/vo/live";
import { rankPrelim, type PrelimBest, type RankedBest } from "@/lib/vo/prelim";
import type { UserRole } from "@/lib/types";
import type {
  VoBracketNode,
  VoAdminDuty,
  VoKahoot,
  VoPlanTask,
  VoSnapshot,
  VoDraft,
  VoDraftSecret,
  VoDraftTemplate,
  VoEarner,
  VoGame,
  VoLineup,
  VoMatch,
  VoPlayer,
  VoPointsEntry,
  VoPrelimRun,
  VoSettings,
  VoSpin,
  VoTable,
  VoTeam,
} from "@/lib/vo/types";

export interface TeamWithPlayers extends VoTeam {
  players: VoPlayer[];
}

export interface TeamsData {
  teams: TeamWithPlayers[];
  /** Players not on a team yet (the opening night draft pool). */
  unassigned: VoPlayer[];
}

export const TEAMS = {
  key: "teams",
  tables: ["vo_teams", "vo_players"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<TeamsData> {
    const [teams, players] = await Promise.all([
      supabase.from("vo_teams").select("*").order("sort_order").then(rows<VoTeam[]>),
      supabase.from("vo_players").select("*").order("sort_order").then(rows<VoPlayer[]>),
    ]);
    return {
      teams: teams.map((t) => ({
        ...t,
        players: players.filter((p) => p.team_id === t.id),
      })),
      unassigned: players.filter((p) => !p.team_id),
    };
  },
};

export const SETTINGS = {
  key: "settings",
  tables: ["vo_settings"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<VoSettings | null> {
    return supabase
      .from("vo_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle()
      .then(rows<VoSettings | null>);
  },
};

export interface ConfigCounts {
  games: number;
  earners: number;
  templates: number;
  teams: number;
}

export const CONFIG_COUNTS = {
  key: "config-counts",
  tables: ["vo_games", "vo_earners", "vo_draft_templates", "vo_teams"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<ConfigCounts> {
    const count = async (table: string) => {
      const { count, error } = await supabase
        .from(table)
        .select("*", { count: "exact", head: true });
      if (error) throw new Error(error.message);
      return count ?? 0;
    };
    const [games, earners, templates, teams] = await Promise.all([
      count("vo_games"),
      count("vo_earners"),
      count("vo_draft_templates"),
      count("vo_teams"),
    ]);
    return { games, earners, templates, teams };
  },
};

export interface LedgerData {
  teams: VoTeam[];
  /** Every entry, newest first, voided ones included. */
  entries: VoPointsEntry[];
  earners: VoEarner[];
}

/** The standings and the ledger behind them. Public, voided entries and all. */
export const LEDGER = {
  key: "ledger",
  tables: ["vo_teams", "vo_points", "vo_earners"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<LedgerData> {
    const [teams, entries, earners] = await Promise.all([
      supabase.from("vo_teams").select("*").order("sort_order").then(rows<VoTeam[]>),
      supabase
        .from("vo_points")
        .select("*")
        .order("created_at", { ascending: false })
        .then(rows<VoPointsEntry[]>),
      supabase.from("vo_earners").select("*").order("sort_order").then(rows<VoEarner[]>),
    ]);
    return { teams, entries, earners };
  },
};

/** Display names for a set of account ids (who entered or voided points). */
export async function fetchUserNames(
  supabase: SupabaseClient,
  ids: string[]
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const users = await supabase
    .from("users")
    .select("id, display_name")
    .in("id", ids)
    .then(rows<{ id: string; display_name: string }[]>);
  return new Map(users.map((u) => [u.id, u.display_name]));
}

export interface Account {
  id: string;
  display_name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface CaptainAccount {
  id: string;
  display_name: string;
  email: string;
  role: string;
}

/** The teams without their players. */
export async function fetchTeamsOnly(supabase: SupabaseClient): Promise<VoTeam[]> {
  return supabase.from("vo_teams").select("*").order("sort_order").then(rows<VoTeam[]>);
}

/** Every account. Only admins get more than their own back (RLS). */
export async function fetchAccounts(supabase: SupabaseClient): Promise<Account[]> {
  return supabase
    .from("users")
    .select("id, display_name, email, role, created_at")
    .order("display_name")
    .then(rows<Account[]>);
}

/** Torch Run: everyone's best, best first. Signed-in accounts only. */
export const PRELIM = {
  key: "prelim",
  tables: ["vo_prelim_runs"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<RankedBest[]> {
    return rankPrelim(await supabase.from("vo_prelim_best").select("*").then(rows<PrelimBest[]>));
  },
};

/** The RESET tab's save points, newest first, without their data. Admins only (RLS). */
export const SNAPSHOTS = {
  key: "snapshots",
  tables: ["vo_snapshots"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<VoSnapshot[]> {
    return supabase
      .from("vo_snapshots")
      .select("id, label, kind, created_at, created_by_name, summary")
      .order("created_at", { ascending: false })
      .then(rows<VoSnapshot[]>);
  },
};

/** The PLAN tab: who holds each admin duty, and the to-do list. Admins only (RLS). */
export const PLAN = {
  key: "plan",
  tables: ["vo_admin_duties", "vo_plan_tasks"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<{ duties: VoAdminDuty[]; tasks: VoPlanTask[] }> {
    const [duties, tasks] = await Promise.all([
      supabase.from("vo_admin_duties").select("*").then(rows<VoAdminDuty[]>),
      supabase.from("vo_plan_tasks").select("*").order("sort_order").order("created_at").then(rows<VoPlanTask[]>),
    ]);
    return { duties, tasks };
  },
};

/** The Kahoot list, in the order it was entered. Admins only (RLS). */
export const KAHOOT = {
  key: "kahoot",
  tables: ["vo_kahoot"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<VoKahoot[]> {
    return supabase.from("vo_kahoot").select("*").order("sort_order").then(rows<VoKahoot[]>);
  },
};

/** One player's finished runs, best first, removed ones included. Admins only (RLS). */
export async function fetchPlayerRuns(supabase: SupabaseClient, userId: string): Promise<VoPrelimRun[]> {
  return supabase
    .from("vo_prelim_runs")
    .select("*")
    .eq("user_id", userId)
    .not("finished_at", "is", null)
    .order("score", { ascending: false })
    .then(rows<VoPrelimRun[]>);
}

/** Scores an admin took down. */
export async function fetchRemovedRuns(supabase: SupabaseClient): Promise<VoPrelimRun[]> {
  return supabase
    .from("vo_prelim_runs")
    .select("*")
    .eq("removed", true)
    .order("score", { ascending: false })
    .then(rows<VoPrelimRun[]>);
}

/** Accounts that can be linked to a team as its captain. */
export async function fetchCaptainAccounts(
  supabase: SupabaseClient
): Promise<CaptainAccount[]> {
  return supabase
    .from("users")
    .select("id, display_name, email, role")
    .in("role", ["captain", "admin"])
    .order("display_name")
    .then(rows<CaptainAccount[]>);
}

// ---- Matches and drafts ----

export interface MatchesData {
  matches: VoMatch[];
  /** Each match's draft, by match id. */
  drafts: Map<string, VoDraft>;
  teams: VoTeam[];
  games: VoGame[];
}

/** Every match, with its draft. Public. */
export const MATCHES = {
  key: "matches",
  tables: ["vo_matches", "vo_drafts", "vo_teams", "vo_games"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<MatchesData> {
    const [matches, drafts, teams, games] = await Promise.all([
      supabase
        .from("vo_matches")
        .select("*")
        .order("block")
        .order("round")
        .order("scheduled_at", { nullsFirst: false })
        .order("created_at")
        .then(rows<VoMatch[]>),
      supabase.from("vo_drafts").select("*").then(rows<VoDraft[]>),
      supabase.from("vo_teams").select("*").order("sort_order").then(rows<VoTeam[]>),
      supabase.from("vo_games").select("*").order("sort_order").then(rows<VoGame[]>),
    ]);
    return { matches, drafts: new Map(drafts.map((d) => [d.match_id, d])), teams, games };
  },
};

export interface DraftData {
  draft: VoDraft;
  match: VoMatch;
  template: VoDraftTemplate;
  teams: VoTeam[];
  /** The draft's pool: every game of the template's category, active or not. */
  pool: VoGame[];
  /** The draft's spins, newest first. */
  spins: VoSpin[];
}

/** One draft and everything its board shows. Public. */
export const DRAFT = {
  key: (id: string) => ["draft", id],
  tables: ["vo_drafts", "vo_matches", "vo_draft_templates", "vo_teams", "vo_games", "vo_spins"] as VoTable[],
  async fetch(supabase: SupabaseClient, id: string): Promise<DraftData | null> {
    const draft = await supabase.from("vo_drafts").select("*").eq("id", id).maybeSingle().then(rows<VoDraft | null>);
    if (!draft) return null;
    const [match, template, teams, spins] = await Promise.all([
      supabase.from("vo_matches").select("*").eq("id", draft.match_id).single().then(rows<VoMatch>),
      supabase.from("vo_draft_templates").select("*").eq("id", draft.template_id).single().then(rows<VoDraftTemplate>),
      supabase.from("vo_teams").select("*").order("sort_order").then(rows<VoTeam[]>),
      supabase
        .from("vo_spins")
        .select("*")
        .eq("draft_id", id)
        .order("created_at", { ascending: false })
        .then(rows<VoSpin[]>),
    ]);
    const pool = await supabase
      .from("vo_games")
      .select("*")
      .eq("category", template.game_category)
      .order("sort_order")
      .then(rows<VoGame[]>);
    return { draft, match, template, teams, pool, spins };
  },
};

/**
 * This account's own hidden choices in a draft. RLS returns only the rows the
 * viewer may see: their own team's as a captain, both as an admin, none to
 * anyone else.
 */
export const MY_SECRETS = {
  key: (draftId: string, userId: string) => ["secrets", draftId, userId],
  tables: ["vo_draft_secrets", "vo_drafts"] as VoTable[],
  async fetch(supabase: SupabaseClient, draftId: string): Promise<VoDraftSecret[]> {
    return supabase.from("vo_draft_secrets").select("*").eq("draft_id", draftId).then(rows<VoDraftSecret[]>);
  },
};

/** The most recent free spin, for the spinner screen. */
export const LATEST_ADHOC_SPIN = {
  key: "latest-adhoc-spin",
  tables: ["vo_spins"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<VoSpin | null> {
    return supabase
      .from("vo_spins")
      .select("*")
      .eq("purpose", "adhoc")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(rows<VoSpin | null>);
  },
};

export interface DuelsData {
  teams: TeamWithPlayers[];
  duels: VoMatch[];
  block2: VoMatch[];
  /** Duel drafts by match id. */
  drafts: Map<string, VoDraft>;
  /** The draw's live spins, newest first. */
  drawSpins: VoSpin[];
  /** Only what RLS lets this viewer see: their own team's, an admin's all, revealed ones for everyone. */
  lineups: VoLineup[];
  games: VoGame[];
}

/** Duel Night: the draw, the duels, their lineups, and Block 2 as drawn. */
export const DUELS = {
  key: (viewer: string) => ["duels", viewer],
  tables: ["vo_teams", "vo_players", "vo_matches", "vo_drafts", "vo_spins", "vo_lineups", "vo_games"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<DuelsData> {
    const [{ teams }, matches, drafts, drawSpins, lineups, games] = await Promise.all([
      TEAMS.fetch(supabase),
      supabase.from("vo_matches").select("*").in("block", ["duel", "block2"]).order("round").order("created_at").then(rows<VoMatch[]>),
      supabase.from("vo_drafts").select("*").then(rows<VoDraft[]>),
      supabase
        .from("vo_spins")
        .select("*")
        .eq("purpose", "duel_draw")
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .then(rows<VoSpin[]>),
      supabase.from("vo_lineups").select("*").then(rows<VoLineup[]>),
      supabase.from("vo_games").select("*").eq("category", "duel").order("sort_order").then(rows<VoGame[]>),
    ]);
    const duels = matches.filter((m) => m.block === "duel" && m.status !== "cancelled");
    const duelIds = new Set(duels.map((m) => m.id));
    return {
      teams,
      duels,
      block2: matches.filter((m) => m.block === "block2" && m.status !== "cancelled"),
      drafts: new Map(drafts.filter((d) => duelIds.has(d.match_id)).map((d) => [d.match_id, d])),
      drawSpins,
      lineups,
      games,
    };
  },
};

export interface BracketData {
  nodes: VoBracketNode[];
  teams: VoTeam[];
  games: VoGame[];
  /** For seeding from the standings. */
  entries: Pick<VoPointsEntry, "team_id" | "amount" | "block" | "voided">[];
}

/** Finals Day: the bracket's stored nodes and what it needs to draw them. Public. */
export const BRACKET = {
  key: "bracket",
  tables: ["vo_bracket_nodes", "vo_teams", "vo_games", "vo_points"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<BracketData> {
    const [nodes, teams, games, entries] = await Promise.all([
      supabase.from("vo_bracket_nodes").select("*").then(rows<VoBracketNode[]>),
      supabase.from("vo_teams").select("*").order("sort_order").then(rows<VoTeam[]>),
      supabase.from("vo_games").select("*").eq("category", "finals").order("sort_order").then(rows<VoGame[]>),
      supabase.from("vo_points").select("team_id, amount, block, voided").eq("voided", false).then(rows<BracketData["entries"]>),
    ]);
    return { nodes, teams, games, entries };
  },
};

/** Every game and points earner, for the format and games pages. */
export const EVENT_INFO = {
  key: "event-info",
  tables: ["vo_games", "vo_earners"] as VoTable[],
  async fetch(supabase: SupabaseClient): Promise<{ games: VoGame[]; earners: VoEarner[] }> {
    const [games, earners] = await Promise.all([
      supabase.from("vo_games").select("*").order("sort_order").then(rows<VoGame[]>),
      supabase.from("vo_earners").select("*").order("sort_order").then(rows<VoEarner[]>),
    ]);
    return { games, earners };
  },
};

/** The team this account captains, if any. */
export async function fetchMyTeamId(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const t = await supabase
    .from("vo_teams")
    .select("id")
    .eq("captain_user_id", userId)
    .maybeSingle()
    .then(rows<{ id: string } | null>);
  return t?.id ?? null;
}
