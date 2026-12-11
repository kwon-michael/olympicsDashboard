// ============================================
// The Virtualympics — default event config
// ============================================
// The official format, written down once. An admin loads this into the
// database from the control panel ("Load defaults"), which inserts only what
// isn't there yet; from then on the database is the source of truth and the
// organiser edits it there, without a code change.
//
// The tests read this file too, so the rules the engine is tested against are
// the rules the event starts with.

import type {
  TemplateStep,
  VoDraftTemplate,
  VoEarner,
  VoGame,
} from "@/lib/vo/types";

type Seed<T> = Omit<T, "sort_order">;

// ---- Games ----
//
// Players per side and install type for the squad and finals games are best
// guesses and are meant to be corrected in the control panel.

const BLOCK1_GAMES: Seed<VoGame>[] = [
  { id: "lol", name: "League of Legends", category: "block1", players_per_side: 5, install: "install", win_condition: "Destroy the enemy Nexus.", active: true },
  { id: "valorant", name: "Valorant", category: "block1", players_per_side: 5, install: "install", win_condition: "First to 13 rounds.", active: true },
  { id: "overwatch2", name: "Overwatch 2", category: "block1", players_per_side: 5, install: "install", win_condition: "Win the map.", active: true },
];

const BLOCK2_GAMES: Seed<VoGame>[] = [
  { id: "rocket-league", name: "Rocket League", category: "block2", players_per_side: 3, install: "install", win_condition: "Most goals at full time.", active: true },
  { id: "bobble-league", name: "Bobble League", category: "block2", players_per_side: 5, install: "install", win_condition: "Most goals at full time.", active: true },
  { id: "codenames", name: "Codenames (horsepaste)", category: "block2", players_per_side: 5, install: "browser", win_condition: "Find all your agents first.", active: true },
  { id: "trackmania", name: "Trackmania", category: "block2", players_per_side: 5, install: "install", win_condition: "Best combined time.", active: true },
];

const DUEL_GAMES: Seed<VoGame>[] = [
  { id: "battleship", name: "Battleship (bloob.io)", category: "duel", players_per_side: 1, install: "browser", win_condition: "Sink every ship.", active: true },
  { id: "colonist", name: "colonist.io", category: "duel", players_per_side: 1, install: "browser", win_condition: "First to the target victory points.", active: true },
  { id: "wordle", name: "Wordle Unlimited", category: "duel", players_per_side: 1, install: "browser", win_condition: "Fewer guesses wins.", active: true },
  { id: "chess", name: "Chess (chess.com)", category: "duel", players_per_side: 1, install: "browser", win_condition: "Checkmate, or win on time.", active: true },
  { id: "tetris", name: "Tetris (tetr.io)", category: "duel", players_per_side: 1, install: "browser", win_condition: "Last one standing.", active: true },
  { id: "letter-league", name: "Letter League", category: "duel", players_per_side: 1, install: "discord", win_condition: "Highest score.", active: false },
  { id: "pokemon-showdown", name: "Pokemon Showdown", category: "duel", players_per_side: 1, install: "browser", win_condition: "Faint every opposing Pokemon.", active: true },
  { id: "typeracer", name: "TypeRacer", category: "duel", players_per_side: 1, install: "browser", win_condition: "Finish the race first.", active: true },
  { id: "krunker", name: "Krunker.io", category: "duel", players_per_side: 1, install: "browser", win_condition: "Most kills.", active: false },
  { id: "osu", name: "Osu!", category: "duel", players_per_side: 1, install: "install", win_condition: "Highest score.", active: true },
  { id: "brawlhalla", name: "Brawlhalla", category: "duel", players_per_side: 1, install: "install", win_condition: "Take every stock.", active: true },
];

const FINALS_GAMES: Seed<VoGame>[] = [
  { id: "group-krillion", name: "Group Krillion", category: "finals", players_per_side: 5, install: "install", win_condition: "Win the round.", active: true },
  { id: "smash-kart", name: "Smash & Kart", category: "finals", players_per_side: 5, install: "switch", win_condition: "Win the round.", active: true },
  { id: "pico-park", name: "Pico Park", category: "finals", players_per_side: 5, install: "install", win_condition: "Fastest run; the slowest team is out.", active: true },
  { id: "jeopardy", name: "Jeopardy", category: "finals", players_per_side: 5, install: "browser", win_condition: "Highest score.", active: true },
];

export const DEFAULT_GAMES: VoGame[] = [
  ...BLOCK1_GAMES,
  ...BLOCK2_GAMES,
  ...DUEL_GAMES,
  ...FINALS_GAMES,
].map((g, i) => ({ ...g, sort_order: i + 1 }));

// ---- Points earners ----
//
// Keys are stable: result entry refers to them by key, so renaming a label or
// changing a value is safe and changing a key is not.

export const DEFAULT_EARNERS: VoEarner[] = (
  [
    // Block 1
    { key: "b1_match_win", label: "Match win", points: 10, block: "block1", per: "match" },
    { key: "b1_match_loss", label: "Match loss", points: 3, block: "block1", per: "match" },
    { key: "lol_most_gold", label: "LoL: most gold earned in the match", points: 2, block: "block1", per: "match" },
    { key: "lol_pentakill", label: "LoL: pentakill", points: 3, block: "block1", per: null },
    { key: "val_mvp", label: "Valorant: match MVP", points: 2, block: "block1", per: "match" },
    { key: "val_most_assists", label: "Valorant: most assists", points: 2, block: "block1", per: "match" },
    { key: "val_ace", label: "Valorant: ace", points: 3, block: "block1", per: null },
    { key: "ow_most_elims", label: "OW: most elims", points: 1, block: "block1", per: "match" },
    { key: "ow_potg", label: "OW: Play of the Game", points: 2, block: "block1", per: "match" },
    { key: "ow_most_healing", label: "OW: most healing", points: 1, block: "block1", per: "match" },
    { key: "ow_most_damage", label: "OW: most damage", points: 1, block: "block1", per: "match" },
    // Block 2
    { key: "b2_series_win", label: "Series win", points: 8, block: "block2", per: "match" },
    { key: "b2_game_win", label: "Each game won inside a series", points: 2, block: "block2", per: null },
    { key: "b2_sweep", label: "Series sweep (2-0)", points: 2, block: "block2", per: "match" },
    { key: "tm_fastest_lap", label: "Trackmania fastest lap of the block", points: 3, block: "block2", per: null },
    // Block 3: Duel Night and Fall Guys
    { key: "duel_win", label: "Each duel won", points: 3, block: "block3", per: null },
    { key: "duel_series_win", label: "Duel series win (3+ duels)", points: 6, block: "block3", per: "match" },
    { key: "duel_sweep", label: "Duel sweep (5-0)", points: 2, block: "block3", per: "match" },
    { key: "fg_qualify_r1", label: "Fall Guys: each player qualifying out of round 1", points: 1, block: "block3", per: "show" },
    { key: "fg_final_round", label: "Fall Guys: each player reaching the final round", points: 1, block: "block3", per: "show" },
    { key: "fg_crown", label: "Fall Guys: your player wins the crown", points: 4, block: "block3", per: "show" },
    { key: "fg_most_alive", label: "Fall Guys: most players alive entering the final", points: 2, block: "block3", per: "show" },
    { key: "fg_all_five", label: "Fall Guys: all five qualify out of round 1", points: 2, block: "block3", per: "show" },
    // Conduct
    { key: "c_branding", label: "Team branding done on time", points: 2, block: "conduct", per: null },
    { key: "c_full_team", label: "Full team on time", points: 2, block: "conduct", per: "day" },
    { key: "c_checkin", label: "Daily check-in complete", points: 2, block: "conduct", per: "day" },
    { key: "c_installs", label: "Duel installs confirmed by Friday 6:00 PM", points: 2, block: "conduct", per: null },
    { key: "c_late", label: "Late to a match", points: -2, block: "conduct", per: "match" },
    { key: "c_short", label: "Short-handed match", points: -3, block: "conduct", per: "match" },
    { key: "c_no_show", label: "No-show, no sub", points: -5, block: "conduct", per: "match" },
  ] satisfies Omit<VoEarner, "sort_order" | "active">[]
).map((e, i) => ({ ...e, active: true, sort_order: i + 1 }));

// ---- Draft templates ----

const BLOCK1_STEPS: TemplateStep[] = [{ type: "agree", actor: "both", game: 1 }];

const BLOCK2_STEPS: TemplateStep[] = [
  { type: "pick", actor: "high", game: 1 },
  { type: "pick", actor: "low", game: 2 },
  { type: "random", actor: "spin", game: 3, when: "series_tied" },
];

const DUEL_STEPS: TemplateStep[] = [
  { type: "ban", actor: "high" },
  { type: "ban", actor: "low" },
  { type: "pick", actor: "low", game: 1 },
  { type: "pick", actor: "high", game: 2 },
  { type: "pick", actor: "low", game: 3 },
  { type: "pick", actor: "high", game: 4 },
  { type: "random", actor: "spin", game: 5 },
];

export const DEFAULT_TEMPLATES: VoDraftTemplate[] = [
  {
    id: "block1",
    name: "Block 1: Main Games (5v5)",
    game_category: "block1",
    steps: BLOCK1_STEPS,
    options: {},
  },
  {
    id: "block2",
    name: "Block 2: Squad Games (best of 3)",
    game_category: "block2",
    steps: BLOCK2_STEPS,
    // Either captain may spin for game 3; it lands as the game to be played.
    options: { captainCanSpin: true, lockIn: true },
  },
  {
    id: "duel",
    name: "Duel Night (1v1, best of 5)",
    game_category: "duel",
    steps: DUEL_STEPS,
    options: { captainCanSpin: false, lockIn: true, lockInSeconds: 5 },
  },
];

// ---- Placeholder teams ----
//
// Six teams of five until the opening night draft fills in the real ones. The
// first player on each team is its captain.

const PLACEHOLDER_COLORS = [
  "#16BA9F", // signal teal
  "#2B6FF1", // beacon blue
  "#F2C14E", // amber
  "#E4572E", // vermilion
  "#A35BE8", // violet
  "#E9DEC1", // bone
];

export const PLACEHOLDER_TEAMS = PLACEHOLDER_COLORS.map((color, i) => ({
  name: `Team ${i + 1}`,
  color,
  sort_order: i + 1,
  players: Array.from({ length: 5 }, (_, p) => ({
    name: `T${i + 1} Player ${p + 1}`,
    is_captain: p === 0,
    sort_order: p + 1,
  })),
}));
