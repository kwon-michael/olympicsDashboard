-- ============================================================================
-- Hide the surprise Finals Day games
-- ============================================================================
-- The first three Finals Day games are announced on the day. Before this,
-- anyone could read every row of vo_games. Now the public and captains can
-- read every game except the finals games, apart from Jeopardy. Admins still
-- read everything. Safe to run more than once.

BEGIN;

DROP POLICY IF EXISTS vo_games_read ON public.vo_games;

CREATE POLICY vo_games_read ON public.vo_games FOR SELECT USING (
  category <> 'finals'
  OR id = 'jeopardy'
  OR public.vo_is_admin()
);

COMMIT;
