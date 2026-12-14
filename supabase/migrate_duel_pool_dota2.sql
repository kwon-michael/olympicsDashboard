-- ============================================================================
-- Duel Night pool: Dota 2 replaces Pokemon Showdown everywhere, and Letter
-- League and Krunker.io are removed
-- ============================================================================
-- Leaves 9 duel games, matching the published format.
--
-- Pokemon Showdown becomes Dota 2 wherever it was used: draft bans and picks,
-- hidden choices, lineups, unboxing reels and match results. Then the Pokemon
-- Showdown row is deleted.
--
-- Letter League and Krunker.io are deleted if nothing used them, and switched
-- off otherwise, so an old draft that used one doesn't break.
--
-- Safe to run more than once.

BEGIN;

-- 1. Dota 2 (switched on if it's already there).
INSERT INTO public.vo_games (id, name, category, players_per_side, install, win_condition, active, sort_order)
SELECT 'dota2', 'Dota 2', 'duel', 1, 'install', NULL, true,
       COALESCE((SELECT MAX(sort_order) FROM public.vo_games WHERE category = 'duel'), 0) + 1
ON CONFLICT (id) DO UPDATE SET active = true;

-- 2. Every use of Pokemon Showdown becomes Dota 2.
UPDATE public.vo_drafts
SET steps = replace(steps::text, '"pokemon-showdown"', '"dota2"')::jsonb
WHERE steps::text LIKE '%"pokemon-showdown"%';

UPDATE public.vo_draft_secrets SET game_id = 'dota2' WHERE game_id = 'pokemon-showdown';

UPDATE public.vo_lineups
SET assignments = replace(assignments::text, '"pokemon-showdown"', '"dota2"')::jsonb
WHERE assignments::text LIKE '%"pokemon-showdown"%';

UPDATE public.vo_spins
SET options = replace(
      replace(options::text, '"pokemon-showdown"', '"dota2"'),
      '"Pokemon Showdown"', '"Dota 2"'
    )::jsonb
WHERE options::text LIKE '%"pokemon-showdown"%';

UPDATE public.vo_matches
SET result = replace(result::text, '"pokemon-showdown"', '"dota2"')::jsonb
WHERE result::text LIKE '%"pokemon-showdown"%';

DELETE FROM public.vo_games WHERE id = 'pokemon-showdown';

-- 3. Letter League and Krunker.io: delete where nothing refers to them.
DELETE FROM public.vo_games g
WHERE g.id IN ('letter-league', 'krunker')
  AND NOT EXISTS (SELECT 1 FROM public.vo_draft_secrets s WHERE s.game_id = g.id)
  AND NOT EXISTS (
    SELECT 1 FROM public.vo_drafts d, jsonb_array_elements(d.steps) st
    WHERE st->>'game_id' = g.id
  );

-- Any that a draft used: switched off, so new drafts never offer them.
UPDATE public.vo_games SET active = false WHERE id IN ('letter-league', 'krunker');

COMMIT;

-- Check: should list 9 active duel games, with Dota 2 and no Pokemon Showdown.
SELECT id, name, active FROM public.vo_games WHERE category = 'duel' ORDER BY sort_order;
