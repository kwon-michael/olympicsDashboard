-- ============================================================================
-- Virtualympics: the admin who manages each team (shown on the SCHEDULE tab)
-- ============================================================================
-- Safe to run more than once.

ALTER TABLE public.vo_teams ADD COLUMN IF NOT EXISTS manager TEXT;

SELECT name, pool, manager FROM public.vo_teams ORDER BY sort_order;
