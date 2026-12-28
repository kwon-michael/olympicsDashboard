-- ============================================================================
-- Virtualympics: hide Torch Run from players (admins still see it)
-- ============================================================================
-- Starts off (visible), so nothing changes until an admin flips it on the
-- PRELIM tab. Safe to run more than once.

ALTER TABLE public.vo_settings ADD COLUMN IF NOT EXISTS torch_hidden BOOLEAN NOT NULL DEFAULT false;

SELECT torch_hidden FROM public.vo_settings WHERE id = 1;
