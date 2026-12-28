-- ============================================================================
-- Torch Run (the prelim), and open sign-up
-- ============================================================================
-- Adds the scores table and the times scores count between. Stops accounts'
-- emails being readable by everyone, now that anyone can sign up.
-- Safe to run more than once.

BEGIN;

-- When Torch Run scores count. NULL = no limit on that side.
ALTER TABLE public.vo_settings ADD COLUMN IF NOT EXISTS prelim_opens_at TIMESTAMPTZ;
ALTER TABLE public.vo_settings ADD COLUMN IF NOT EXISTS prelim_closes_at TIMESTAMPTZ;

-- One row per run. Written only by the server, which works the score out by
-- playing the run back (src/lib/vo/actions/prelim.ts).
CREATE TABLE IF NOT EXISTS public.vo_prelim_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  -- The name at the time, since players can't read each other's accounts.
  player_name TEXT NOT NULL,
  -- Decides the whole course.
  seed INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  score INT,
  ticks INT,
  embers INT,
  -- Took longer than it should have: worth an admin's look.
  flagged BOOLEAN NOT NULL DEFAULT false,
  -- Taken off the leaderboard by an admin.
  removed BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS idx_vo_prelim_runs_user ON public.vo_prelim_runs(user_id, score DESC);

ALTER TABLE public.vo_prelim_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vo_prelim_runs_read ON public.vo_prelim_runs;
CREATE POLICY vo_prelim_runs_read ON public.vo_prelim_runs FOR SELECT TO authenticated USING (
  (finished_at IS NOT NULL AND NOT removed)
  OR user_id = auth.uid()
  OR public.vo_is_admin()
);

-- Each player's best run, and how many they've had. Runs as whoever asks, so
-- the policy above still applies.
CREATE OR REPLACE VIEW public.vo_prelim_best WITH (security_invoker = true) AS
  SELECT DISTINCT ON (user_id)
    id, user_id, player_name, score, ticks, embers, flagged, finished_at,
    COUNT(*) OVER (PARTITION BY user_id) AS runs
  FROM public.vo_prelim_runs
  WHERE finished_at IS NOT NULL AND NOT removed
  ORDER BY user_id, score DESC, finished_at;

-- Only removing a score goes in the audit log; the runs are their own record.
DROP TRIGGER IF EXISTS vo_prelim_runs_audit ON public.vo_prelim_runs;
CREATE TRIGGER vo_prelim_runs_audit AFTER UPDATE ON public.vo_prelim_runs
  FOR EACH ROW WHEN (OLD.removed IS DISTINCT FROM NEW.removed)
  EXECUTE FUNCTION public.vo_audit_row();

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.vo_prelim_runs;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- Accounts, now that anyone can make one
-- ----------------------------------------------------------------------------
-- Every profile, email included, used to be readable by anyone. Now: your own,
-- and all of them for admins.
DROP POLICY IF EXISTS "Users can view all profiles" ON public.users;
DROP POLICY IF EXISTS "Users can view own profile" ON public.users;
CREATE POLICY "Users can view own profile" ON public.users
  FOR SELECT USING (auth.uid() = id OR public.vo_is_admin());

-- A profile somebody adds for themselves can only be a player's.
DROP POLICY IF EXISTS "Users can insert own profile" ON public.users;
CREATE POLICY "Users can insert own profile" ON public.users
  FOR INSERT WITH CHECK (auth.uid() = id AND role = 'participant');

-- Over the API, only an admin, or the server acting for one, may change a role.
-- Already in place since 2026; put back here because open sign-up depends on
-- it. The SQL editor has no claims and is let through: that's how a fresh
-- database gets its first admin.
CREATE OR REPLACE FUNCTION public.enforce_role_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_claims JSONB := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
    AND v_claims IS NOT NULL
    AND COALESCE(v_claims ->> 'role', '') <> 'service_role'
    AND NOT public.vo_is_admin()
  THEN
    RAISE EXCEPTION 'Only admins can change user roles';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trigger_enforce_role_change ON public.users;
CREATE TRIGGER trigger_enforce_role_change BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.enforce_role_change();

-- Role changes go in the audit log.
DROP TRIGGER IF EXISTS users_role_audit ON public.users;
CREATE TRIGGER users_role_audit AFTER UPDATE ON public.users
  FOR EACH ROW WHEN (OLD.role IS DISTINCT FROM NEW.role)
  EXECUTE FUNCTION public.vo_audit_row();

COMMIT;

-- Check: the only SELECT row should be "Users can view own profile".
SELECT policyname, cmd FROM pg_policies WHERE schemaname = 'public' AND tablename = 'users' ORDER BY cmd;
