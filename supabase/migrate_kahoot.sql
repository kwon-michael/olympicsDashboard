-- ============================================================================
-- The Kahoot, for picking captains
-- ============================================================================
-- Captains are the top 6 of Torch Run and the Kahoot added together. This
-- holds each player's Kahoot score, which account is theirs (for their Torch
-- Run best), and whether they've opted out of being captain.
-- Admins only. Safe to run more than once.

BEGIN;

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

-- Should list 29 names.
SELECT name FROM public.vo_kahoot ORDER BY sort_order;
