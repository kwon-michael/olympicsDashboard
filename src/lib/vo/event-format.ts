// ============================================
// The event format, as published (Virtualympics_Format.pdf)
// ============================================
// The words on /format live here, so the organizer can change them without
// touching the page. Game lists and point values are NOT here: the page reads
// them live from vo_games and vo_earners, so they always match what's scored.

import type { PixelSpriteName } from "@/components/v2/pixel-icons";
import type { GameCategory } from "@/lib/vo/types";

export const EVENT = {
  name: "THE VIRTUALYMPICS",
  dates: "3–9 JAN 2027",
  tagline: "A WEEK-LONG TEAM GAMING TOURNAMENT",
  stats: [
    { value: "30", label: "PLAYERS" },
    { value: "6", label: "TEAMS OF 5" },
    { value: "7", label: "NIGHTS" },
    { value: "1", label: "CHAMPION" },
  ],
  where: [
    { strong: "5 NIGHTS ONLINE", rest: "DISCORD, 7:30–10:30 PM" },
    { strong: "2 NIGHTS IN PERSON", rest: "DRAFT + FINALS" },
  ],
};

export interface ScheduleDay {
  day: string;
  tag: string;
  label: string;
  sprite: PixelSpriteName;
  href?: string;
  highlight?: boolean;
}

export const SCHEDULE: ScheduleDay[] = [
  { day: "SUN 3", tag: "LIVE", label: "CAPTAINS + DRAFT", sprite: "users", href: "/teams" },
  { day: "MON 4", tag: "B1", label: "MAIN GAMES", sprite: "gamepad", href: "/matches" },
  { day: "TUE 5", tag: "B1", label: "MAIN GAMES", sprite: "gamepad", href: "/matches" },
  { day: "WED 6", tag: "DRAW", label: "DUEL DRAW", sprite: "dice", href: "/duels" },
  { day: "THU 7", tag: "B2", label: "SQUADS", sprite: "gamepad", href: "/matches" },
  { day: "FRI 8", tag: "B3", label: "DUELS + FALL GUYS", sprite: "swords", href: "/duels" },
  { day: "SAT 9", tag: "FINALS", label: "FINALS DAY", sprite: "crown", href: "/bracket", highlight: true },
];

export const HOW_IT_WORKS: { n: string; title: string; sub: string; body: string; sprite: PixelSpriteName }[] = [
  {
    n: "01",
    title: "DRAFT",
    sub: "6 TEAMS OF 5",
    body: "Play Torch Run and the Kahoot to put yourself in the running for captain. The 6 captains then draft their squads on opening night, and your team's locked in for the week.",
    sprite: "users",
  },
  {
    n: "02",
    title: "PLAY",
    sub: "3 BLOCKS ONLINE",
    body: "Monday to Friday, you'll take on the other teams in 5v5s, squad games and 1v1 duels.",
    sprite: "gamepad",
  },
  {
    n: "03",
    title: "SCORE",
    sub: "POINTS SET SEEDS",
    body: "Wins and bonuses rack up points for your team. Your total decides your seed (1–6) for Finals Day.",
    sprite: "coin",
  },
  {
    n: "04",
    title: "FINALS",
    sub: "DOUBLE ELIMINATION",
    body: "Everyone's in on Saturday. Lose once and you drop to the losers bracket. Win the Grand Final and it's yours.",
    sprite: "crown",
  },
];

/** The asterisk on the whole page. */
export const FORMAT_NOTE = "The format can change at any time, at the admins' discretion.";

/** How captains get picked, and what the draft is like. */
export const CAPTAINS_DRAFT: string[] = [
  "Your Torch Run and Kahoot scores are added together. The top 6 become captains.",
  "Don't want to be a captain? Tell an admin before the Kahoot starts. After that, you're in the running.",
  "Not enough people in the running to fill all 6 spots? The admins pick the rest of the captains.",
  "This isn't your usual draft. Expect a few twists to spice things up on the night.",
];

/** If there's one player too few, one team plays with 4: who, and how. */
export const SHORT_TEAM: string[] = [
  "One team plays with 4. Going short comes with its own advantages and disadvantages.",
  "The 1st captain decides whether to take the 4-player team. Pass, and it's the 2nd captain's call, then the 3rd, and so on.",
  "Nobody takes it? The 6th captain's team is the one with 4.",
];

/** What the team with 4 does in each block. */
export const SHORT_HANDED: { when: string; body: string }[] = [
  {
    when: "MAIN GAMES",
    body: "You choose: pick a sub from another team, have an admin play, or go with nobody. A sub earns their own team +1, plus the win or loss points from that match.",
  },
  { when: "SQUAD GAMES", body: "No subs. One of your players plays twice." },
  { when: "DUELS", body: "No subs. One of your players takes on two duels." },
];

export interface BlockInfo {
  n: string;
  title: string;
  when: string;
  format: string;
  body: string;
  sprite: PixelSpriteName;
  /** Games listed live from vo_games. */
  category: GameCategory;
  /** Games that aren't in vo_games but are part of the block. */
  extraGames?: string[];
  /** Point lines, read live from vo_earners by key. */
  points: { label: string; key: string }[];
}

export const BLOCKS: BlockInfo[] = [
  {
    n: "01",
    title: "MAIN GAMES",
    when: "MON 4 + TUE 5",
    format: "5V5",
    body: "You play the other 2 teams in your pool. Both captains pick a game. Same pick? Play it. Different picks? You're playing the one nobody chose.",
    sprite: "gamepad",
    category: "block1",
    points: [
      { label: "WIN", key: "b1_match_win" },
      { label: "LOSS", key: "b1_match_loss" },
    ],
  },
  {
    n: "02",
    title: "SQUAD GAMES",
    when: "THU 7",
    format: "BEST OF 3",
    body: "You face 2 teams from the other pool. Higher seed picks game 1, lower seed picks game 2, and if it's 1-1, game 3 is up to luck.",
    sprite: "gamepad",
    category: "block2",
    points: [
      { label: "SERIES", key: "b2_series_win" },
      { label: "EACH GAME", key: "b2_game_win" },
    ],
  },
  {
    n: "03",
    title: "DUELS + FALL GUYS",
    when: "FRI 8",
    format: "1V1",
    body: "Everyone plays one 1v1 duel. Then all of you jump into Fall Guys together.",
    sprite: "swords",
    category: "duel",
    extraGames: ["FALL GUYS"],
    points: [
      { label: "DUEL WIN", key: "duel_win" },
      { label: "CROWN", key: "fg_crown" },
    ],
  },
];

/** The four big numbers on the scoring section. */
export const HEADLINE_POINTS: { label: string; key: string }[] = [
  { label: "5V5 WIN", key: "b1_match_win" },
  { label: "5V5 LOSS", key: "b1_match_loss" },
  { label: "SQUAD SERIES WIN", key: "b2_series_win" },
  { label: "DUEL WIN", key: "duel_win" },
];

/** Bonuses, grouped as the format sheet shows them. The value is the highest of the keys. */
export const BONUSES: { label: string; keys: string[] }[] = [
  { label: "FALL GUYS CROWN", keys: ["fg_crown"] },
  { label: "ACE OR PENTAKILL", keys: ["val_ace", "lol_pentakill"] },
  { label: "FASTEST LAP", keys: ["tm_fastest_lap"] },
  { label: "MVP OR POTG", keys: ["val_mvp", "ow_potg"] },
  { label: "EACH GAME WON", keys: ["b2_game_win"] },
  { label: "2-0 SWEEP", keys: ["b2_sweep"] },
  { label: "MOST GOLD OR ASSISTS", keys: ["lol_most_gold", "val_most_assists"] },
  { label: "OW STAT LEADER", keys: ["ow_most_elims", "ow_most_healing", "ow_most_damage"] },
];

export const CONDUCT: { label: string; key: string; suffix?: string }[] = [
  { label: "ON TIME", key: "c_full_team", suffix: "/DAY" },
  { label: "LATE", key: "c_late" },
  { label: "NO-SHOW", key: "c_no_show" },
];

/** Under the conduct points. */
export const CONDUCT_NOTES: string[] = [
  "Be in Discord 15 minutes before game time, and in the game lobby 10 minutes before.",
  "We start on time and we won't wait for anyone, so be there early.",
  "Late means you're in the game on time, but missed the Discord and lobby check without telling anyone.",
  "Running late or having issues? Tell an admin before it starts, and you might not lose any points.",
  "Don't have the game installed when it's time to play? That's a no-show for your team.",
];

export const DUEL_STEPS: { title: string; body: string; sprite: PixelSpriteName; tone: string }[] = [
  { title: "DRAW", body: "Wed: you get paired with a team you haven't played yet", sprite: "dice", tone: "text-bone" },
  { title: "BAN 1", body: "Each team bans a game", sprite: "cross", tone: "text-coral" },
  { title: "PICK 2", body: "Each team picks two. Game 5 is left to luck", sprite: "check", tone: "text-signal" },
  { title: "DUEL", body: "Fri: everyone plays one match", sprite: "swords", tone: "text-gold" },
];

export const DUEL_FACTS = {
  stats: [
    { value: "5", label: "DUELS PER TEAM" },
    { value: "1", label: "GAME EACH" },
  ],
  lineups: "Lineups are submitted in secret, and everyone's gets revealed at the same time. No changes after that.",
  draw: "DRAW: WED 6",
  install: "INSTALL BY FRI 6 PM",
};

export const FINALS = {
  when: "SAT 9 · IN PERSON · 5–10 PM",
  notice: "THE FIRST 3 ROUNDS' GAMES ARE ANNOUNCED ON THE DAY",
  rounds: [
    { title: "ROUND 1", body: "4 v 5 and 3 v 6. Seeds 1 and 2 get to sit this one out." },
    { title: "ROUND 2", body: "Seed 1 takes on the 4 v 5 winner, seed 2 takes on the 3 v 6 winner. Lose and you drop down." },
    { title: "LOSERS BRACKET", body: "Timed runs, 4 → 3 → 2. Slowest team's out each run, and the last team standing goes to the final." },
    { title: "GRAND FINAL", body: "Jeopardy, 3 teams: the two upper winners and whoever survives the losers bracket." },
  ],
  seeds: "Your points from the week decide your seed (1–6). No points on Finals Day, it's all down to the bracket.",
};
