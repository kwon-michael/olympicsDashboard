// ============================================
// The Virtualympics — shared read queries
// ============================================
// Fetchers for useLive. Each says which tables it reads, so a page can't
// forget to subscribe to one of them: pass the fetcher and its `tables`
// together (see `TEAMS`, below).

import type { SupabaseClient } from "@supabase/supabase-js";
import { rows } from "@/lib/vo/live";
import type {
  VoEarner,
  VoPlayer,
  VoPointsEntry,
  VoSettings,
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

export interface CaptainAccount {
  id: string;
  display_name: string;
  email: string;
  role: string;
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
