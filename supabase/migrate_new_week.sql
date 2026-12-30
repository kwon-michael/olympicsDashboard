-- ============================================================================
-- Virtualympics: the new week (Fall Guys out, duels Wed–Thu, squads Fri)
-- ============================================================================
-- Block 2 is now the duels (drawn Wed, played by Thu 11 PM) and Block 3 the
-- squad games (Fri). The stored block keys don't change: only labels do.
-- Fall Guys is out: its bonuses are switched off, nothing is deleted.
-- Safe to run more than once.

UPDATE public.vo_earners SET active = false WHERE key LIKE 'fg\_%';
UPDATE public.vo_earners SET label = 'Duel installs confirmed by Wednesday 6:00 PM' WHERE key = 'c_installs';
UPDATE public.vo_draft_templates SET name = 'Block 3: Squad Games (best of 3)' WHERE id = 'block2';
UPDATE public.vo_draft_templates SET name = 'Block 2: Duels (1v1, best of 5)' WHERE id = 'duel';

SELECT key, active FROM public.vo_earners WHERE key LIKE 'fg\_%';

-- No install deadline for duels: play any time before Thu 11 PM.
UPDATE public.vo_earners SET active = false WHERE key = 'c_installs';
-- Squad sizes: Rocket League and Bobble League 3v3, Codenames 2v2.
UPDATE public.vo_games SET players_per_side = 3 WHERE id IN ('rocket-league', 'bobble-league');
UPDATE public.vo_games SET players_per_side = 2 WHERE id = 'codenames';
