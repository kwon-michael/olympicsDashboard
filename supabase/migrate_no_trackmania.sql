-- ============================================================================
-- Virtualympics: Trackmania is out
-- ============================================================================
-- Switches the game and its fastest-lap bonus off, so they drop off the
-- format and games pages and out of Block 2 picks. Nothing is deleted.
-- Safe to run more than once.

UPDATE public.vo_games SET active = false WHERE id = 'trackmania';
UPDATE public.vo_earners SET active = false WHERE key = 'tm_fastest_lap';

SELECT id, active FROM public.vo_games WHERE id = 'trackmania';
SELECT key, active FROM public.vo_earners WHERE key = 'tm_fastest_lap';

-- Chess is played on lichess.
UPDATE public.vo_games SET name = 'Chess (lichess)' WHERE id = 'chess';
