# Changelog

All notable features and changes to the Casualympics™ Dashboard are documented here.

---

## v2.1 — Torch Run, the prelim game, and open sign-up

- Fix: CREATE SQUAD MATCHES, and redoing or resetting the duel draw, no longer refuse because a cancelled match
  still has a draft. Cancelled matches are left alone. Duels now come before squad games on the scoring numbers
  and the home page.
- RESET tab: save points. SAVE copies teams, matches, drafts, points, runs, Kahoot, to-dos, settings and roles;
  RESTORE puts one back after saving the current state, so every restore can be undone (UNDO LAST RESTORE).
  Accounts, the game list and the audit log aren't touched. Needs migrate_snapshots.sql.
- SCHEDULE tab: the BUILD BLOCK 1 box is gone (Block 1 is now one match at a time, Mon and Tue at 7:30, 8:30 and
  9:30 PM). Each match in THE WEEK has EDIT, to change its start time or either team.
- Torch Run scoring: distance is worth 0.72x at the start and grows with the game's speed (about 2.3x by
  2½ minutes), embers are 24 and stars 120. A great 2-minute run is about 35% of it plus a perfect Kahoot.
- Torch Run: gaps too wide to jump, which need a lunge (from 40 s, on walkways from 60 s), and one with a column
  over it to lunge under (from 70 s). Stars, bolts and mirrors turn up about twice as often (mirrors four times), and bolts and mirrors are drawn twice
  the size with a bigger reach. A how-to-play box
  sits under the game.
- Torch Run: duck with Ctrl (or Down/S, or the DUCK pad on phones), and duck mid-air for a short lunge forward once a jump.
  You bump your head on platforms now. New bronze pipes to jump through, from 30 s. New mirror pickup flips the
  world for 10 s and counts distance double; another while flipped flips it back. Grabbing one clears the next 2 s of course. Button changes are now sent as tick x 2 + button, so runs from before
  this replay differently: clear the leaderboard before scores open.
- 27 players: the format page now says 3 teams of 4 and 3 of 5, and SHORT A PLAYER? explains how captains pick
  who goes short (in captain order until 3 teams have 4; leftovers go to the lowest captains, from the 6th).
- New week: Fall Guys is out. Block 2 is now the duels (drawn Wed, played by Thu 11 PM) and Block 3 the squad games
  (Fri), built from the draw. Stored block keys are unchanged; only labels and order moved. See `migrate_new_week.sql`.
- Trackmania is out: Block 2 is Rocket League, Bobble League and Codenames, and the fastest-lap bonus is gone. Chess
  is renamed Chess (lichess). See `migrate_no_trackmania.sql`.
- Admin **PLAN** tab: which admin is on logistics and which on broadcast + points, a duel tracker (who plays each
  duel game, a button to call the winner, and who called it; the points follow once all five are in), and a to-do
  list for the week. Duel games can now be recorded in any order. Needs `migrate_plan.sql`.
- Sign-up now needs email confirmation: new accounts can't sign in until the emailed link is clicked. The sign-up
  and login pages can send the link again. Needs "Confirm email" on in Supabase.
- PRELIM tab: **HIDE FROM PLAYERS** takes Torch Run off the menus and shuts `/play` for everyone but admins; the
  server refuses players' runs while it's hidden. Needs `migrate_torch_hidden.sql`.
- Admin **SCHEDULE** tab: set each team's pool and managing admin, build the week's Block 1 and Block 2 matches
  from the pools at chosen round times, and see every match by day and time with both teams' managers. Needs
  `migrate_schedule.sql`.
- /play: **Torch Run**, an original one-button runner for anyone with an account. Every death saves the score, which
  the server works out by replaying the button presses. Live leaderboard with the top 6 marked.
- Sign-up no longer asks for an access code, and every new account is a player. `ADMIN_SIGNUP_CODE` and
  `CAPTAIN_SIGNUP_CODE` are unused and can be deleted.
- /admin/users: every account. Make captains and admins, link captains to teams, remove accounts.
- /admin/prelim: when scores count, the ranking, and removing scores: a player's best, any single run, all of a
  player's runs, or the whole leaderboard (type RESET). Nothing is deleted; RESTORE / RESTORE ALL put them back.
  Nobody is made captain automatically.
- Accounts' emails can now only be read by their owner and admins.
- STANDINGS now holds LEADERBOARD, MATCHES, DUELS and BRACKET as sub-tabs; the header menu drops those three.
- /games: the rulebook is open. Rules for every match, then each game's format, how to win, its rules and its
  bonus points (read live). The words live in `src/lib/vo/rules.ts`; the surprise Finals Day games stay locked.
- Torch Run: flares fly in from the right (from 25s), with a blinking marker at the edge just before each one. Low
  ones you jump; high ones fly at head height, so stay down. Later, a low one then a high one back to back.
- Torch Run: the stone has normal and roughness maps. The torch, red-hot platforms, the coals in pits and flares in
  flight light the track and walkways pixel by pixel: block edges catch the light, worn spots and flecks shine.
- Check-in times: Discord 15 minutes before game time, the lobby 10 minutes before. Late is being in the game on time
  but missing the check without telling anyone; tell an admin first and you might not lose points. On /format and the home page rules.
- No short-handed penalty any more: matches start on time without waiting. Scoring says so, and that a player without
  the game installed counts as a no-show for their team; the home page's house rules match. Run
  `supabase/migrate_conduct.sql` to switch the penalty off on the live site.
- /format: who goes short is offered to the captains in order (1st, then 2nd...), and falls to the 6th if nobody
  takes it. The team with 4 picks a sub, an admin, or nobody for the main games. "All 30 of you" is now "all of you".
- /format: SHORT A PLAYER? A team a player short gets a sub in the main games (an admin, or another team's player, who
  earns their own team +1 plus the match's win or loss points); in squad games and duels one player goes twice. New
  earner `b1_sub` (+1) for the sub's point.
- /admin/prelim: the Kahoot. A list of the 30 players (first names) to enter Kahoot scores, link each to their account
  and mark opt-outs, and a CAPTAINS ranking of Kahoot plus Torch Run best with the top 6 marked. Still nobody is made
  captain automatically. Needs `supabase/migrate_kahoot.sql`.
- /format: an asterisk on the title (the format can change at the admins' discretion) and a CAPTAINS + DRAFT section:
  captains are the top 6 of Torch Run and Kahoot combined, opting out is before the Kahoot, admins fill any gaps, and
  the draft has twists. Words live in `src/lib/vo/event-format.ts`.
- /format: every section folds away. Click its title to hide it, again to show it.
- /admin: the GAMES panel (turning games on and off) is gone from SETUP.
- Fixed the hydration warning on every page: the boot screen marks `<html>` before React loads, on purpose.
- Torch Run: an HDRI sky. Worked out in high dynamic range (moon with seas, stars of very different brightness, the
  Milky Way with dust lanes, the city's warm glow on the horizon), bloomed, tone-mapped and dithered to pixel art. The
  sky lights the stone too: cool light on what faces up, warm on what faces sideways, the moon glinting off polish.
- Torch Run: ambient occlusion. Mortar and block edges sit in shadow and catch less light, hurdles and crates cast
  contact shadows, your own shadow shrinks and fades as you jump, and the street darkens where the city meets it.
- Torch Run looks more alive: drifting haze over the city, grainy worn stone on the track and walkways, a torch
  that flickers, and ash and sparks in the air. All made from noise in code; looks only, scores unchanged. Reduced
  motion keeps the textures and drops the flicker and drift.
- Torch Run: long raised walkways (from 20s) and two-level towers (from 60s) over pits, with hurdles, gaps, red-hot
  sections, columns and crates on them; more of them the longer you last. Levels are 40px apart, the game is taller,
  and later stretches often follow on with barely a breather.
- Torch Run is harder: it speeds up sooner, the torch burns faster, and combos are tighter and arrive earlier.
- Torch Run: platform stretches with red-hot platforms (land on one and you're out), and embers sit higher, must be touched
  and are spread thinner, so a torch can run out.
- Torch Run: stars worth 100 points (no flame), on about 1 obstacle in 10 from 10 seconds in, always somewhere risky.
- Torch Run: boosts (purple bolts) from 20 seconds in, rare. Each makes you 8% faster for the rest of the run and they
  stack. They sit where an ordinary jump would take you.
- Torch Run redrawn as pixel art: a night city with moon, skyline and bunting, stone track, hurdles, crates, hanging
  columns, slab and red-hot platforms, coal pits. Arcade score readout and a segmented torch meter.
- New SQL: supabase/migrate_torch_run.sql. Run it by hand, before telling people to sign up.

## v2.1 — The Virtualympics, phase 6: audit log, freeze and tests

- /admin/audit: every write, newest first and live. Search, filter by who, open an entry for before and after.
- Panic switch: the draft board and lineup builder show the pause and disable captains' buttons, and every
  control panel tab shows CAPTAINS FROZEN while it's on.
- Phones: the draft board puts the games above the draft order, form fields no longer zoom the page on iOS.
- Tests run the real draft, lineup and freeze server actions against an in-memory database.

## v2.1 — Duel pool and empty matches

- Duel Night pool: Dota 2 replaces Pokemon Showdown, and Letter League and Krunker.io are removed (9 games).
  Live databases: run supabase/migrate_duel_pool_dota2.sql.
- /matches shows a big centred NO MATCHES YET panel when empty (shared EmptyState with the bracket).
- Stream overlays (phase 6) dropped.

## v2.1 — Format and games pages

- /format explains the whole week, from the published format sheet. Game lists and points are read live; the wording lives in src/lib/vo/event-format.ts.
- /games is a locked "rulebook" page for now, with a sealed cartridge per game.
- The first three Finals Day games show as ??? to everyone but admins, and Jeopardy stays named.
- New SQL: supabase/migrate_hide_finals_games.sql hides those three games from the public in the database. Run it by hand.
- The bracket's "not seeded" message is now a large centred panel.
- Header page links move to the row below on all but very wide screens.

## v2.1 — Duel lineups: reveal locks them

- Following the updated spec, the higher seed's **swap is gone** (the swap window, USE SWAP and GIVE SWAP BACK). The unused `vo_swap_tokens` table is left in place
- **REVEAL + LOCK** is now one step: both lineups show at once and are final. Captains can't change them after it; admins still can, after confirming. **UNDO REVEAL** hides and unlocks both again, after asking

---

## v2.1 — The Virtualympics, phase 5: Finals Day

### Seeding (`/admin/bracket`)
- **SEEDS** starts from the final standings (tied teams are flagged) or the bracket's current seeds. Move teams up and down, then **SEED BRACKET**. The seeds are fixed into the bracket and written onto the teams, locked. Re-seeding once results are in asks first and clears them

### The bracket (`/bracket`, BRACKET in the menu)
- **Opening (Group Krillion):** 3 v 6, 4 v 5; seeds 1 and 2 have a bye
- **Winners Round (Smash & Kart):** 1 v the 4-5 winner, 2 v the 3-6 winner
- **Losers Bracket (Pico Park):** the four losers, three timed runs. The slowest each run is out; the last team left goes through
- **Grand Final (Jeopardy):** both Winners Round winners and the Losers Bracket survivor; highest score wins. A podium crowns first, second and third by score (level scores share a place)
- **Drawn as a tree:** upper bracket above, lower bracket below, both joining into the Grand Final, with each match's result in a cell beside each team. Lines light up as results come in. It scrolls sideways on a phone; admins enter times and scores in boxes under it
- **Entering results:** tap a team to make it the winner (tap again to clear), type each run's times in seconds, and the final's scores (negatives allowed). The bracket fills itself in from them
- **Corrections re-route everything after them.** Changing an earlier result clears exactly the later results it invalidates, after asking. Ties for slowest or top score aren't decided: change a time or score to break them
- No points are awarded on Finals Day

### Header
- The page links move to the strip under the header below desktop width, so the menu has room for every page

---

## v2.1 — The Virtualympics, phase 4: the duel flow

### The draw (`/admin/duels`, `/duels`)
- **DRAW FOR {TEAM}** unboxes a Pool B opponent for each Pool A team in turn, live on every screen. The last pair is automatic. A drawn pair stays hidden until its reel stops
- **SET BY HAND** sets all three pairs directly; **RESET DRAW** clears them. Both refuse once a duel has a draft or a result
- **`/duels`** (DUELS in the menu) shows the draw and the three duel cards

### Block 2 from the draw
- Every team gets the two other-pool teams it didn't draw, one per round, with no rematches. The admin sees the full list, sets each round's start time (7:45 and 9:00 on Thursday by default), then saves. Replacing existing Block 2 matches asks first, and is refused once any has a draft or a result

### Duel drafts lock in too
- Duel Night bans and picks now use the same **LOCK IN** as Blocks 1 and 2, with a **5-second** take-back (Blocks 1 and 2 keep 10). The other captain sees only that the team is still picking until it's final, then the ban or pick is revealed on every screen. The take-back time is a template option (`lockInSeconds`)

### Games on and off
- **GAMES** under SETUP turns any game out of (or back into) its draft's pool. It refuses to leave a draft with too few games. Letter League and Krunker.io are out of the duel pool

### Duel lineups
- Once a duel draft has its five games, each captain puts one player on each game from `/captain`. Lineups are hidden from everyone but that team and admins, enforced by the database, until **REVEAL**, which needs both in and shows both at once, flipping in game by game
- After the reveal the **higher seed has one swap**: two of its players trade games, only while the admin has the swap window open, and only once. **GIVE SWAP BACK** returns it
- **LOCK** finalises the lineups on the public duel card. Admins can edit any lineup at any time (asked first once locked), **HIDE AGAIN** undoes a reveal, and **UNLOCK** asks first

---

## v2.1 — The Virtualympics, phase 3: matches, drafts and the unboxing

### Matches (`/admin/matches`, `/matches`)
- **Add a match** with its block, round, two teams and an optional start time. Cancel it (its points are voided after asking), restore it, or delete it once cancelled
- **`/matches`** lists every match by block and round, with its status (scheduled, drafting, ready, live, final), score and a link to its draft. MATCHES joins the menu and the front door's stage select

### Results score themselves
- **RESULT** on a match: tap the winner of each game. The score and the points it will earn show as you tap
- Once the series is decided, **SAVE RESULT + POINTS** writes its points to the leaderboard as **one save**, and the match goes final. Block 1: +10 to the winner, +3 to the loser. Block 2: +2 per game won, +8 for the series, +2 more at 2-0. Duel Night: +3 per duel won, +6 for the series (3+ duels), +2 more at 5-0. All five duels are always played. Amounts come from the earners under SETUP
- Before that, **SAVE SO FAR** keeps the games entered and shows the match as live
- **Correcting a result** voids its old save and writes a new one, after asking. The save can also be voided from the points ledger like any other

### Drafts (`/draft/[id]`)
- **MAKE DRAFT** on a match builds the draft from its block's template. The **higher seed is whoever is higher on the leaderboard at that moment** (then seed number, then team order). **SWAP SEEDS** changes that before the first move; after it the seeds are fixed
- **One board for everyone.** The public watches, the two captains get their own turn's buttons, and admins get every team's buttons plus the admin panel. The server checks every move again: no out-of-turn moves, and no banned or picked game can be chosen twice
- **Duel Night:** high ban, low ban, low pick game 1, high pick game 2, low pick game 3, high pick game 4, then an unboxing picks game 5 from what's left
- **Block 1:** both captains choose in secret. The same game means they play it; different games mean they play the third. Neither can see the other's choice until both are in
  - **LOCK IN** starts a 10-second countdown with a **TAKE IT BACK** button. When it runs out the choice is stamped **LOCKED** and final, and the screen shows the other team still picking
  - Once both are locked, every screen plays the reveal: each team's choice flips over, then the verdict (same choice, or the third game), then the game being played lights up and the others are struck off
  - The countdown runs on the server's clock, so a reload mid-countdown carries on, and a late take-back is refused
- **Block 2:** high picks game 1, low picks game 2. Each pick is locked in the same way as Block 1's choice (10 seconds to take it back, hidden until final), then revealed on every screen with the team and the game slammed in. Game 3 happens only at 1-1, from the games not yet played. Its unboxing opens once games 1 and 2 are scored, and either captain can open it. At 2-0 it's marked not needed, and it comes back if a result is corrected to 1-1
- **Stale screens can't act.** Every move names the board it was made on. If the draft moved on first (the other captain, a double tap, an old tab), the move is refused and the board resyncs
- **Admin panel:** start, pause, resume, lock and unlock. Also UNDO LAST MOVE (puts the step back exactly as it was), RE-OPEN, SET STEP BY HAND, CHANGE A DONE STEP and RESET. Moves an admin makes for a team are marked ADMIN on the board, and every action is in the audit log

### Unboxing (in place of a wheel)
- **A case-opening reel**: a strip of game cards slides under a gold marker, slows down and stops on the result, which glows while the rest fade. Each game has its own coloured bar, like item rarity
- **The server picks the result** (crypto-secure) before the reel moves. The reel then starts on every screen at the same moment and stops on the same card, correcting for each device's clock. The strip itself is built from the spin row, so it's identical everywhere
- An unboxed game stays hidden on the board until the reel stops, so the board can't spoil it
- **RE-OPEN** keeps the old result, marked replaced. Undo marks it cleared, and changing an unboxed step marks it overridden
- **`/admin/random-draw` (RANDOM DRAW tab):** a free draw for anything else (tiebreaks, who goes first), with presets for teams and each block's games

### Captains
- **`/captain`** now flags any draft waiting on your team (YOUR TURN: BAN A GAME / PICK GAME 2 / CHOOSE IN SECRET / OPEN GAME 3), with a big button straight to the board. It also lists your team's matches
- **Admins** get CAPTAIN in the header too, with a team picker, so they can see (and act from) any team's captain screen

### 404
- A cozy pastel meadow of pixel bunnies and critters, with the arcade glitching through it every few seconds (scanlines, a pixel 404, a neon floor, a HUD)
- Poke the critters for a hint; poke the big lavender bunny five times for a letter teasing Casualympics '27. The words live in `components/cozy/next-year.ts`

### Tidier copy
- Explanatory paragraphs under headings and buttons are gone across the site

---

## v2.1 — The Virtualympics, phase 2: the leaderboard

### Standings
- **`/leaderboard`** shows every team's rank, colour, total and points per block (Block 1, Block 2, Block 3, Conduct), recomputed from the ledger the moment an entry is added, edited or voided, on every screen at once
- **Ties are shown, not broken.** Level teams share a rank (1, 1, 3) and carry a T; tiebreakers stay the admin's call when seeds are locked
- **Press a team to see its ledger**: every entry with when, why and how much. Voided entries stay visible, struck through, and don't count. On a phone the per-block split moves inside the ledger
- There is no stored total anywhere: a team's score is the sum of its live entries, so it can't drift out of step

### Points entry (`/admin/points`)
- **Quick entry grid, one tab per block.** Earners down the side, teams across the top: tap a cell once for each time a team earned it, take one back with the minus, and SAVE ALL writes the whole batch as one action. Nothing is saved while you tap, taps carry across tabs, a running total shows per team and for the batch, and an optional note goes on every entry
- **One-off entry** for anything else: add points to one team or several at once (the daily check-in, say), picking what they earned from the configured earners. The earner fills in the points and the block, so the number can't be mistyped; a quantity multiplies it (four players qualified = x4)
- **Custom entries** cover anything the config doesn't, and must carry a note
- A one-line preview says exactly what will be added before you press the button
- **RESET ALL SCORES** voids every live entry so every team starts back at 0, after typing RESET to confirm. With a team or block filter on it becomes **VOID ALL SHOWN** and voids only what the filters cover. Nothing is deleted, and an UNDO restores exactly the entries that reset voided
- **Undo a whole save in one press.** Every SAVE ALL (and every one-off award to several teams) is grouped in the ledger under one header with its entry count, total, teams and who saved it. **VOID SAVE** voids every entry from it at once and **RESTORE SAVE** brings them back; entries can still be voided one by one inside it. Needs the `batch_id` column: re-run `supabase/virtualympics.sql`
- **The full ledger**, filterable by team and block, with **edit** (amount, block, note) and **void / restore** on every entry. Entries are never deleted, and every change is in the audit log

### Navigation
- STANDINGS joins the menu and the front door's stage select; POINTS joins the control panel
- On a phone the public pages sit in a strip of their own under the header, so the account links (ADMIN / CAPTAIN / SIGN OUT) always fit

---

## v2.1 — The Virtualympics, phase 1: foundation

### The 2026 site is retired
- Every 2026 page is gone: the 2026 home, leaderboard, teams, rules, format, schedule, venue, photos, Tug of War, Dodgeball, the captain dashboard and every 2026 admin tool, along with the components, scoring modules and scripts only they used. They're in git history and on `main` up to v2
- **The 2026 tables are untouched.** Nothing was dropped or migrated; the data is still in the database
- The sign-in flow stays and moves onto the Virtualympics chrome. Admins now land on `/admin` and captains on `/captain`. Volunteer accounts no longer sign in, and the signup form no longer creates them
- Sign-out now lands on `/`, built from the request's own origin. The POST handler used to redirect to the Supabase URL

### One shared event state, live on every screen
- **New schema: `supabase/virtualympics.sql`.** It holds every table the event needs, all prefixed `vo_` and independent of the 2026 tables. Run it once in the Supabase SQL editor; it's safe to re-run
- **The browser can read but never write.** The `vo_*` tables have no write policies; every change is a server action that checks who you are and the rules, then writes with the service role
- **Hidden means hidden at the database.** Lineups (until Reveal), Block 1's simultaneous choices and the audit log are restricted by row-level security, so neither the API nor Realtime hands them to anyone else
- **Every write is audited in the same transaction.** A trigger on each table records the full before and after of every row, tagged with who did it and what they were doing. All admins can read the log
- **`useLive`** is how every screen reads state: a React Query result that refetches whenever one of its tables changes on anyone's screen, and resyncs after a dropped connection or when a backgrounded tab comes back
- The default event config (games, points earners, draft templates, placeholder teams) lives in `src/lib/vo/defaults.ts`. An admin loads it with **LOAD DEFAULTS**, which only ever inserts what's missing
- Duel Night pays **+3 per duel won** and nothing for a loss; captains can spin for Block 2 game 3

### Pages
- **`/teams`**: the six teams, pools, seeds and rosters, live
- **`/admin`**: the control panel's setup tab. Event config counts and LOAD DEFAULTS, the panic switch that freezes every captain action, and the teams editor (names, colours, pools, seeds and seed locks, banners, linking each team's captain account, players and the unassigned pool). Changing a locked seed asks first
- **`/captain`**: the captain's own screen, phone-first. Their team and roster, plus a banner when captain actions are frozen
- The header's **2026 SITE** link is now the site's menu, and the front door's stage select lists the event's pages instead of the archive

---

## v1.3 — The next one

### A new front door, on the opposite palette
- `/` is now the front door for the **next** Casualympics. The 2026 site hasn't gone anywhere — it moved one door down to **`/2026`** — and every other URL it had is exactly where it was: `/leaderboard`, `/teams`, `/rules`, `/format`, `/schedule`, `/venue`, `/admin`, `/dashboard`, the lot. Links people shared on the day still work
- **The palette is the 2026 palette inverted**, and inverted literally: every colour is the exact RGB complement (255 − channel) of the one it replaces. Near-white paper becomes near-black `void`, navy ink becomes `bone`, coral becomes a teal `signal`, gold becomes an electric-blue `beacon`. It's a rule rather than a mood, which is why the two sites can sit next to each other without looking like a theme toggle
- Inverting flips lightness along with hue, so the old *light* shades come back dark and the *dark* shades come back bright. They're renamed for what they now do (`signal-bright`, `signal-deep`) instead of where they came from
- These are **additional** tokens, not overrides. The 2026 site keeps asking for `bg-background` / `text-foreground` and renders exactly as it always did; nothing about the new palette can leak into it
- **The scrollbar follows the theme** — a teal thumb on a near-black track, the same design as the 2026 bar (accent thumb on the site's own chrome) with the palette swapped, instead of a coral stripe left over down the edge of a black page. Scoped in CSS with `:has` off a marker class on the layout, because the viewport's scrollbar belongs to `<html>` and can't be reached from a nested layout; the 2026 bar is untouched. Styled for both the standard `scrollbar-color` path and the older `-webkit-` one
- The two sites are **route groups** (`(v1)` and `(v2)`) with a layout each, so the chrome belongs to the site instead of to the document. The root layout is now just the `<html>` element, the fonts and the providers both sites share. Route groups don't appear in URLs — this is a structural change with no visible one

### The next one is a spin-off, and the marquee says so
- The event on 3 January is **Casualympics Showdown**, a spin-off rather than another numbered Casualympics, and the title on the front door is now a two-line lockup: the brand, and the spin-off's own name under it — the shape every arcade sequel's title card has ever taken
- SHOWDOWN is the **splash**: the small tilted line a title screen drops on the corner of its own logo, after Minecraft's. It rests *on* the wordmark rather than sitting under it, hung off the bottom-right where the last letters are, and it throbs on a two-frame count
- Everything about the tag is in the title's own em, so the two scale together — it is positioned against the wordmark's own box, which shrink-wraps to those twelve characters, so "right" means the end of the word rather than the end of the page
- The one exception is a floor on its font size, because a quarter of 22px is five pixels of bitmap face and nobody has ever read that. That floor is also why it **drops below the corner on a phone** instead of resting on it: held to a legible nine pixels against a wordmark only 250px wide, the tag stops being a mark on the logo and starts being a line written across it
- It sits on top of the marquee, so it carries the marquee's own screen-printed shadow shrunk to the one pixel of separation a line that size needs — enough to stay readable over the teal letters it lands on
- The throb is **two frames rather than a swell**, on `steps(2, jump-none)` — the one step function that shows both ends of the range. Everything else on this screen moves in whole steps, and a smoothly breathing subtitle would be the one thing on the page that had come from a different machine
- The attract line gives a message over to **`A CASUALYMPICS SPINOFF`**, which is what the new title says and nothing else on the page explains. It took the slot off the weekday, which the date board was already carrying under the date
- Page title and description follow the event: **Casualympics™ Showdown**, opening Sunday 3 January 2027

### The date is on the board
- **The opening ceremony is Sunday 3 January 2027**, and the front door leads with it. The 2026 hero had a clock ticking down to a known date; this one states the date and lets the board hold it
- Under the marquee, **one line of attract text** types itself out, holds long enough to read, clears, and is replaced by the next: the date, the day of the week that is, that the event is gaming themed, and that the 2026 site is still live. Four things the page knows, in the order somebody arriving wants them. A cabinet's attract text is instructional, not coy, so there are no teasers and no jokes in it
- The date sits in the cells a date goes in — **two, three and four**, day, month and year. For a while there was no date and those cells were empty with the cursor waiting in the first one, which was the honest way to draw a date nobody had set; the cells stayed and the cursor went the day it was set, which was the only edit that needed making. The day/month/year captions went with it, because `03 JAN 2027` does not need to be told which end is the year — the weekday took their place, being the one thing the date doesn't say and the first thing anybody asks
- Typed rather than faded in, because a bitmap display has no way to half-draw a character, and everything advances a **whole character or a whole line**. Each message is **centred on its own width** — the box is that line's length plus the cursor, so a short line sits down the middle of a page that is centred everywhere else instead of hanging off a shared left edge. The width is stated rather than measured: the face is one em per character, so `22ch` is twenty-two characters at any font size, on any screen, including the fallback face. Inside that box the text is left-aligned, which matters as much as the centring: characters land where they will stay, where centring the text itself would slide every character already typed left as the next one arrived
- The cursor after the attract line blinks at **exactly half the rate of PRESS START**, so the two land together on every other blink. A cabinet runs off one clock, and a screen where the blinking things agree reads as one machine rather than as separate animations
- **It stops when nobody's looking** — a hidden tab doesn't type — and under reduced motion it holds the opening line, whole, with a solid cursor. Server-rendered as that same still frame, so there's no hydration mismatch and no flash of nothing
- The cycling text is hidden from screen readers, which get the whole of it once, as a sentence, rather than a fragment of marquee shouting each time one happens to be on screen

### One line on the marquee, and a screen that plays itself
- The front door's title is now **one line** — `CASUALYMPICS` unbroken, the way it reads on a marquee, instead of stacked over two. The bitmap face is exactly one em per character, so the size is arithmetic rather than a guess: twelve characters at `7vw` clear the page's padding at every width, and the cap is the width of the container it sits in
- **The hero takes the room it's the centre of.** The screen's container has gone from 64rem to 72rem to 80rem and the marquee's cap grew with it each time, with the HUD bar widened to match so the cabinet's chrome still lines up. The attract line, the date board, PRESS START and the padding around all of them stepped up with it
- **The background plays the game.** A starfield falls past in two layers at different speeds, a **Galaga** squadron holds formation above the title while one bug at a time peels off and dives, and along the floor a **Pac-Man** chomper clears the pellet line with three ghosts on its tail
- The fighter under the squadron **fires**, and what it fires at is a straggler bug out on its own above it. The round, the burst and the bug's blink all run the same 2.6 seconds, which is the only reason the hit lands where it does — nothing in there knows about anything else. The round's climb is the chase turned on its end: a full-height column with the round hung off its bottom edge, so translating the column by its own height carries the round exactly from the ship's nose to the bug
- The pellets go out **exactly under the mouth** at every screen width, and nothing measures anything to do it: the runner is a full-width track with the sprite hung off its left edge, so translating the track by 40% puts the mouth at 40% of the lane — the same 40% the pellet row is clipped to. The row refills once the pack is off the right-hand edge
- **The ghosts are three, and lit** — teal, blue and bone at full strength. Ghosts you can only just make out are a smudge along the bottom of the screen; ghosts you can see are the reason anybody looks down there. They trail by a **fixed distance** rather than a delay, because a delay is a fraction of the lane and a pack that strings out across a desktop would close into one clump on a phone
- Two games rather than four: Duck Hunt's ducks and dog and a Pong rally across the middle were both tried and both cut. Between them they filled the screen from edge to edge, and a backdrop you watch is not a backdrop. One game at the top and one along the floor leave the middle to the marquee
- It is **decoration and nothing else** — hidden from screen readers, ignores the mouse, and holds no state. Every moving part is a transform or a clip on its own layer, so none of it can reflow the page or repaint the type above it, and the sprites are masked away from the middle of the screen where the marquee lives
- Nothing is seeded randomly: the stars are a written list, so the server and the browser draw the same sky and there's no hydration mismatch to throw the page away over
- **Reduced motion gets the picture, not the movie** — the formation intact, and the chomper part-way along its lane with the pellets it hasn't reached still there. One frame, composed on purpose, rather than whatever frame the animations happened to stop on

### The cabinet is the whole screen, and it boots before it plays
- **The hero is the viewport**, less the header sitting above it. Arriving puts you in front of the cabinet rather than beside it, and the contents centre themselves in whatever is left of the screen after the HUD — so the marquee sits in the middle of a laptop window and a desktop one alike, rather than under a stack of padding picked for one of them. Measured in `svh`, so a phone's disappearing browser chrome doesn't leave the hero an address bar taller than the window
- The marquee grew with it: the cap is now **6rem**, which is twelve characters at 72rem inside an 80rem container, with the rest spare for the padding, the screen-printed shadow and the splash hanging off the corner
- **The first arrival in a tab gets a loading screen.** A cabinet doesn't come up in attract mode, it comes up loading: the wordmark, a twenty-cell bar filling left to right, a percentage counting up beside it, and the machine naming what it's doing — booting, loading sprites, warming phosphor, starting attract mode. It reaches READY, holds, and the power cuts
- **The power cut is a CRT losing its supply**, not a fade: the picture collapses into a bright line and the line goes out, in six frames of `steps()`. The page underneath was there the whole time
- **It plays once per visit**, keyed in `sessionStorage`. Coming back from the 2026 site, pressing Back, or looking at the page a second time goes straight to the marquee — a loader you sit through every time you press Back is a toll, not a flourish
- The screen is **server-rendered**, so it covers the page from the first frame rather than appearing a beat after React wakes up, by which point the visitor has already seen the hero and the loader is a lie. For anybody who has already seen it, a one-line inline script stamps the document as the parser goes past and CSS takes the screen out **before it is painted**, rather than mounting it and tearing it down. Nothing React owns is touched, so hydration never sees a node change under it
- **The bar is not measuring anything** and doesn't pretend to — the page is a static render and was ready before the bar started. The cadence is written out frame by frame, with the stalls a real loader has, and the honest thing to do with a loader that has nothing to wait for is keep it under two seconds
- The page **can't be scrolled behind it**, and under **reduced motion it never renders at all** — somebody asking for less motion is asking for less of exactly this. Screen readers get one sentence, once, instead of a counter shouting numbers over a page that has already loaded

### The archive steps back
- The stage select was competing with the marquee for the same attention, which is backwards on a page about the *next* event. It now sits in a **48rem column against the hero's 80rem**, a step down in every type size, in a hairline frame rather than an accent one. With the cabinet taking the whole viewport it is below the fold outright, which is the same decision made twice
- **CONTINUE is outlined rather than filled** — the same quiet control as the one in the header, going solid only on hover, like the menu rows under it. A solid accent button was pulling the eye past the hero to the thing that already happened

### A tab icon that matches the door
- The tab icon is the mark from the arcade header: the **runner sprite in void on a signal square**, square corners, drawn on the same 9×9 grid as every other icon on that site. Same subject as the one it replaces — a figure mid-stride — but the old one was a coral rounded square with a curved, anti-aliased figure in it, which is the 2026 site's language and reads as a different decade next to a bitmap face

### The day gets a shared gallery
- New **`/photos`** page on the 2026 site: a masonry grid of photos from the day, with a tap-to-enlarge view. Public to look at, like the rest of the site
- **New photos appear on every open phone as they land**, over the same realtime channel the leaderboard switch uses. Nobody has to be told to refresh
- **Photos are resized in the browser before they're uploaded** — a display copy at 1600px and a thumbnail at 480px. A phone photo is 4-6MB and 4000px across, so a grid of thirty untouched originals is a 150MB page that nobody on venue wifi will wait for, and a storage bill to match. EXIF orientation is honoured on the way through, so portrait photos don't land sideways
- Each row stores its display dimensions, so a tile takes up its final shape before the image arrives. Without that the grid reflows as photos load and whatever you were about to tap moves out from under your thumb
- Uploads go up **before** the row that describes them, and deletes remove the row **first**. Both orders are chosen so a failure halfway leaves an orphaned file — invisible and harmless — rather than a tile pointing at an image that isn't there
- **Uploading needs an account** (admin, volunteer or captain); deleting is limited to an admin or whoever uploaded it, enforced in RLS on both the table and the storage bucket. The buttons follow the same rule, so nothing is offered that would fail
- Not Google Photos: the Library API's read scopes were withdrawn in March 2025 and an app can now only see media it uploaded itself, so pointing the site at an album is no longer possible through supported means

### A tile that can't get its picture stops taking up room
- A photo whose image doesn't arrive **asks again** — twice, backing off — and only then drops out of the grid. The order matters: every file behind those rows is present in storage, so a tile that has failed has almost certainly hit a dropped request rather than a missing photograph, and removing it on the first `error` would quietly delete a good photo from somebody's gallery for the rest of their visit
- The retry carries an attempt number in the query string, because a browser caches a failed request as a failure and asking the same question gets the same answer without leaving the machine
- If **every** photo fails, the page says so rather than showing the empty state. "No photos yet" is a lie about a gallery that has three hundred of them and can't reach any

### Importing a Google Photos album
- **`npx tsx scripts/import-google-photos.ts <share-url>`** copies a public shared album into the gallery. Photos land in our own storage and the gallery neither knows nor cares where they came from
- The album's share page is parsed for its photo URLs, and Google's own resizing (`=w1600`, `=w480`) supplies both renditions — so an import doesn't download a single full-size original
- **The parsing never runs when somebody loads the site.** Reading a share page means depending on a format Google never promised to keep stable; doing it once, from a script, keeps that off the render path. If Google changes the page tomorrow the gallery doesn't notice — only the next import does
- **Safe to re-run.** Photos are keyed by their Google id in a new `source_id` column, so a second run after more photos are added to the album brings in only the new ones
- `--dry-run` reports what it would import without writing anything or needing Supabase configured; `--limit N` keeps a first run small; `--credit "Name"` sets the line under each photo
- One unreadable photo is logged and skipped rather than taking the rest of the run down with it. Rows are timestamped in album order, so the gallery reads the way the album does — the share page carries no capture times to use instead
- The page-parsing and JPEG-header logic lives in `src/lib/googlePhotos.ts` under test, since it's the part most likely to break

### Schema — one file to run, once
- **`supabase/photos.sql`** — an `event_photos` table plus a public `event-photos` storage bucket, with size and MIME limits set on the bucket as a backstop to the browser-side resizing. Added to the realtime publication

### Getting back to 2026
- A **Still live** widget on the new home page opens the 2026 site — the home page itself plus a direct link to each of its pages, including both tournament boards
- Inside the 2026 site, the logo and the sign-out redirect now land on `/2026` rather than `/`, so clicking "home" doesn't quietly move you to a different site. Its footer carries a link the other way
- **The 2026 clock knows it's over.** It had exactly one state past zero — "game day is here" — which it would have gone on announcing forever. There's now an `archived` tier that takes over once game day has run out, retiring the clock and pointing at the final standings instead
- The countdown's arithmetic moved to `src/lib/countdown.ts` and is covered by tests, including the tier boundaries that used to be untested

---

## v1.22 — Hiding the leaderboard

### The playoff bracket can be redrawn on its own
- New **Reset bracket** button on the Playoff Bracket section of the Dodgeball and Tug of War admin screens. It deletes the semifinals, final and 3rd-place match and hands back the **Randomize seeding** button, so a bracket drawn too early — or drawn before a wildcard was corrected — is fixed by drawing it again
- **The group stage is untouched.** Until now the only way out of a wrong bracket was the full tournament reset, which throws away all nine group matches; this keeps the groups, the results and the qualifiers exactly as they stand. The old reset is still there for starting over, and is now labelled **Reset tournament** to tell the two apart
- Re-drawing pairs the **same four teams** differently. To change *who* is in the bracket, pick a different wildcard first — a 2nd-place tie stays editable above the bracket — then draw again
- Everything derived from the deleted matches unwinds with them: the **placement points** disappear along with the final and 3rd-place results, and the captains' **wagers** on those matches are refunded and voided, so nobody is left staked on a match that no longer exists. The confirm spells all of that out before anything is deleted
- The matches are deleted **before** the seeded flag drops, so a failure part-way can't leave an un-seeded tournament sitting on a live bracket that a second draw would duplicate. And a seeded flag with no bracket rows behind it is now read as un-seeded — the same repairable shape as the "groups locked but no matches" case — so it offers the draw again instead of rendering an empty bracket
- No schema change: `supabase/wagers.sql` already voids a match's wagers when the row is deleted

### Tug of War is drawn from the solo board
- The Tug of War groups are now seeded off the **solo leaderboard** rather than the team board. It's the first team event, so there is nothing else to seed on, and the solo results are what earned the seeding — the draw is a function of the solo scores alone, and nothing scored in a team event can move it
- Dodgeball is unchanged and still seeds off the **team** board. Which board a tournament draws from is now an explicit `seedFrom` setting rather than an assumption, and the seeding logic works off the minimum a board has to carry (`SeedStanding`), so both fit the same engine
- Tug of War takes the **settled** solo order, tiebreaks applied, so a played-off tie decides the draw the same way it decides the top-3 bonus
- **Locking now warns about half-scored solo events.** Locking is irreversible, so an event with results still to enter would quietly seed the wrong groups. The admin panel and the lock dialog both name the events that aren't fully scored, and the warning says what's at stake — for Tug of War the groups *are* the solo order, while for Dodgeball it's the top-3 bonus and the wildcard priority marker
- It stays a warning, never a block: a team that genuinely sat an event out would leave it listed as incomplete forever

### The attendance sweep now cuts both ways
- Being late or absent costs a team **−1 point** per player, down from −2
- New **full-team bonus**: a team whose players all made the cutoff earns **+1**. Awarded once to the team rather than per player, so a big roster isn't worth more than a small one — it's a flat reward for the same achievement
- The carrot and the stick are **one operation**: decided off the same cutoff, applied by the same button, and undone together by **Remove all**, so the two can't end up reflecting different ideas about who was on time
- Both passes are defined in terms of a single "on time" test, so they can never disagree about the same player — the bonus is exactly *"nobody on this team was charged"*, true by construction. An unreadable arrival stamp still counts as on time, failing in the player's favour
- A team that already had someone charged by an earlier sweep can't qualify for the bonus now just because that player is skipped this time round; re-running remains safe in both directions, and an empty team earns nothing
- The panel shows the two sides side by side with a running **net points** figure, and the confirm line spells out both before anything is written

### The standings can be taken off the public site
- New **Public leaderboard** switch on the admin dashboard. Hidden, `/leaderboard` shows a *"the leaderboard is hidden"* message in place of every tab, and the team pages drop their point totals — so the finish can be a reveal instead of a running commentary
- **Scoring is untouched.** Points keep being awarded, deducted, recomputed and audited exactly as before while the board is hidden; the switch only decides what the public pages render. The copy says so in both places, because "hidden" and "paused" are easy to confuse when someone else is working the score desk
- **Admins keep seeing the live board**, with a gold banner on every affected page saying the public can't. Without it, it's very easy to flip the switch, look at your own screen, see the standings and assume it didn't take
- Volunteers see the hidden version like everyone else. They record results all day, and a phone left open on the desk is exactly how a hidden board leaks back into the room
- The hide covers everywhere the standings surface, not just the leaderboard: the header stat strip (it gives away the running team-point total), the `X pts` on each card in **All Teams**, the total and per-player points on a **team's page**, and that page's whole **Scores** breakdown, which is the standings in longhand
- **All Teams** also falls back to **alphabetical order** while hidden — its cards are normally in leaderboard order, which hands over the ranking even with the numbers stripped off
- The Tug of War panel on All Teams is hidden along with them, matching the leaderboard's own Tug tab
- Flipping the switch reaches **every open page over realtime**, so the reveal lands on every phone in the room at once without anyone being told to refresh
- Pages hold their skeleton until both the data and the switch have resolved — rendering the board first and hiding it a moment later would flash exactly what the switch exists to hide
- If the settings row can't be read the board stays **visible**: a settings hiccup shouldn't take the leaderboard down mid-event

### Schema — one file to run, once
- **`supabase/app_settings.sql`** — a single-row `app_settings` table (`id` pinned to 1) for admin-controlled site switches, holding `leaderboard_hidden` plus who last changed it. Publicly readable, because every visitor's browser has to know whether the board is hidden before it can decide what to render; **admin-only** to write, so the timing of the reveal stays with the organiser
  - It's a presentation switch, **not** a security boundary. The underlying score rows stay publicly readable — the whole app is built on anonymous reads, and locking them down would also take them from the rules and schedule pages that legitimately use them — so someone querying the API directly could still add the points up themselves
  - Added to the realtime publication; every flip is written to the audit log

---

## v1.21 — Registration desk & point deductions

### The home page countdown gets louder as the day approaches
- The hero clock now **escalates in tiers** instead of looking identical a year out and an hour out. Over a week away it's the calm white clock it always was; inside a week it turns **gold** with a headline counting the days; inside 24 hours it turns **coral**, drops the empty Days slot and grows; inside the final hour it's just **minutes and seconds**, at the size the days used to be
- A glow behind the clock breathes in time with the tier — slow at a week, urgent in the last hour — and every digit **rolls up into place** as it changes, so the seconds visibly tick
- **Game day** replaces the clock with "GAME DAY IS HERE" at hero scale
- Fixed a flash of "Game Day is Here!" on first paint: the old clock seeded itself with the event time, so the server rendered a finished countdown for a moment on every visit no matter how far out it was. It now renders dashes until the first real tick
- Accessibility: the ticking digits are `aria-hidden` (a number that rewrites itself every second is unusable read aloud) with a plain "2 days until the Casualympics" behind them, and `prefers-reduced-motion` drops the rolling and the glow while keeping the colour and size changes, which carry the meaning

### Dodgeball eliminations are a group-stage point only
- Once Dodgeball reaches the **playoff bracket**, eliminations stop paying. The semis, final and 3rd-place match score on **round wins and final placement** alone, so a knockout game is won by winning the round rather than by running up the count in a game already decided
- The group stage is unchanged: 1 point per opponent eliminated, derived from the survivor counts as before. Tiebreaker games never paid eliminations and still don't
- The recorder follows the rule — the **Survivors** tally no longer appears on bracket matches, so nobody is counting a number that can't score. Survivor counts already saved against a bracket match are simply not scored
- Public copy updated to match: the leaderboard note, the Dodgeball scoring line in the format guide and rules, and the admin bracket header

### Volunteers can check people in as they arrive
- New **Check-In** tool at `/admin/check-in`, open to volunteers as well as admins — the first tool on the day, and the first card on the admin dashboard
- One tap per person: tap a name to mark them arrived, tap it again to undo. Rows are phone-sized targets, the arrival time is shown next to each checked-in name, and the whole list updates optimistically so a queue doesn't wait on the network
- Filter by **team** (colour chips, same control as the event picker) and by **status** (All / Waiting / Arrived), plus a name search. A sticky header keeps the search box, the filters and an **arrived / expected** progress meter in reach while the list scrolls — the meter follows the team filter but deliberately ignores the search box, so typing a name doesn't make progress jump around
- Each team section carries its own `arrived / total`, counted against the real roster rather than whatever the filters are currently showing
- Several volunteers work the door at once, so the page subscribes to `roster_checkins` over realtime — a name checked in on one phone greys out on the others instead of being tapped twice
- Crossed-out players are left off the list (nobody should be waiting on someone who was replaced) unless they've somehow been checked in, in which case they stay visible and undoable with a "crossed out" note
- Failed writes roll the row back and say so, rather than leaving a check mark the database never accepted; a check-in that can't be *read* is reported instead of rendering as an empty desk

### Point deductions
- **Totals can now go negative.** No schema change was needed — `roster_scores.points` was already a plain integer and the standings just sum it — but the deduction path around it is new, and the captain wager panel now clamps "points available to wager" at zero rather than showing a team in the red a negative allowance
- **Score Management** takes deductions directly: an explicit **Award / Deduct** toggle next to the points field, rather than relying on someone typing a minus sign. The field takes a magnitude and the toggle supplies the sign, so a mistyped `-` can't quietly turn a penalty into a reward; the button, the running preview and the entry in Recent Scores all turn red for a deduction
- Rejected writes on that form are now reported. They used to end in a silent `if (!error)` with the filled-in form still sitting there looking saved
- **One-click attendance sweep** on `/admin/check-in`: reads the list the desk has been tapping all morning and charges every player who was late or never turned up **−2 points to their team**. Late is measured against an editable cutoff (defaults to the 10:00 opening ceremony), so a day that starts behind schedule doesn't punish everyone
- The sweep writes one `roster_scores` row per player, so each charge is attributable, shows up on the team's page, and can be lifted individually in Score Management — or all at once with **Remove all**
- Re-running it is safe: rows are tagged `metadata.kind = "attendance_penalty"` and anyone already carrying one is skipped, so a second click can't double-charge. Crossed-out players are never charged — a team shouldn't pay for someone it already replaced
- The whole thing is **admin-only**. Volunteers work the door but don't decide what absence costs, so the panel is hidden from them (and from an admin using "view as volunteer")

### Admin dashboard
- Removed the **Wager History** card. The page itself is untouched and still works at `/admin/wagers`, it just isn't linked from the dashboard any more

### Schema — two files to run, once each
- **`supabase/checkins.sql`** — `roster_checkins` holds one row per player who has arrived (`player_id` PK, `checked_in_at`, `checked_in_by`). Presence *is* the state: no row means not here yet, so checking someone out is a delete and there's nothing to reconcile
  - Deliberately a separate table rather than a column on `roster_players`: RLS can't grant write access to individual columns, so a check-in column would have handed volunteers the whole roster. This table is the only thing they can write, and the roster itself stays admin-only
  - Unlike scores and rosters it is **not** publicly readable — who has and hasn't turned up is attendance data about named individuals, and nothing on the public site needs it. Reads and writes are both limited to admins and volunteers via the existing `is_event_recorder()` helper
- **`supabase/migrate_admin_only_deductions.sql`** — adds `public.is_admin()` and splits the blanket volunteer write policy on `roster_scores` into per-command policies gated on the sign: volunteers may only insert rows worth 0 or more, may not turn a row negative or edit one that is, and may not delete a negative row. So the admin-only rule holds at the database, not just at the route — a volunteer poking the API directly gets refused
  - Nothing legitimate is lost: team-event scores are all placements and tallies, so the recorder only ever writes positive rows, and the wager escrow's `-1` stakes go through `SECURITY DEFINER` functions that bypass RLS
- Both check-ins and penalty sweeps are written to the audit log, non-revertibly — they're a record of who worked the door and what it cost, and both are undoable in one click on the page itself

### Tests
- 15 new unit tests in `src/lib/checkin.test.ts` covering roster ordering, the crossed-out rules, each filter and the combination of them, and the per-team and overall tallies
- 17 new unit tests in `src/lib/penalties.test.ts` covering late vs absent classification, the cutoff boundary (arriving exactly on it counts as on time), re-run safety, crossed-out players, the summary totals, and the sign/validation rules for manual entries
- 2 new tests in `src/lib/tournamentPoints.test.ts` pinning the group-stage-only elimination rule across all three bracket stages
- Suite is now 192 tests

---

## v1.20 — Every team game on the leaderboard, Players board removed

### All four team games now have a leaderboard tab
- Added **Tail Grab** and **Relay** tabs to `/leaderboard`, so all four team games are on the board rather than only the two bracketed ones — the tab order now follows the order the games are played on the day: Teams · Solo · Events · Tug of War · Dodgeball · Tail Grab · Relay
- Both deep-link like the existing tabs: `?tab=tail-grab` and `?tab=conditioned-relay`
- Unlike Tug of War and Dodgeball there's no bracket to draw — each is a single recorded result per team — so the tabs show **how each total was made up**: Tail Grab breaks down by round (placement + tails, with round-2 tails shown at their doubled value), and the Relay shows each team's finishing time
- New `computeTeamEventStandings` (`src/lib/teamEvents.ts`) reads those results back out of the `roster_scores` rows the `/admin/team-events` recorder writes. Points come from the stored row rather than being recomputed, so a team-game board can never disagree with the team total the same row feeds; places are derived (fastest-first for the Relay, most points first for Tail Grab, ties sharing a place and the place below skipped)
- Board columns are generated from the event's own `teamScoring` config, so a change to the scoring rules reshapes the board without a per-event layout
- Added `TeamEventBoard` and a shared `TableCard`/`Th`/`TeamCell` module under `src/components/leaderboard/`, now used by both the solo per-event table and the new boards
- 5 new unit tests covering ranking, the per-component breakdown, tie handling, and the stored-points guarantee

### Players leaderboard removed
- Dropped the **Players** tab and the individual/MVP standings behind it — the Casualympics scores teams, and an individual board on the same page invited it to be read as a competing ranking
- Removed `computePlayerStandings` and `PlayerStanding` from `src/lib/roster.ts`, along with their tests
- Scores can still be attributed to a player in the admin recorders, and a team's page still shows its per-player breakdown (`playerPointsMap`) — attribution is now for the record only

---

## Unreleased (working changes since v1.04)

### Signup
- Removed white border outline from the signup page card

### Rules Page
- Added detailed solo event rules: Standing Long Jump, 100m Sprint, Triple Jump, 200m Sprint, Shotput, Garbage Basketball
- Added detailed team event rules: 7-Legged Race, Tail Grab, Dodgeball, Tug of War, Conditional Relay
- Added "Conditions" section rendering for events with leg conditions (e.g., Conditional Relay)
- Renamed "Conditioned 75m Relay" to "Conditional Relay" with 5 leg conditions
- Made setup section conditional (hidden when empty)

### Schedule & Calendar
- Created `schedule_entries` database table with RLS policies (public read, admin write)
- Built interactive Google Calendar-style day view component (`schedule-calendar.tsx`)
  - Hour grid (7 AM – 8 PM) with half-hour lines
  - Color-coded blocks by category (ceremony, solo event, team event, break, general)
  - Overlap detection with side-by-side column layout
  - Click empty space to create new entry (snaps to 15-min intervals)
  - Click existing blocks to edit
  - Category legend bar
- Created schedule entry form side panel (`schedule-entry-form.tsx`)
  - Fields: title, start/end time, location, category, event link, description
- Built admin schedule management page (`/admin/schedule`)
  - Two-panel layout: calendar + slide-in form
  - Full CRUD with audit logging
- Built public schedule page (`/schedule`)
  - Timeline view with event-day "Now" indicator and past-event dimming
  - Calendar view (read-only) reusing the admin calendar component
  - Toggle between Timeline and Calendar views (default: Calendar)
  - Wider layout (max-w-7xl) for better calendar visibility
- Added Schedule link with Clock icon to public navbar
- Added real-time subscription for schedule updates via `realtime-provider.tsx`
- Fixed greyed-out schedule entries: dimming only activates on the actual event date (2026-08-08)

### Admin Dashboard
- Merged "Event Management" and "Day Schedule" into single "Schedule & Events" admin link
- Fixed audit log display: corrected column names (`entity_type`, `actor_id`), added actor display name join
- Enhanced activity log to show actor name, action type, entity type, and detail context

### Audit Logging
- Created shared `logAudit()` utility (`src/lib/audit.ts`)
- Added audit logging to all admin operations: announcements (create/delete), schedule entries (create/update/delete), scores (create/update/delete/bulk delete)

### Score Management
- Fixed scores not displaying: disambiguated Supabase FK joins (`scores` table has two FKs to `users`)
- Inline editing: click pencil icon to edit score value and notes in-place (Enter to save, Escape to cancel)
- CSV export: download filtered scores as CSV with proper quoting for fields containing commas
- Bulk CSV import: upload or paste CSV data, auto-detects header row, matches event/team/participant by name, reports per-row errors
- Delete individual scores and "Delete All" with confirmation dialog
- Sortable table columns: click headers to sort by Event, Team, Participant, Result, or Date
- Search: filter scores by participant name or team name in real time
- Pagination: 25 scores per page with full navigation (First/Prev/pages/Next/Last), removed 50-score limit
- Added Date column to scores table
- Score count indicator with filtered vs. total display

### Branding
- Renamed event from "Neighborhood Olympics" to "Casualympics™" across the entire codebase
- Two-tone logo treatment: "CASUAL" in white + "YMPICS" in coral, with gold superscript TM
- Updated branding in navbar, footer, home page hero, dashboard, admin dashboard
- Updated browser tab title and meta description
- Updated all 6 Supabase email templates (signup confirmation, invite, reset password, magic link, reauthentication, email change)
- Updated database schema comment and seed script

### Landing Page
- Redesigned landing page with a minimal, clean layout
  - Simplified hero: large two-tone title, event date badge, compact stat row, softer background blurs
  - Quick-links strip below hero with icon + label for Leaderboard, Teams, Schedule, Rules
  - Events section split into Solo and Team grids with compact event cards (icon, name, scoring type)
  - Streamlined CTA section with medal icon and concise copy
  - Removed features grid section in favor of direct navigation
  - Narrower max-width (max-w-5xl) for a more focused reading experience
- Added countdown timer targeting Aug 8, 2026 at 10 AM
  - `useCountdown` hook with interval-based updates
  - Shows days, hours, minutes, seconds with tabular-nums for stable widths
  - Displays "Game Day is Here!" message when countdown reaches zero
- Updated hero tagline to "Get your teams together. Let's have some fun."

### Leaderboard
- Converted from multi-page to single-page inline event view
  - Event buttons toggle selection to show scores inline
  - "Overall" link returns to main leaderboard view
  - Handles both solo and team scoring display

### Announcements
- Replaced persistent banner with subtle toast notifications
  - Bottom-right positioned, frosted glass styling
  - Fetches latest announcement on mount (late arrivals see it)
  - Real-time subscription for new announcements
  - SessionStorage tracking for dismissed announcements
  - Color accent line and type-colored icon

### User Activity Tracking
- Created `user_activity` database table with RLS policies
- Added `logActivity()` helper function in `src/lib/audit.ts`
- Tracks user actions: sign-in, team creation, team join, team leave
- Activity logged from login, team create, and team detail pages

### Admin Audit Log Page (`/admin/audit`)
- Two-tab interface: "Admin Actions" and "User Activity"
- Admin tab: filters by action type and actor, sort order toggle, paginated table (25/page)
- User tab: filters by action type and user, sort order toggle, paginated table
- Server-side filtering via Supabase `.eq()` queries with `.range()` pagination
- Reusable `Pagination` component
- Added "Activity Logs" link to admin dashboard with ScrollText icon

### Project
- Created `CHANGELOG.md` to track features added per commit

---

## v1.16 — Color teams, runner logo & consolidated tournaments

### Teams by color
- Teams are now identified by **color** instead of number — the nine teams became Red, Green, Dark Blue, Light Blue, Yellow, Purple, Orange, Pink, and Grey, with each team's card, icon, and leaderboard avatar painted its own color
- Colors are assigned to the existing player groups in a random shuffle (`supabase/migrate_team_colors.sql`); the seed in `supabase/roster.sql` ships one fixed shuffle for fresh databases
- Added `src/lib/colors.ts` with the canonical color palette and a `readableTextColor` helper so team initials stay legible (dark text on light tiles like Yellow/Light Blue, white on dark ones) across the teams pages, leaderboard, and admin recorders

### Runner logo (brand mark)
- Replaced the Flame logo with a new **running-figure mark** (`RunnerMark`) in the navbar, footer, and the login/signup screens
- Swapped the site favicon from `favicon.ico` to a new `icon.svg`

### Tournaments moved into the Leaderboard
- Added **Tug of War** and **Dodgeball** tabs to `/leaderboard` (six-tab segmented nav), each showing its group stage and playoff bracket via a shared `BracketTab`
- The leaderboard now deep-links by tab — `?tab=tug`, `?tab=dodgeball`, etc. — reading the active tab from the URL on load
- The standalone `/tug-of-war` and `/dodgeball` pages now redirect to their leaderboard tabs, and the two links were removed from the navbar

### Schedule — live "happening now" marker
- Added a live status banner to `/schedule` that updates every minute and covers every point in the day: a pre-event countdown ("N days to go"), the current/next item during event day, gaps between items, after the last item, and an "all done" state once the games wrap

### Rules & event content
- **Conditional Relay:** the specific leg conditions are now kept secret until closer to the event — the game's rules page shows a "Leg Conditions" announcement placeholder instead, and the detailed conditions + condition-specific equipment were removed from the event data; relay wording was tightened (tag-based handoffs, clearer restart rule)
- Clarified team size to **6 players per team** (Tail Grab now references "Players 2 through 6")
- Rebuilt the **Tail Grab explainer animation** for six players per team
- Trimmed redundant helper text from the Rules index (card descriptions and the solo/team section blurbs)

### Loading states — skeletons everywhere
- Removed the `AnimatedLoader` (the aurora/light-sweep/bouncing-dots panel added in v1.15) and its CSS; the login/signup gates now fall back to `PageSkeleton`, and the admin dashboard, Activity Logs, and Player Management use `SkeletonList` — so every loading state is now a content skeleton

---

## v1.15 — Format & FAQ page, simpler home

### Format & FAQ (new page)
- New **`/format`** ("How It Works") page that explains the event to a first-time player: what you're competing for, how points are earned, and an FAQ
- **How points work:** solo events award placement points (7 / 5 / 3 / 2 / 1) on a separate solo leaderboard, and the top 3 solo teams each carry +1 point onto the main team board plus playoff priority; team events feed the team total directly (each event's own scoring shown — Tail Grab, Tug of War, Dodgeball, Conditional Relay, with the relay worth the most)
- Explains the two team-focused leaderboards (Teams / Solo), tie handling, elimination rules, and where to find scores/schedule/rules
- Clarified that solo points don't contribute to team points directly — only the top-3 solo bonus does
- Content is derived from the scoring engine (placement scales from the scoring helpers, per-event text from each event's config) so it can't drift out of sync
- Added a **Format** link to the navbar; the scoring/FAQ content lives in a shared `FormatGuide` component

### Admin dashboard
- Made the tool cards uniform in size (equal-height grid) so the Solo Events / Team Events boxes line up, and shortened the Team Events card description to a single line

### Home page
- Rebuilt as a simple landing that points to the Format page: hero with a **Read the Format** button, a prominent **"read the format before game day"** banner, and a closing **Know Before You Go** call-to-action — all linking to `/format`
- Kept the countdown, the quick-links strip, and the full list of solo + team events (each linking to its rules page)
- Removed the dashboard-focused calls-to-action from the home page

### Navbar
- Removed the public **Dashboard** link from the navbar (top nav and the account dropdown); **Admin Dashboard** stays for admins and volunteers

### Loading states
- Replaced the spinning circle loaders across all pages with **skeleton loaders** — a new `Skeleton` / `SkeletonList` / `PageSkeleton` set mirrors the page content while it loads (leaderboard, teams, and every admin tool, plus the global route-transition loader and the dashboard). Removed the old `Spinner`/`FullPageLoader`
- Replaced the remaining plain-text "Loading…" states with a new on-theme **animated loading panel** (`AnimatedLoader`): a flowing navy→coral→gold aurora with a light sweep, a pulsing flame badge, and bouncing dots — used on the login/signup gates, Player Management, Activity Logs, and the admin activity feed
- The animated loader is fully responsive (fills its container / the viewport) and respects `prefers-reduced-motion`
- The Button's inline spinner (an in-progress action indicator) is unchanged

---

## v1.14 — Revertible activity logs, log paging & volunteer role

### Volunteers (new role)
- Added a third user role, **volunteer**, between participant and admin. Volunteers can sign in but only reach three admin tools — **Solo Events**, **Tug of War**, and **Dodgeball** — so they can help run those live events without full admin access
- The admin dashboard shows volunteers only their permitted cards; the navbar exposes the Admin Dashboard link to volunteers as well
- Middleware bounces volunteers away from any other `/admin` page (scores, roster, schedule, players, logs) back to the admin landing
- **Any admin** can appoint/remove volunteers (and promote/demote admins) from the Player Management page via a per-user role selector; you can't change your own role there. Role changes are recorded in the audit log
- **Signup access code:** the signup form now assigns a role based on which code is entered — the admin code (`ADMIN_SIGNUP_CODE`) makes an admin, the volunteer code (`VOLUNTEER_SIGNUP_CODE`, defaulting to `bestvolunteerever`) makes a volunteer. Signup copy is no longer admin-specific
- **Landing:** volunteers are sent to `/admin` (their tools) after login and after profile setup, instead of `/dashboard`
- **Signup goes straight to the dashboard:** the signup form now collects first/last name up front and creates the account with its profile already complete, so it redirects immediately to the dashboard (admins → `/dashboard`, volunteers → `/admin`) instead of routing through the separate profile-setup step (which could stall/loop)
- **View as volunteer:** admins get a "View as volunteer" button on the admin dashboard that previews the reduced volunteer experience (only the three tool cards, no activity feed) with a sticky banner and an "Exit preview" button; while previewing, the admin is kept within the volunteer-accessible tools. The preview is client-only and resets on refresh
- Database: `users.role` CHECK now allows `volunteer`, and a new "Admins can update any profile" RLS policy lets admins change other users' roles (still gated by the existing `enforce_role_change` trigger) — run `supabase/migrate_volunteer_role.sql` once in Supabase (also folded into `supabase/schemas/02_users.sql`)

### Activity logs — revert
- Admin actions on the core data tables (roster players, scores, solo results, schedule entries) can now be **reverted** directly from the Activity Logs page: undo a create by deleting the row, restore a delete by re-inserting it, or roll an update back to its previous values
- Each admin action now records a snapshot (`table_name`, `row_id`, `before`, `after`) so the reversal is exact; a **Revert** button appears on eligible entries with a confirmation dialog describing what will happen
- Reverting marks the original entry as reverted (kept in the log, dimmed) and records the reversal itself as a separate `revert` entry for accountability
- Tournament/bracket actions (Tug of War, Dodgeball) are intentionally **not** revertible — undoing them would leave derived seeding/bracket state inconsistent
- Historical entries logged before this release have no snapshot and show as non-revertible

### Activity logs — paging & filters
- Added a **per-page selector** (5 / 20 / 50, default 20) shared across both the Admin Actions and User Activity tabs
- (Filtering by the user/admin who performed an action already existed via the actor dropdown on each tab)

### Database
- `audit_log` gains `table_name`, `row_id`, `before`, `after`, `reverted_at`, `reverted_by` columns plus an owner-only UPDATE policy — run `supabase/migrate_audit_revert.sql` once in Supabase (also folded into `supabase/schemas/07_audit.sql`)

### Navbar & mobile
- Slightly tightened desktop nav link spacing so the links fit better before the mobile breakpoint
- Eliminated mobile horizontal scroll: added a page-level `overflow-x: clip` (sticky-safe, unlike `hidden`) on `html`/`body`, which also contains the off-canvas mobile sidebar that sits translated off the right edge while closed. Wide tables and the event tabs keep their own opt-in `overflow-x-auto`

### Team-event results recorder (new feature)
- New **Team Events** hub on the admin dashboard (replacing the separate Tug of War / Dodgeball cards): admin dashboard → Team Events → the four team games, each on its own page
- **Tail Grab** and **Conditional Relay** get a built-in results recorder (mirroring the Solo Events flow); **Tug of War** and **Dodgeball** link out to their existing tournament tools
- **Tail Grab recorder:** per team, enter Round 1 and Round 2 separately (placement + tails grabbed per round). Points are computed automatically (placement points + tails, round-2 tails worth ×2) with a live per-round subtotal
- **Conditional Relay recorder:** enter each team's final time; the app ranks teams fastest-to-slowest and awards placement points (15/12/10/8/6/5/3/2/1) with standard-competition tie handling, re-ranking the whole field whenever a time changes
- Computed results are written as ordinary `roster_scores` rows, so they flow into the leaderboard exactly like manually-entered points — **Score Management is unchanged** and still available for ad-hoc awards
- Volunteers can use the recorder/hub (added to the volunteer-accessible admin paths)
- Added a generic `group` field to team scoring components (drives the Round 1 / Round 2 sections) and a `computeRelayStandings` helper, both unit-tested (6 new tests, 74 total)
- Database: `roster_scores` gains a `metadata` JSONB column that stores the raw inputs behind each computed total so results can be reopened and edited — run `supabase/migrate_roster_scores_metadata.sql` once in Supabase (also folded into `supabase/roster.sql`)

### Player Management — account removal
- Any account can now be **removed** from Player Management (admins included) except your own, which would lock you out
- Removal runs server-side via the service role (`/api/admin/delete-user`): it deletes both the login (`auth.users`) and the profile, cleaning up foreign-key references safely — authored content (events, schedule, teams, announcements) is reassigned to the acting admin rather than cascade-deleted
- The player list was rebuilt as a responsive card layout (no horizontal scroll)

### Activity logs — preserve deleted accounts
- A removed account's history is now **kept and stays readable**: `audit_log.actor_id` and `user_activity.user_id` switch to `ON DELETE SET NULL`, and each row snapshots the actor/user display name at write time (via triggers), so entries show the original name marked "(removed)" instead of "Unknown"
- The Activity Logs tables were rebuilt as responsive card lists (no horizontal scroll)
- Database — run `supabase/migrate_preserve_deleted_actor_trail.sql` once in Supabase (also folded into `supabase/schemas/07_audit.sql`)

### Signup
- Profile-setup sample name now reads "Michael Kwon"

---

## v1.13 — Solo events, scoring test suite & CI

### Solo events (new feature)
- Standalone solo-event scoring universe: each of the nine roster teams enters exactly one participant per solo event, recorded as a single raw result per team per event
- Admins record the raw measurement (time / distance / points) per team; the app ranks the teams within each event and awards placement points (1st=7, 2nd=5, 3rd=3, 4th=2, 5th=1, else 0), with standard-competition tie handling (tied teams share the higher place and the next place is skipped)
- Solo points accumulate into a **separate** solo team leaderboard and never mix into the team-event totals — the only crossover is that the top 3 solo teams each earn a +1 team-event point and a wildcard "priority" marker
- New scoring/data helpers in `src/lib/solo.ts`: `fetchSoloResults`, `computeEventStandings` (per-event ranking + ties), `computeSoloTeamStandings` (rollup + top-3 flag), `soloBonusByTeam`, and `soloPriorityTeamIds`

### Leaderboard
- Rebuilt with four tabs — Teams, Solo, Individual Events, Players
- Team standings now fold in the +1 solo bonus (surfaced as a badge on the team row)
- Individual Events tab: pick a solo event to see the per-team placement table with results formatted in the event's unit
- Replaced the horizontally-scrolling tab bar with a non-scrolling responsive segmented control (2×2 on mobile, 4-across on desktop); trimmed the tab labels and let the event-selector chips wrap instead of scroll

### Tournament engine
- `computeQualifiers` now accepts the solo top-3 "priority" set: when the 2nd-place teams tie for the wildcard, a single priority-marked team advances automatically; if none or several share priority the tie stays manual

### Admin
- New admin page `/admin/solo` to record, edit, and delete solo results per team per event, with live per-event standings and audit logging
- Added a "Solo Events" card to the admin dashboard

### Testing & CI
- Added Vitest with 68 unit tests over the scoring functions: `events` (input parsing/formatting round-trips, placement tables, component math), `solo` (ranking direction, ties, top-3 bonus), `roster` (team/player totals + bonus), and `tournament` (seeding, group standings, wildcard resolution)
- Shared test factories in `src/lib/test-fixtures.ts`; added `npm test` and `npm run test:watch` scripts
- New GitHub Actions workflow (`.github/workflows/ci.yml`): typecheck + tests on every push/PR to `main`; lint runs non-blocking for now (pre-existing lint debt)

### UX
- Added route-loading and session scaffolding: `loading.tsx`, a top navigation-progress bar (`navigation-progress.tsx`), an `auth-provider`, and a shared `spinner` component

### Database
- New schema file: `supabase/solo_events.sql` — `solo_results` table (one result per team per event, `UNIQUE (event_slug, team_id)`) with public-read/admin-write RLS (run once in Supabase)

---

## v1.12 — Dodgeball tournament

### Dodgeball (new feature)
- New standalone tournament layered on the roster teams, run after Tug of War, mirroring its group-stage → randomized playoff-bracket format (display/tracking only; placement points still awarded through the normal score tools)
- Groups snapshot the current overall team standings at lock time (which already include Tug of War points) and split them with a **snake seeding**: rank {1,6,7} → A, {2,5,8} → B, {3,4,9} → C
- Group stage is a round robin (best-of-3, round wins tracked); the three group winners plus the best 2nd-place team (with manual tiebreaker) advance to a randomized 4-team bracket (semifinals → final + 3rd-place match)

### Shared tournament engine
- Extracted the group-stage/bracket logic shared by Tug of War and Dodgeball into `src/lib/tournament.ts` (parameterized by table names + a group-seeding function; provides `assignGroupsInterleaved` and `assignGroupsSnake`)
- `src/lib/tug.ts` is now a thin config wrapper over the engine; `src/lib/dodgeball.ts` added alongside it
- Shared read-only display components `src/components/tournament/tournament-groups.tsx` and `tournament-bracket.tsx`; the existing `tug-groups`/`tug-bracket` are now thin wrappers over them

### Admin & Public
- New admin page `/admin/dodgeball` with the same 3-step flow as Tug of War (lock groups → record round wins → resolve wildcard & seed/record the bracket), plus "Reset tournament" and audit logging
- Added a "Dodgeball" card to the admin dashboard
- New public page `/dodgeball` (with a pre-lock "not started yet" state) and a "Dodgeball" link with a ball icon in the public navbar

### Database
- New schema file: `supabase/dodgeball.sql` — `dodgeball_state`, `dodgeball_group_members`, `dodgeball_matches` with public-read/admin-write RLS (run once in Supabase)

---

## v1.11 — Owner-only activity logs & announcements removal

### Activity Logs (owner-only)
- Restricted the activity/audit logs to a single owner account (`kwon.mike90@gmail.com`); other admins can no longer see them
- Enforced at every layer: middleware redirect for `/admin/audit`, a client-side guard on the page, the hidden "Activity Logs" link and "Recent Activity" feed on the admin dashboard, and tightened RLS so only the owner can `SELECT`/`DELETE` from `audit_log` and `user_activity` (any admin may still generate entries)
- Added `AUDIT_LOG_EMAIL` / `canViewAuditLog()` helper in `src/lib/auth.ts`

### Announcements (removed)
- Removed announcement creation and all related UI: deleted the `/admin/announcements` composer and the toast overlay
- Unwired the announcements realtime subscription, the Zustand store state, and the announcement sections on the admin and user dashboards
- Removed the `Announcement`/`AnnouncementType`/`AnnouncementRead` types and the dead `announcement_reads` cleanup on player deletion
- The `announcements`/`announcement_reads` tables are left intact (no data dropped)

### Player Management
- Removed the "assign team" feature from `/admin/players` (assign/change/remove plus the Team column) — a vestige of the pre-roster auth-team model; the page now lists players and handles account removal only

### Database
- Updated audit-log RLS policies in `supabase/schema.sql` and `supabase/schemas/07_audit.sql`
- New migration: `supabase/migrate_restrict_audit_to_owner.sql` (run once in Supabase)

---

## v1.10 — Tug of War tournament

### Tug of War (new feature)
- New standalone tournament layered on the roster teams: group stage → randomized playoff bracket, tracked and displayed in-app (final placement points 5/3/2/1 are still awarded through the normal score tools)
- New database tables with public-read/admin-write RLS (`supabase/tug_of_war.sql`):
  - `tug_state` — single-row tournament state (`groups_locked`, `bracket_seeded`, admin-set `wildcard_team_id`)
  - `tug_group_members` — team → group (A/B/C) + snapshotted solo-standings seed
  - `tug_matches` — group round-robin and bracket matches with round-win scores and winner
- Group assignment snapshots the solo standings at lock time and splits teams by rank: {1,4,7} → A, {2,5,8} → B, {3,6,9} → C
- Group stage is a round robin (best-of-3 matches); standings rank by total round wins, then seed
- Qualifiers: each group winner plus the best of the three 2nd-place teams (by round wins); a 2nd-place tie is flagged for a manual tiebreaker
- Bracket: "Randomize seeding" shuffles the four qualifiers into two semifinals; the final and 3rd-place match auto-populate from the semifinal winners/losers

### Admin
- New admin page `/admin/tug-of-war` with a 3-step flow: lock standings & generate groups → record group round wins → resolve wildcard ties and seed/record the bracket
- "Reset tournament" clears all groups, matches, and bracket results to regenerate
- Added a "Tug of War" card to the admin dashboard and audit logging for lock/reset/seed/match/wildcard actions

### Public
- New public page `/tug-of-war` showing the group standings and playoff bracket (with a pre-lock "not started yet" state)
- Added a "Tug of War" link with Swords icon to the public navbar
- Teams page: per-team "Group A/B/C" badges plus a collapsible embedded Tug of War section (groups + bracket) once groups are locked
- New shared display components `src/components/tug/tug-groups.tsx` and `tug-bracket.tsx`

### Database
- New schema file: `supabase/tug_of_war.sql` (run once in Supabase)

---

## v1.09 — Roster teams & manual scoring overhaul

### Roster system (auth-free teams)
- Replaced the account-based team system with a plain-data roster model: teams and players are managed by admins as simple rows, no longer tied to participant auth accounts
- New tables with public-read/admin-write RLS (`supabase/roster.sql`): `roster_teams`, `roster_players`, and `roster_scores` (team- or player-level manual point entries), seeded with the nine teams and their players
- New shared data/aggregation helpers (`src/lib/roster.ts`): `fetchRosterData`, `computeTeamStandings` (team totals + ranking), `computePlayerStandings` (MVP leaderboard), and `playerPointsMap`
- Removed the old auth-based team flows: deleted `/teams/create`, `/admin/teams`, and the per-event `/leaderboard/[eventId]` page
- Rebuilt the public Teams page and team profile page around the roster model (members, per-player points, team scores)
- Rebuilt the Leaderboard around roster team standings plus an individual/MVP view
- Rebuilt Score Management (`/admin/scores`) to award team- and player-level points on the roster model
- New Team Management page (`/admin/roster`): move players between teams, cross out / restore, rename, add, and remove players — all with audit logging
- Removed "Create a Team" links from the footer and dashboard; dropped `/teams/create` from middleware protected/admin paths

### Event Rules
- Tightened solo event rules (Standing Long Jump, 100m/200m Sprint, Triple Jump, Shot Put): two-footed take-off, perpendicular measurement, individually timed runs started on the starter's visual arm-drop, torso-crossing finish definition, and one-handed shot put
- Added a Tail Grab animation component (`src/components/rules/tail-grab-animation.tsx`) used on the event rules page

### Database
- New schema file: `supabase/roster.sql` (run once in Supabase)

---

## v1.08 — Admin-only access, schedule sections & audit log clearing

### Authentication & Access
- Restricted sign-in to admin accounts only — non-admins can hold an account but cannot sign in
- New code-gated sign-up: `/signup` now takes a shared access code (`ADMIN_SIGNUP_CODE`) + email + password and creates an admin account directly via a server-side route using the Supabase service-role key — no schema edits needed to onboard an admin
- Replaced the email-OTP and Google OAuth sign-up/sign-in flows with email + password
- Enforced the admin gate in middleware, the login page, and the OAuth callback (account setup/recovery links stay reachable)
- Added a role-escalation guard trigger so a user cannot change their own role (only admins / the service role can)

### Schedule
- Added `section`, `section_note`, and `lead` columns to schedule entries
- Public schedule timeline now groups entries into phase sections (Pre-Event, Solo Events, Lunch, Team Events, Wrap-Up) with an auto-computed time range, optional section note, and a Lead per entry; default view switched to the grouped timeline
- Admin schedule form gained Section, Section Note, and Lead fields
- Seeded the full event-day schedule (`supabase/seed_schedule.sql`)

### Audit Log
- Added a "Clear log" action with confirmation modal on the activity logs page — clears the admin audit log or user activity log for the active tab, and records the clear itself for accountability
- Added admin DELETE RLS policies for `audit_log` and `user_activity`

### Database
- New one-time migration scripts: `migrate_remove_organizer.sql`, `migrate_clear_logs.sql`, `seed_schedule.sql`

---

## v1.07 — Scoring system & event updates

### Event Rules
- Updated Standing Long Jump fault note (starting on the line counts as an attempt)
- Rewrote Conditional Relay: 35m legs with 3 lanes and new leg conditions (three-legged, blindfold feed, cardboard walking, target toss, camping chair carry); refreshed equipment
- Removed the 7-Legged Race event entirely
- Added `scoring` summaries to team events, now surfaced on the rules detail page

### Solo Event Scoring
- Solo events now award per-individual placement points (1st=7, 2nd=5, 3rd=3, 4th=2, 5th=1, else 0); each participant's points contribute to their team total
- Individual results table shows each participant's own point contribution

### Team Event Scoring
- Added configurable team scoring in `events.ts` (`TeamScoringConfig`): `rank-by-time` and component-based (`placement` + `tally`) methods
- Conditional Relay is now timed — the dashboard ranks teams by time and awards placement points (15/12/10/8/6/5/3/2/1); added a team standings table ranked by time on the leaderboard
- Tug of War, Dodgeball, and Tail Grab use placement + tally entry (round wins, eliminations, tails); admin score form computes the total live from entered components
- Overall standings aggregate solo, relay, and tournament points correctly

### Cleanup
- Resolved pre-existing lint debt in touched files: hoisted `SortIcon` out of render, typed several `any` casts, removed an unused import

---

## v1.04 — `6a207da`
- Updated admin score recording privileges
- Admin score input work-in-progress

## v1.03 — `d959116`
- Fixed bug where a user could create a team when already on a team
- Prevented non-authenticated users from creating a team

## v1.02 — `dc9afe1`
- Added player management feature for admin users
- Added Supabase hydration ignore configuration
- Admin score input work-in-progress

## v1.01 — `7d8f959`
- Updated rules page layout
- Created custom HTML email link templates for user invitations

## v1.0 — `999dda2`
- Added authentication system (sign up, sign in, sign out)
- Added update/reset password configuration

## Initial Commit — `625489b`
- Project scaffolding: Next.js App Router, Supabase, Tailwind CSS, TypeScript
- Base layout, theming, and UI component library
- Team creation and management
- Leaderboard page
- Rules page structure
- Admin dashboard shell
