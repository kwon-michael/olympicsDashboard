-- ============================================
-- The Virtualympics — event schema
-- ============================================
-- Everything the 2027 event runs on: teams, players, the game pools, the points
-- earners, draft templates, matches, drafts, blind lineups, the points ledger,
-- spins, the Finals Day bracket, the event switches and the audit trail.
--
-- Every table is prefixed `vo_` and none of them reference the 2026 tables, so
-- the old event's data is left exactly as it was. The one shared table is
-- public.users: players, admins and captains sign in with the same accounts as before.
--
-- The write model
-- ---------------
-- Every table is publicly readable (except the three noted below) and NONE has a
-- write policy. All writes go through the app's server actions, which check the
-- rules (whose turn, is the game still available, is the token used) and then
-- write with the service role. The browser can read and subscribe; it can never
-- write. That is what makes the server the single source of truth.
--
-- Hidden from the public, at the database level (so API calls can't see them
-- either, and Realtime only delivers them to people allowed to read them):
--   * vo_lineups        — a team's own captain and admins, until revealed
--   * vo_draft_secrets  — the simultaneous Block 1 choices, until both are in
--   * vo_audit          — admins only
--
-- The audit trail
-- ---------------
-- An AFTER trigger on every table writes a vo_audit row with the full before and
-- after of the row, in the same transaction as the write. The server tells the
-- trigger who is acting and what they're doing through request headers
-- (x-vo-actor, x-vo-action, x-vo-request), which PostgREST exposes to SQL as
-- `request.headers`. A write made any other way — say, by hand in the Supabase
-- SQL editor — is still logged, just without an actor.
--
-- Safe to run more than once: IF NOT EXISTS / CREATE OR REPLACE / DROP .. IF
-- EXISTS throughout, and the Realtime publication adds swallow duplicates.
--
-- Default event config (games, earners, draft templates, placeholder teams) is
-- NOT seeded here: it lives in src/lib/vo/defaults.ts and an admin loads it from
-- the control panel ("Load defaults"), which only inserts what's missing.
-- ============================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Helpers
-- ----------------------------------------------------------------------------
-- SECURITY DEFINER so they can read public.users from inside an RLS policy
-- without recursing through that table's own policies.
CREATE OR REPLACE FUNCTION public.vo_is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin');
$$;

-- ----------------------------------------------------------------------------
-- Teams and players
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vo_teams (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#16BA9F',
  banner_url TEXT,
  pool TEXT CHECK (pool IN ('A', 'B')),
  -- The account that captains this team. One team per account.
  captain_user_id UUID UNIQUE REFERENCES public.users(id) ON DELETE SET NULL,
  -- The team's current seed (1 = top). While seed_locked is true the seed is
  -- frozen, so a standings change can't flip "higher seed" mid-draft.
  seed INT,
  seed_locked BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- The admin who looks after the team on match nights (e.g. "Derek").
ALTER TABLE public.vo_teams ADD COLUMN IF NOT EXISTS manager TEXT;

CREATE TABLE IF NOT EXISTS public.vo_players (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  -- NULL = in the player pool, not yet drafted onto a team.
  team_id UUID REFERENCES public.vo_teams(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  is_captain BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vo_players_team ON public.vo_players(team_id);

-- ----------------------------------------------------------------------------
-- Event config: games, points earners, draft templates
-- ----------------------------------------------------------------------------
-- Text ids (e.g. 'lol', 'block2') so config reads plainly in the ledger and
-- the audit log.
CREATE TABLE IF NOT EXISTS public.vo_games (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('block1', 'block2', 'duel', 'finals')),
  players_per_side INT,
  install TEXT NOT NULL DEFAULT 'browser'
    CHECK (install IN ('browser', 'discord', 'install', 'switch')),
  win_condition TEXT,
  -- false = removed from the pool: gone from future drafts, still shown in
  -- drafts that already used it.
  active BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.vo_earners (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  points INT NOT NULL,
  block TEXT NOT NULL CHECK (block IN ('block1', 'block2', 'block3', 'conduct')),
  -- How often it can be earned, for display: 'match', 'show', 'day', or NULL.
  per TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.vo_draft_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  -- Which vo_games.category the draft draws from.
  game_category TEXT NOT NULL CHECK (game_category IN ('block1', 'block2', 'duel', 'finals')),
  -- The step list, e.g. [{"type":"ban","actor":"high"}, …]. See
  -- src/lib/vo/types.ts (TemplateStep) for the shape.
  steps JSONB NOT NULL,
  -- Template switches, e.g. {"captainCanSpin": true}.
  options JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- ----------------------------------------------------------------------------
-- Matches and drafts
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vo_matches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  block TEXT NOT NULL CHECK (block IN ('block1', 'block2', 'duel', 'finals')),
  round INT NOT NULL DEFAULT 1,
  team_a_id UUID REFERENCES public.vo_teams(id) ON DELETE SET NULL,
  team_b_id UUID REFERENCES public.vo_teams(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'drafting', 'ready', 'live', 'final', 'cancelled')),
  score_a INT,
  score_b INT,
  winner_team_id UUID REFERENCES public.vo_teams(id) ON DELETE SET NULL,
  -- Anything else the result carries (per-game winners, stat awards, notes).
  result JSONB NOT NULL DEFAULT '{}'::jsonb,
  scheduled_at TIMESTAMPTZ,
  -- Admin confirmation for generated matches (the Block 2 draw).
  confirmed BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vo_matches_block ON public.vo_matches(block, round);

CREATE TABLE IF NOT EXISTS public.vo_drafts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id UUID NOT NULL REFERENCES public.vo_matches(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL REFERENCES public.vo_draft_templates(id),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'paused', 'locked')),
  -- Snapshotted from the template when the draft is created, then filled in as
  -- the draft runs. See src/lib/vo/types.ts (DraftStep).
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_step_index INT NOT NULL DEFAULT 0,
  -- The seeds as they stood when the draft started. Fixed for the whole draft.
  high_seed_team_id UUID REFERENCES public.vo_teams(id) ON DELETE SET NULL,
  low_seed_team_id UUID REFERENCES public.vo_teams(id) ON DELETE SET NULL,
  -- Duel lineup flow (phase 4).
  lineups_revealed_at TIMESTAMPTZ,
  swap_window_open BOOLEAN NOT NULL DEFAULT false,
  lineups_locked_at TIMESTAMPTZ,
  -- Bumped on every write. A write that names an older version is rejected,
  -- which is what stops a double-click or a stale tab from acting twice.
  version INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vo_drafts_match ON public.vo_drafts(match_id);

-- Hidden submissions for simultaneous steps (Block 1's "agree"). The result is
-- copied onto the public draft step once both teams are in.
CREATE TABLE IF NOT EXISTS public.vo_draft_secrets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  draft_id UUID NOT NULL REFERENCES public.vo_drafts(id) ON DELETE CASCADE,
  step_index INT NOT NULL,
  team_id UUID NOT NULL REFERENCES public.vo_teams(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES public.vo_games(id),
  submitted_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (draft_id, step_index, team_id)
);

-- ----------------------------------------------------------------------------
-- Duel lineups and swap tokens
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vo_lineups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  draft_id UUID NOT NULL REFERENCES public.vo_drafts(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.vo_teams(id) ON DELETE CASCADE,
  -- { "<game id>": "<player id>", … }
  assignments JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_at TIMESTAMPTZ,
  revealed BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (draft_id, team_id)
);

CREATE TABLE IF NOT EXISTS public.vo_swap_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  draft_id UUID NOT NULL REFERENCES public.vo_drafts(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.vo_teams(id) ON DELETE CASCADE,
  used BOOLEAN NOT NULL DEFAULT false,
  used_at TIMESTAMPTZ,
  -- Which two games traded players, once used.
  detail JSONB,
  UNIQUE (draft_id, team_id)
);

-- ----------------------------------------------------------------------------
-- The points ledger
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vo_points (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  team_id UUID NOT NULL REFERENCES public.vo_teams(id) ON DELETE CASCADE,
  amount INT NOT NULL,
  earner_key TEXT REFERENCES public.vo_earners(key) ON DELETE SET NULL,
  block TEXT NOT NULL CHECK (block IN ('block1', 'block2', 'block3', 'conduct')),
  match_id UUID REFERENCES public.vo_matches(id) ON DELETE SET NULL,
  note TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Voided entries stay in the ledger and stop counting.
  voided BOOLEAN NOT NULL DEFAULT false,
  voided_at TIMESTAMPTZ,
  voided_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_vo_points_team ON public.vo_points(team_id);

-- Every entry written by one save (a quick-entry batch, or one points award to
-- several teams) shares a batch id, so the whole save can be voided or
-- restored in one go. NULL for entries saved before this column existed.
ALTER TABLE public.vo_points ADD COLUMN IF NOT EXISTS batch_id UUID;
CREATE INDEX IF NOT EXISTS idx_vo_points_batch ON public.vo_points(batch_id);

-- ----------------------------------------------------------------------------
-- Spins
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vo_spins (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  purpose TEXT NOT NULL CHECK (purpose IN ('draft_step', 'duel_draw', 'adhoc')),
  -- [{ "id": "...", "label": "...", "color": "#..." }, …] in wheel order.
  options JSONB NOT NULL,
  -- Chosen by the server (crypto-secure) before the row is written.
  result_index INT NOT NULL,
  nonce TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_ms INT NOT NULL DEFAULT 5000,
  triggered_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  draft_id UUID REFERENCES public.vo_drafts(id) ON DELETE CASCADE,
  step_index INT,
  -- 'replaced' by a re-spin, 'overridden' by a manual pick, 'cleared' by undo.
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'replaced', 'overridden', 'cleared')),
  replaced_by UUID REFERENCES public.vo_spins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vo_spins_started ON public.vo_spins(started_at DESC);

-- ----------------------------------------------------------------------------
-- Finals Day bracket
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vo_bracket_nodes (
  -- Stable ids like 'opening-1', 'winners-2', 'losers', 'grand'.
  id TEXT PRIMARY KEY,
  round TEXT NOT NULL CHECK (round IN ('opening', 'winners', 'losers', 'grand')),
  slot INT NOT NULL DEFAULT 1,
  game_id TEXT REFERENCES public.vo_games(id) ON DELETE SET NULL,
  -- Two teams for a head-to-head node; four for the losers bracket, three for
  -- the grand final.
  team_ids UUID[] NOT NULL DEFAULT '{}',
  winner_team_id UUID REFERENCES public.vo_teams(id) ON DELETE SET NULL,
  winner_goes_to TEXT,
  loser_goes_to TEXT,
  -- Times per run, scores, eliminations.
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- Event switches (single row)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vo_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  -- The panic switch: every captain action is refused while this is on.
  captains_frozen BOOLEAN NOT NULL DEFAULT false,
  freeze_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);
INSERT INTO public.vo_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
-- Torch Run hidden from everyone but admins.
ALTER TABLE public.vo_settings ADD COLUMN IF NOT EXISTS torch_hidden BOOLEAN NOT NULL DEFAULT false;

-- ----------------------------------------------------------------------------
-- Audit log
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vo_audit (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  -- Everything one server action wrote shares a request id, so an action that
  -- touched several rows reads as one entry.
  request_id UUID,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  -- Snapshots, so the trail stays readable if the account is removed.
  actor_name TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  row_id TEXT,
  op TEXT NOT NULL CHECK (op IN ('INSERT', 'UPDATE', 'DELETE')),
  before JSONB,
  after JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vo_audit_created ON public.vo_audit(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vo_audit_request ON public.vo_audit(request_id);

CREATE OR REPLACE FUNCTION public.vo_audit_row()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_headers JSON := NULLIF(current_setting('request.headers', true), '')::json;
  v_actor   UUID;
  v_action  TEXT;
  v_request UUID;
  v_before  JSONB;
  v_after   JSONB;
  v_name    TEXT;
  v_role    TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN v_before := to_jsonb(OLD); END IF;
  IF TG_OP <> 'DELETE' THEN v_after := to_jsonb(NEW); END IF;

  -- An UPDATE that changed nothing isn't worth a line in the log.
  IF TG_OP = 'UPDATE' AND v_before = v_after THEN
    RETURN NEW;
  END IF;

  IF v_headers IS NOT NULL THEN
    v_actor   := NULLIF(v_headers->>'x-vo-actor', '')::uuid;
    v_action  := NULLIF(v_headers->>'x-vo-action', '');
    v_request := NULLIF(v_headers->>'x-vo-request', '')::uuid;
  END IF;

  IF v_actor IS NOT NULL THEN
    SELECT display_name, role INTO v_name, v_role FROM public.users WHERE id = v_actor;
  END IF;

  INSERT INTO public.vo_audit
    (request_id, actor_id, actor_name, actor_role, action, table_name, row_id, op, before, after)
  VALUES (
    v_request, v_actor, v_name, v_role,
    COALESCE(v_action, lower(TG_OP) || ' ' || TG_TABLE_NAME),
    TG_TABLE_NAME,
    COALESCE(v_after->>'id', v_before->>'id', v_after->>'key', v_before->>'key'),
    TG_OP, v_before, v_after
  );

  RETURN COALESCE(NEW, OLD);
END $$;

-- ----------------------------------------------------------------------------
-- Triggers, RLS and Realtime for every table
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'vo_teams', 'vo_players', 'vo_games', 'vo_earners', 'vo_draft_templates',
    'vo_matches', 'vo_drafts', 'vo_draft_secrets', 'vo_lineups', 'vo_swap_tokens',
    'vo_points', 'vo_spins', 'vo_bracket_nodes', 'vo_settings'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format(
      'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.vo_audit_row()',
      t || '_audit', t
    );
  END LOOP;

  FOREACH t IN ARRAY ARRAY[
    'vo_teams', 'vo_players', 'vo_games', 'vo_earners', 'vo_draft_templates',
    'vo_matches', 'vo_drafts', 'vo_draft_secrets', 'vo_lineups', 'vo_swap_tokens',
    'vo_points', 'vo_spins', 'vo_bracket_nodes', 'vo_settings', 'vo_audit'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;

-- Public read for everything except the hidden tables (and games, below).
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'vo_teams', 'vo_players', 'vo_earners', 'vo_draft_templates',
    'vo_matches', 'vo_drafts', 'vo_swap_tokens', 'vo_points', 'vo_spins',
    'vo_bracket_nodes', 'vo_settings'
  ] LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (true)', t || '_read', t);
  END LOOP;
END $$;

-- Games: everything except the surprise Finals Day games (all but Jeopardy),
-- which only admins can read until they're announced on the day.
CREATE POLICY vo_games_read ON public.vo_games FOR SELECT USING (
  category <> 'finals'
  OR id = 'jeopardy'
  OR public.vo_is_admin()
);

-- A lineup: its own team's captain and admins, and everyone once revealed.
CREATE POLICY vo_lineups_read ON public.vo_lineups FOR SELECT USING (
  revealed
  OR public.vo_is_admin()
  OR EXISTS (
    SELECT 1 FROM public.vo_teams t
    WHERE t.id = vo_lineups.team_id AND t.captain_user_id = auth.uid()
  )
);

-- A hidden choice: its own team's captain and admins.
CREATE POLICY vo_draft_secrets_read ON public.vo_draft_secrets FOR SELECT USING (
  public.vo_is_admin()
  OR EXISTS (
    SELECT 1 FROM public.vo_teams t
    WHERE t.id = vo_draft_secrets.team_id AND t.captain_user_id = auth.uid()
  )
);

CREATE POLICY vo_audit_read ON public.vo_audit FOR SELECT USING (public.vo_is_admin());

-- ----------------------------------------------------------------------------
-- Torch Run, the prelim
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- The Kahoot, for picking captains (also migrate_kahoot.sql)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vo_kahoot (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  -- First name, plus a last initial where two share one.
  name TEXT NOT NULL UNIQUE,
  -- Their account, so their Torch Run best counts. NULL until an admin links it.
  user_id UUID UNIQUE REFERENCES public.users(id) ON DELETE SET NULL,
  -- NULL until it's entered.
  score INT CHECK (score IS NULL OR score >= 0),
  -- Said before the Kahoot that they don't want to be captain.
  opted_out BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0
);

ALTER TABLE public.vo_kahoot ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vo_kahoot_admin ON public.vo_kahoot;
CREATE POLICY vo_kahoot_admin ON public.vo_kahoot FOR ALL USING (public.vo_is_admin()) WITH CHECK (public.vo_is_admin());

DROP TRIGGER IF EXISTS vo_kahoot_audit ON public.vo_kahoot;
CREATE TRIGGER vo_kahoot_audit AFTER INSERT OR UPDATE OR DELETE ON public.vo_kahoot
  FOR EACH ROW EXECUTE FUNCTION public.vo_audit_row();

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.vo_kahoot;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- The players. Names already there are left alone.
INSERT INTO public.vo_kahoot (name, sort_order) VALUES
  ('Rouben', 1), ('Ryan', 2), ('Alec', 3), ('Leovico', 4), ('Daniel', 5),
  ('Leanne', 6), ('Amir', 8), ('Jean-Luc', 9), ('Victoria', 10),
  ('Tommy', 11), ('Cait', 12), ('Samuel', 13), ('Frank', 14), ('Fawad', 15),
  ('Aaron', 16), ('Kristo', 17), ('Arian', 18), ('Jaiden', 19), ('Shyan', 20),
  ('Dylan', 21), ('David', 22), ('Erol', 23), ('Becca', 24),
  ('Jacob', 26), ('Quin', 27), ('Thomas', 28), ('Michael', 29), ('Aaran', 30), ('Stepan', 31)
ON CONFLICT (name) DO NOTHING;

-- No longer playing. Only if they have no score yet, so nothing entered is lost.
DELETE FROM public.vo_kahoot WHERE name IN ('Ricky', 'Zahfir') AND score IS NULL;

COMMIT;
