-- DRAFT: review access requirements and test on staging before applying.
-- Member reads now go through Express, which returns a public field whitelist;
-- authenticated admin reads/writes use the server-side service_role client.
-- This prevents direct publishable-key queries from retrieving private columns.
BEGIN;

DO $$
DECLARE
  policy_name text;
BEGIN
  IF to_regclass('public.members') IS NULL THEN
    RAISE EXCEPTION 'Expected public.members table was not found; inspect the active schema before applying.';
  END IF;

  REVOKE ALL PRIVILEGES ON TABLE public.members FROM PUBLIC, anon, authenticated;
  ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

  FOR policy_name IN
    SELECT pol.polname FROM pg_policy pol
    WHERE pol.polrelid = 'public.members'::regclass
  LOOP
    EXECUTE format('DROP POLICY %I ON public.members', policy_name);
  END LOOP;
END $$;

COMMIT;
