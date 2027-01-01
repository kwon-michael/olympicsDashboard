-- ============================================================================
-- Save points: snapshot the whole event, and put it back later
-- ============================================================================
-- For a practice run of the event: save first, play it through, then restore.
-- Every restore saves the current state first, so a restore can be undone.
--
-- Saved and restored: teams, players, matches, drafts (and their secrets,
-- lineups and swap tokens), spins, points, the bracket, settings, Torch Run
-- runs, Kahoot scores, the PLAN to-dos and duties, and everyone's role.
-- Not touched: accounts themselves, the game list, points lines, draft
-- templates and the audit log.
--
-- Safe to run more than once.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.vo_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  label TEXT NOT NULL,
  -- 'save' = made by an admin; 'auto' = made just before a restore (the undo).
  kind TEXT NOT NULL CHECK (kind IN ('save', 'auto')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_by_name TEXT,
  -- Row counts per table, so the list can say what's in it without loading it.
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  data JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_vo_snapshots_created ON public.vo_snapshots(created_at DESC);

-- Admins can read the list. Nobody writes to it directly: only the functions below.
ALTER TABLE public.vo_snapshots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vo_snapshots_admin_read ON public.vo_snapshots;
CREATE POLICY vo_snapshots_admin_read ON public.vo_snapshots FOR SELECT USING (public.vo_is_admin());

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.vo_snapshots;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- The tables a save point covers, parents before children.
CREATE OR REPLACE FUNCTION public.vo_snapshot_tables()
RETURNS TEXT[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY[
    'vo_settings', 'vo_teams', 'vo_players', 'vo_matches', 'vo_drafts',
    'vo_draft_secrets', 'vo_lineups', 'vo_swap_tokens', 'vo_spins', 'vo_points',
    'vo_bracket_nodes', 'vo_prelim_runs', 'vo_kahoot', 'vo_plan_tasks', 'vo_admin_duties'
  ]
$$;

-- One line in the audit log for a whole save, restore or delete.
CREATE OR REPLACE FUNCTION public.vo_snapshot_audit(p_actor UUID, p_action TEXT, p_id UUID, p_op TEXT, p_after JSONB)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_headers JSON := NULLIF(current_setting('request.headers', true), '')::json;
  v_name TEXT;
  v_role TEXT;
BEGIN
  SELECT display_name, role INTO v_name, v_role FROM public.users WHERE id = p_actor;
  INSERT INTO public.vo_audit (request_id, actor_id, actor_name, actor_role, action, table_name, row_id, op, before, after)
  VALUES (
    NULLIF(v_headers->>'x-vo-request', '')::uuid, p_actor, v_name, v_role,
    p_action, 'vo_snapshots', p_id::text, p_op, NULL, p_after
  );
END $$;

-- Save the event as it is now. Returns the save point's id.
CREATE OR REPLACE FUNCTION public.vo_take_snapshot(p_label TEXT, p_kind TEXT, p_actor UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  t TEXT;
  v_rows JSONB;
  v_data JSONB := '{}'::jsonb;
  v_summary JSONB := '{}'::jsonb;
  v_id UUID;
BEGIN
  FOREACH t IN ARRAY public.vo_snapshot_tables() LOOP
    EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) FROM public.%I x', t) INTO v_rows;
    v_data := v_data || jsonb_build_object(t, v_rows);
    v_summary := v_summary || jsonb_build_object(t, jsonb_array_length(v_rows));
  END LOOP;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'role', role)), '[]'::jsonb)
    INTO v_rows FROM public.users;
  v_data := v_data || jsonb_build_object('users', v_rows);

  INSERT INTO public.vo_snapshots (label, kind, created_by, created_by_name, summary, data)
  VALUES (
    left(COALESCE(NULLIF(trim(p_label), ''), 'Save point'), 80), p_kind, p_actor,
    (SELECT display_name FROM public.users WHERE id = p_actor), v_summary, v_data
  )
  RETURNING id INTO v_id;

  IF p_kind = 'save' THEN
    PERFORM public.vo_snapshot_audit(p_actor, 'Save point: ' || left(COALESCE(NULLIF(trim(p_label), ''), 'Save point'), 80), v_id, 'INSERT', v_summary);
  END IF;
  RETURN v_id;
END $$;

-- Put the event back to a save point. Saves the current state first and
-- returns that undo point's id.
CREATE OR REPLACE FUNCTION public.vo_restore_snapshot(p_id UUID, p_actor UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_snap public.vo_snapshots;
  v_tables TEXT[] := public.vo_snapshot_tables();
  v_undo UUID;
  t TEXT;
  i INT;
  v_cols TEXT;
  fk RECORD;
  col RECORD;
  v_seq TEXT;
BEGIN
  SELECT * INTO v_snap FROM public.vo_snapshots WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That save point no longer exists.';
  END IF;

  v_undo := public.vo_take_snapshot('Before restoring "' || v_snap.label || '"', 'auto', p_actor);

  -- One audit line for the restore instead of one per row.
  FOREACH t IN ARRAY v_tables LOOP
    EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER USER', t);
  END LOOP;

  -- Empty the tables the save point has, children first. A table added after
  -- the save point was made is left as it is.
  FOR i IN REVERSE array_length(v_tables, 1)..1 LOOP
    t := v_tables[i];
    IF v_snap.data ? t THEN
      EXECUTE format('DELETE FROM public.%I WHERE true', t);
    END IF;
  END LOOP;

  -- Refill them, parents first.
  FOREACH t IN ARRAY v_tables LOOP
    CONTINUE WHEN NOT (v_snap.data ? t) OR jsonb_array_length(v_snap.data->t) = 0;

    EXECUTE format('CREATE TEMP TABLE _vo_snap (LIKE public.%I) ON COMMIT DROP', t);
    EXECUTE format('INSERT INTO _vo_snap SELECT * FROM jsonb_populate_recordset(NULL::public.%I, $1)', t)
      USING v_snap.data->t;

    -- Links to things outside the save point (accounts, games, points lines)
    -- that have since been removed: clear the link, or drop the row if it
    -- can't go without one.
    FOR fk IN
      SELECT a.attname AS col, a.attnotnull AS required, c.confrelid::regclass::text AS ref, fa.attname AS ref_col
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      JOIN pg_attribute fa ON fa.attrelid = c.confrelid AND fa.attnum = c.confkey[1]
      WHERE c.contype = 'f'
        AND c.conrelid = format('public.%I', t)::regclass
        AND array_length(c.conkey, 1) = 1
        AND NOT (c.confrelid::regclass::text = ANY (v_tables))
    LOOP
      IF fk.required THEN
        EXECUTE format('DELETE FROM _vo_snap s WHERE NOT EXISTS (SELECT 1 FROM %s r WHERE r.%I = s.%I)', fk.ref, fk.ref_col, fk.col);
      ELSE
        EXECUTE format('UPDATE _vo_snap s SET %I = NULL WHERE s.%I IS NOT NULL AND NOT EXISTS (SELECT 1 FROM %s r WHERE r.%I = s.%I)', fk.col, fk.col, fk.ref, fk.ref_col, fk.col);
      END IF;
    END LOOP;

    -- Only the columns the save point has, so a column added since gets its default.
    SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum) INTO v_cols
    FROM pg_attribute a
    WHERE a.attrelid = format('public.%I', t)::regclass
      AND a.attnum > 0 AND NOT a.attisdropped
      AND a.attgenerated = '' AND a.attidentity <> 'a'
      AND (v_snap.data->t->0) ? a.attname;

    EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM _vo_snap', t, v_cols, v_cols);
    DROP TABLE _vo_snap;

    -- Keep any counters ahead of the ids just put back.
    FOR col IN
      SELECT a.attname FROM pg_attribute a
      WHERE a.attrelid = format('public.%I', t)::regclass AND a.attnum > 0 AND NOT a.attisdropped
    LOOP
      v_seq := pg_get_serial_sequence(format('public.%I', t), col.attname);
      IF v_seq IS NOT NULL THEN
        EXECUTE format('SELECT setval(%L, COALESCE((SELECT max(%I) FROM public.%I), 0) + 1, false)', v_seq, col.attname, t);
      END IF;
    END LOOP;
  END LOOP;

  FOREACH t IN ARRAY v_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE TRIGGER USER', t);
  END LOOP;

  -- Roles, for accounts that still exist. Never the restoring admin's own,
  -- so nobody can lock themselves out.
  IF v_snap.data ? 'users' THEN
    UPDATE public.users u SET role = s.role
    FROM jsonb_to_recordset(v_snap.data->'users') AS s(id UUID, role TEXT)
    WHERE u.id = s.id AND u.id <> p_actor AND u.role IS DISTINCT FROM s.role;
  END IF;

  PERFORM public.vo_snapshot_audit(p_actor, 'Restored save point: ' || v_snap.label, p_id, 'UPDATE', v_snap.summary);
  RETURN v_undo;
END $$;

-- Delete a save point.
CREATE OR REPLACE FUNCTION public.vo_delete_snapshot(p_id UUID, p_actor UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_label TEXT;
BEGIN
  DELETE FROM public.vo_snapshots WHERE id = p_id RETURNING label INTO v_label;
  IF v_label IS NOT NULL THEN
    PERFORM public.vo_snapshot_audit(p_actor, 'Deleted save point: ' || v_label, p_id, 'DELETE', NULL);
  END IF;
END $$;

-- Only the server (service role) may call these.
REVOKE ALL ON FUNCTION public.vo_snapshot_audit(UUID, TEXT, UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vo_take_snapshot(TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vo_restore_snapshot(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vo_delete_snapshot(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vo_take_snapshot(TEXT, TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.vo_restore_snapshot(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.vo_delete_snapshot(UUID, UUID) TO service_role;

COMMIT;

-- Should list the new table, with no save points yet.
SELECT count(*) AS save_points FROM public.vo_snapshots;
