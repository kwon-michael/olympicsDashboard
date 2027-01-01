// ============================================
// The Virtualympics — row and config types
// ============================================
// One type per table in supabase/virtualympics.sql, named for what it holds
// rather than for the table. Columns are snake_case because these are the rows
// exactly as Supabase returns them.

export type Pool = "A" | "B";
export type GameCategory = "block1" | "block2" | "duel" | "finals";
export type InstallType = "browser" | "discord" | "install" | "switch";
export type PointsBlock = "block1" | "block2" | "block3" | "conduct";

/**
 * The blocks in the order they're played. The keys are older than the week's
 * current order: "block3" holds the duels (now Block 2, Wed–Thu) and "block2"
 * the squad games (now Block 3, Fri). Only the labels moved, so nothing
 * stored had to change.
 */
export const POINTS_BLOCKS: { key: PointsBlock; label: string }[] = [
  { key: "block1", label: "Block 1" },
  { key: "block3", label: "Block 2: Duels" },
  { key: "block2", label: "Block 3: Squads" },
  { key: "conduct", label: "Conduct" },
];

export interface VoTeam {
  id: string;
  name: string;
  color: string;
  banner_url: string | null;
  pool: Pool | null;
  captain_user_id: string | null;
  seed: number | null;
  seed_locked: boolean;
  sort_order: number;
  created_at: string;
  /** The admin who looks after this team on match nights. Missing until migrate_schedule.sql runs. */
  manager?: string | null;
}

export interface VoPlayer {
  id: string;
  team_id: string | null;
  name: string;
  is_captain: boolean;
  sort_order: number;
  created_at: string;
}

export interface VoGame {
  id: string;
  name: string;
  category: GameCategory;
  players_per_side: number | null;
  install: InstallType;
  win_condition: string | null;
  active: boolean;
  sort_order: number;
}

export interface VoEarner {
  key: string;
  label: string;
  points: number;
  block: PointsBlock;
  /** How often it can be earned, for display: per match, per show, per day. */
  per: "match" | "show" | "day" | null;
  active: boolean;
  sort_order: number;
}

// ---- Draft templates ----

export type StepType = "ban" | "pick" | "random" | "agree";

/**
 * Who acts on a step. `high` and `low` are the seeds as locked when the draft
 * started; `both` is a simultaneous hidden submission; `spin` is the spinner.
 */
export type StepActor = "high" | "low" | "both" | "spin";

export interface TemplateStep {
  type: StepType;
  actor: StepActor;
  /**
   * A step that only happens in some series. `series_tied` = only when the
   * games already played are split evenly (Block 2's game 3 at 1-1).
   */
  when?: "series_tied";
  /** For pick steps: which game of the series this pick sets (1-based). */
  game?: number;
}

export interface TemplateOptions {
  /** A captain on the match may trigger this template's random steps. */
  captainCanSpin?: boolean;
  /**
   * Bans and picks are locked in with a short window to take them back, and
   * revealed to everyone once final. (Secret "agree" steps always work this way.)
   */
  lockIn?: boolean;
  /** Seconds a lock-in can be taken back for (default: 5 for duels, 10 otherwise). */
  lockInSeconds?: number;
}

export interface VoDraftTemplate {
  id: string;
  name: string;
  game_category: GameCategory;
  steps: TemplateStep[];
  options: TemplateOptions;
}

// ---- Matches and drafts ----

export type MatchBlock = GameCategory;
export type MatchStatus =
  | "scheduled"
  | "drafting"
  | "ready"
  | "live"
  | "final"
  | "cancelled";

export interface VoMatch {
  id: string;
  block: MatchBlock;
  round: number;
  team_a_id: string | null;
  team_b_id: string | null;
  status: MatchStatus;
  score_a: number | null;
  score_b: number | null;
  winner_team_id: string | null;
  result: Record<string, unknown>;
  scheduled_at: string | null;
  confirmed: boolean;
  created_at: string;
}

export type DraftStatus = "pending" | "in_progress" | "paused" | "locked";

/** A template step as it runs: the template's fields plus what happened. */
export interface DraftStep extends TemplateStep {
  index: number;
  /** The team acting, resolved from high/low at draft start. NULL for spins. */
  acting_team_id: string | null;
  game_id: string | null;
  /** 'skipped' when a conditional step didn't happen (e.g. a 2-0 series). */
  status: "pending" | "done" | "skipped";
  acted_by: string | null;
  acted_at: string | null;
  overridden_by: string | null;
  spin_id: string | null;
  /** Block 1: both hidden choices, copied here once both were in. */
  choices?: Record<string, string>;
}

export interface VoDraft {
  id: string;
  match_id: string;
  template_id: string;
  status: DraftStatus;
  steps: DraftStep[];
  current_step_index: number;
  high_seed_team_id: string | null;
  low_seed_team_id: string | null;
  lineups_revealed_at: string | null;
  swap_window_open: boolean;
  lineups_locked_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface VoDraftSecret {
  id: string;
  draft_id: string;
  step_index: number;
  team_id: string;
  game_id: string;
  submitted_by: string | null;
  submitted_at: string;
}

export interface VoLineup {
  id: string;
  draft_id: string;
  team_id: string;
  assignments: Record<string, string>;
  submitted_at: string | null;
  revealed: boolean;
}

export interface VoSwapToken {
  id: string;
  draft_id: string;
  team_id: string;
  used: boolean;
  used_at: string | null;
  detail: Record<string, unknown> | null;
}

// ---- Points ----

export interface VoPointsEntry {
  id: string;
  team_id: string;
  amount: number;
  earner_key: string | null;
  block: PointsBlock;
  match_id: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
  voided: boolean;
  voided_at: string | null;
  voided_by: string | null;
  /** Shared by every entry written in one save; NULL on older entries. */
  batch_id: string | null;
}

// ---- Spins ----

export interface SpinOption {
  id: string;
  label: string;
  color?: string;
}

export interface VoSpin {
  id: string;
  purpose: "draft_step" | "duel_draw" | "adhoc";
  options: SpinOption[];
  result_index: number;
  nonce: string;
  started_at: string;
  duration_ms: number;
  triggered_by: string | null;
  draft_id: string | null;
  step_index: number | null;
  status: "active" | "replaced" | "overridden" | "cleared";
  replaced_by: string | null;
  created_at: string;
}

// ---- Finals bracket ----

export interface VoBracketNode {
  id: string;
  round: "opening" | "winners" | "losers" | "grand";
  slot: number;
  game_id: string | null;
  team_ids: string[];
  winner_team_id: string | null;
  winner_goes_to: string | null;
  loser_goes_to: string | null;
  data: Record<string, unknown>;
  updated_at: string;
}

// ---- Settings and audit ----

export interface VoSettings {
  id: 1;
  captains_frozen: boolean;
  freeze_reason: string | null;
  /** When Torch Run scores count. Null = no limit on that side. */
  prelim_opens_at: string | null;
  prelim_closes_at: string | null;
  /** Torch Run hidden from everyone but admins. Missing until migrate_torch_hidden.sql runs. */
  torch_hidden?: boolean;
  updated_at: string;
  updated_by: string | null;
}

/** One run of Torch Run. Unfinished until finished_at is set. */
export type AdminDuty = "logistics" | "broadcast";

/** Which admin holds a duty. Admins only. */
export interface VoAdminDuty {
  duty: AdminDuty;
  user_id: string | null;
  updated_at: string;
}

/** One thing to do on the PLAN tab. Admins only. */
export interface VoPlanTask {
  id: string;
  key: string | null;
  title: string;
  duty: AdminDuty | "both" | null;
  due: string | null;
  done: boolean;
  done_by: string | null;
  done_by_name: string | null;
  done_at: string | null;
  sort_order: number;
  created_at: string;
}

/** A save point on the RESET tab, without its data. Admins only. */
export interface VoSnapshot {
  id: string;
  label: string;
  kind: "save" | "auto";
  created_at: string;
  created_by_name: string | null;
  summary: Record<string, number>;
}

/** A player's Kahoot score, for picking captains. Admins only. */
export interface VoKahoot {
  id: string;
  name: string;
  user_id: string | null;
  score: number | null;
  opted_out: boolean;
  sort_order: number;
}

export interface VoPrelimRun {
  id: string;
  user_id: string;
  player_name: string;
  seed: number;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  score: number | null;
  ticks: number | null;
  embers: number | null;
  flagged: boolean;
  removed: boolean;
}

export interface VoAuditEntry {
  id: string;
  request_id: string | null;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  table_name: string;
  row_id: string | null;
  op: "INSERT" | "UPDATE" | "DELETE";
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string;
}

/** Every table the live hook can subscribe to. */
export type VoTable =
  | "vo_teams"
  | "vo_players"
  | "vo_games"
  | "vo_earners"
  | "vo_draft_templates"
  | "vo_matches"
  | "vo_drafts"
  | "vo_draft_secrets"
  | "vo_lineups"
  | "vo_swap_tokens"
  | "vo_points"
  | "vo_spins"
  | "vo_bracket_nodes"
  | "vo_settings"
  | "vo_prelim_runs"
  | "vo_kahoot"
  | "vo_admin_duties"
  | "vo_plan_tasks"
  | "vo_snapshots"
  | "vo_audit";
