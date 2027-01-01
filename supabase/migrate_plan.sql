-- ============================================================================
-- Virtualympics: the admins' PLAN tab
-- ============================================================================
-- Who holds each admin duty, and the to-do list for running the event.
-- Admins only. Safe to run more than once.

BEGIN;

-- One row per duty. user_id is the admin holding it (NULL = nobody yet).
CREATE TABLE IF NOT EXISTS public.vo_admin_duties (
  duty TEXT PRIMARY KEY CHECK (duty IN ('logistics', 'broadcast')),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO public.vo_admin_duties (duty) VALUES ('logistics'), ('broadcast')
ON CONFLICT (duty) DO NOTHING;

-- The to-do list. key is set on the starter tasks below, so running this
-- again doesn't add them twice; admins' own tasks have none.
CREATE TABLE IF NOT EXISTS public.vo_plan_tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  key TEXT UNIQUE,
  title TEXT NOT NULL,
  -- Which duty it falls under: 'logistics', 'broadcast', 'both', or NULL.
  duty TEXT CHECK (duty IN ('logistics', 'broadcast', 'both')),
  -- Day it's for, as shown (e.g. 'SUN 3'). Free text.
  due TEXT,
  done BOOLEAN NOT NULL DEFAULT false,
  done_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  done_by_name TEXT,
  done_at TIMESTAMPTZ,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['vo_admin_duties', 'vo_plan_tasks'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_admin', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL USING (public.vo_is_admin()) WITH CHECK (public.vo_is_admin())',
      t || '_admin', t
    );
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format(
      'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.vo_audit_row()',
      t || '_audit', t
    );
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;

-- Starter tasks. Edit, tick off or remove them on the PLAN tab.
INSERT INTO public.vo_plan_tasks (key, title, duty, due, sort_order) VALUES
  ('kahoot',      'Run the Kahoot and enter everyone''s scores', 'both', 'BEFORE SUN 3', 10),
  ('captains',    'Pick the 6 captains from the ranking (PRELIM, then USERS)', 'both', 'BEFORE SUN 3', 20),
  ('discord',     'Set up a Discord voice channel per team, and one per match', 'logistics', 'BEFORE SUN 3', 30),
  ('draft',       'Run the draft', 'both', 'SUN 3', 40),
  ('pools',       'Set team pools and managers, and check the week''s times (SCHEDULE)', 'logistics', 'SUN 3', 50),
  ('installs',    'Check every player has Block 1 games installed', 'logistics', 'SUN 3', 60),
  ('broadcast',   'Set up the broadcast and a POV for each match', 'broadcast', 'MON 4', 70),
  ('b1-checkin',  'Check-in: Discord 15 min before, lobby 10 min before', 'logistics', 'MON 4 + TUE 5', 80),
  ('b1-points',   'Enter Block 1 results and bonus points', 'both', 'MON 4 + TUE 5', 90),
  ('duel-draw',   'Run the duel draw live', 'broadcast', 'WED 6', 100),
  ('draw-times',  'Give each pair of captains a draw time, and tell their teams (SCHEDULE, EDIT)', 'logistics', 'WED 6', 105),
  ('lineups',     'Get every duel lineup in, then reveal and lock them', 'logistics', 'WED 6', 120),
  ('duels',       'Call every duel winner by Thu 11 PM (PLAN, DUELS)', 'both', 'WED 6 + THU 7', 130),
  ('b2-points',   'Create the squad matches from the draw (DUELS), then enter their results', 'both', 'FRI 8', 145),
  ('seeds',       'Lock seeds and build the bracket', 'both', 'FRI 8', 150),
  ('finals',      'Run Finals Day', 'both', 'SAT 9', 160)
ON CONFLICT (key) DO NOTHING;

COMMIT;

SELECT duty, user_id FROM public.vo_admin_duties ORDER BY duty;
SELECT count(*) AS tasks FROM public.vo_plan_tasks;
