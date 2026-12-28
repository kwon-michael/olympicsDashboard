// ============================================
// The rulebook, as shown on /games
// ============================================
// One entry per game, keyed by its id in vo_games. A game with no entry here
// stays a locked cartridge on /games, so leave an entry out until it's ready.
// The surprise Finals Day games are deliberately not here.
//
// `bonuses` are vo_earners keys: their points are read live, so they always
// match what's scored.

export interface GameRules {
  /** One line: who plays, where, and how long. */
  format: string;
  /** How you win. */
  win: string;
  rules: string[];
  bonuses?: string[];
}

/** For every match, whatever the game. Shown on the home page. */
export const GENERAL_RULES: string[] = [
  "Be in Discord 15 minutes before game time, and in the game lobby 10 minutes before.",
  "Running late or having issues? Tell an admin before it starts, and you might not lose any points.",
  "Play on your own account. No borrowing someone better's.",
  "No cheats, scripts or macros. Get caught and your team loses the match.",
  "Someone drops in the first 2 minutes? Restart. After that, they reconnect and you play on.",
  "Each team gets one pause per match, up to 5 minutes, for tech trouble only.",
  "We start on time and won't wait for anyone. Missing a player? Tell an admin before the match.",
  "No game installed when it's time to play? That's a no-show for your team.",
  "Both captains screenshot the end screen and post it in the results channel.",
  "Anything the rules don't cover, an admin decides, and that's final.",
];

/** Added to every 1v1 duel's rules. */
const DUEL_VC =
  "We suggest hopping in a voice call with your opponent while you play.";

export const RULES: Record<string, GameRules> = {
  // ---- Block 1: main games, 5v5 ----
  lol: {
    format: "5V5 · CUSTOM GAME · SUMMONER'S RIFT · 1 GAME",
    win: "Destroy the enemy Nexus.",
    rules: [
      "Tournament Draft: bans and picks, so no duplicate champions.",
      "Remake if someone disconnects before first blood and the 3-minute mark.",
      "You can surrender from 15 minutes, same as normal.",
    ],
    bonuses: ["lol_pentakill", "lol_most_gold"],
  },
  valorant: {
    format: "5V5 · CUSTOM GAME · STANDARD · 1 MAP",
    win: "First to 13 rounds. Overtime is on: win by 2.",
    rules: [
      "An admin picks the map and which side each team starts on.",
      "Tournament mode on, cheats off.",
      "Each team gets one tactical timeout per half.",
    ],
    bonuses: ["val_ace", "val_mvp", "val_most_assists"],
  },
  overwatch2: {
    format: "5V5 · CUSTOM GAME · ROLE QUEUE · 1 MAP",
    win: "Win the map.",
    rules: [
      "1 tank, 2 damage, 2 support. Swap heroes as much as you like, but not roles.",
      "An admin picks the map and which side each team starts on.",
      "Competitive settings, hero bans off.",
    ],
    bonuses: ["ow_potg", "ow_most_elims", "ow_most_healing", "ow_most_damage"],
  },

  // ---- Block 2: squad games ----
  "rocket-league": {
    format: "3V3 · PRIVATE MATCH · 5 MINUTES",
    win: "Most goals at full time. Tied? Golden-goal overtime.",
    rules: [
      "Standard arena (DFH Stadium).",
      "Pick your 3. You can swap who plays between games of the series.",
      "Lag or any other issue, like a player not in the lobby? Restart the match.",
    ],
  },
  "bobble-league": {
    format: "5V5 · PRIVATE LOBBY · DEFAULT SETTINGS",
    win: "Most goals at full time. Tied? Play the game's own tiebreak.",
    rules: [
      "Host's team picks the field, the other team kicks off.",
      "Turn timer stays at the default. No waiting it out to stall.",
    ],
  },
  codenames: {
    format: "3V3 · HORSEPASTE.COM · 1 BOARD",
    win: "Find all your agents first.",
    rules: [
      "1 spymaster and 2 guessers per team.",
      "Both spymasters sit in a voice call with an admin while they play.",
      "Spymasters give a word and a number.",
      "Hit the assassin and you lose on the spot.",
      "An admin may pick which team is red and which is blue.",
    ],
  },
  trackmania: {
    format: "2V2 · RED VS BLUE · FIRST TO 2 ROUNDS",
    win: "Higher combined score wins the round. First team to 2 rounds takes the match.",
    rules: [
      "All 4 of you race the same track at the same time.",
      "Once the first player crosses the line, a short countdown starts. Not over the line by then? 0 points.",
      "Points each round: 1st 5, 2nd 3, 3rd 2, 4th 1.",
      "So whoever finishes 1st usually wins it for their team, unless their teammate doesn't finish in time.",
      "An admin may make it first to 3 rounds instead.",
    ],
    bonuses: ["tm_fastest_lap"],
  },

  // ---- Block 3: duels ----
  battleship: {
    format: "1V1 · BLOOB.IO · BEST OF 3",
    win: "Sink every ship. Win 2 games.",
    rules: [
      DUEL_VC,
      "Private room, default settings.",
      "Loser of each game goes first in the next.",
    ],
  },
  colonist: {
    format: "1V1 · COLONIST.IO · 1 GAME",
    win: "First to the target victory points.",
    rules: [
      DUEL_VC,
      "Private room, base game, the 1v1 settings the site suggests.",
      "Turn timer on. Trades between the two of you only, no bank games.",
      "Friendly robber is off, so the robber can hit you from the start.",
    ],
  },
  wordle: {
    format: "1V1 · WORDLE UNLIMITED · 10 WORDS",
    win: "Complete 10 Wordles in as few attempts as you can. Fewest in total wins. Tied? First to finish wins.",
    rules: [
      DUEL_VC,
      "Play your first 10 words on Wordle Unlimited.",
      "An admin must be there the whole time, and you must be sharing your screen.",
      "Fail a word and it counts as 7 guesses.",
    ],
  },
  chess: {
    format: "1V1 · LICHESS · 10+3",
    win: "Checkmate, resignation or win on time.",
    rules: [
      DUEL_VC,
      "Play on lichess.org: 10 minutes each, plus 3 seconds a move. Colours are random.",
      "Run out of time and you lose.",
      "No engines, no analysis, no second screen with a board on it.",
    ],
  },
  tetris: {
    format: "1V1 · TETR.IO · CUSTOM ROOM · FIRST TO 5",
    win: "Last one standing, 5 times.",
    rules: [
      DUEL_VC,
      "Default versus settings.",
      "No handling changes mid-match.",
    ],
  },
  typeracer: {
    format: "1V1 · TYPERACER · PRIVATE TRACK · BEST OF 5",
    win: "Finish the race first. Win 3 races.",
    rules: [
      DUEL_VC,
      "Quote is whatever the site picks.",
      "A race where either of you drops gets replayed.",
    ],
  },
  osu: {
    format: "1V1 · OSU! MULTIPLAYER LOBBY · BEST OF 3 MAPS",
    win: "Higher score wins the map. Win 2 maps.",
    rules: [
      DUEL_VC,
      "Score V2, no mods.",
      "You each pick 1 map. Map 3, if needed, is picked by an admin.",
      "Every map has to be under 3 minutes long.",
      "Keep maps between 4 and 6 stars.",
    ],
  },
  brawlhalla: {
    format: "1V1 · CUSTOM ROOM · 3 STOCKS · 8 MIN · 1 GAME",
    win: "Take every stock.",
    rules: [
      DUEL_VC,
      "Use the Tournament 1v1 preset in the custom room.",
      "No gadgets.",
      "Pick the stage by tournament striking: take turns striking stages off the legal list until one's left.",
    ],
  },
  dota2: {
    format: "1V1 · SOLO MID LOBBY · 1 GAME",
    win: "Two kills, or the first tower.",
    rules: [
      DUEL_VC,
      "Both of you pick any hero, mirrors allowed.",
      "No neutral items, no jungling.",
    ],
  },

  // ---- Finals Day: only the game that isn't a surprise ----
  jeopardy: {
    format: "3 TEAMS · IN PERSON · GRAND FINAL",
    win: "Highest score after Final Jeopardy.",
    rules: [
      "Buzz in, then you've got 5 seconds to talk it over before your captain answers.",
      "Right answers add the clue's value, wrong ones take it away.",
      "Whoever got the last one right picks the next clue.",
      "Final Jeopardy: wager up to your whole score, written down in secret.",
    ],
  },
};

/** Fall Guys isn't in vo_games, but it's part of Block 3. */
export const FALL_GUYS: GameRules & { name: string } = {
  name: "Fall Guys",
  format: "ALL 30 PLAYERS · CUSTOM SHOWS",
  win: "Win the crown. Points for your team all the way there.",
  rules: [
    "Everyone joins the same custom lobby. Admins share the code.",
    "Every show counts, so keep going after you're out.",
    "Grabbing and blocking other teams is fair game. That's the point.",
  ],
  bonuses: [
    "fg_qualify_r1",
    "fg_final_round",
    "fg_crown",
    "fg_most_alive",
    "fg_all_five",
  ],
};
