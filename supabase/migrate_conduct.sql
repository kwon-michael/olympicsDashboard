-- ============================================================================
-- No more short-handed penalty
-- ============================================================================
-- Matches start on time without waiting, so playing a player short no longer
-- costs points. Turns the earner off; past entries keep their points. Safe to
-- run more than once.

UPDATE public.vo_earners SET active = false WHERE key = 'c_short';

-- Should show active = false.
SELECT key, label, points, active FROM public.vo_earners WHERE key = 'c_short';
