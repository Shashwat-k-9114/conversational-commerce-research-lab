-- Supabase-only hardening (run once after the drizzle migrations). Replace :APP_PASSWORD with a long random value
-- and store the same value only in the Vercel DATABASE_URL secret. Never commit the real password.
--
-- 1. Least-privilege application role (DML only: no DDL, no TRUNCATE, no superuser rights).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cclab_app') THEN
    CREATE ROLE cclab_app LOGIN PASSWORD ':APP_PASSWORD' NOINHERIT;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO cclab_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO cclab_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO cclab_app;
-- 2. Close Supabase's auto-generated REST API (PostgREST) to the public anon/authenticated roles.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
-- 3. Row-level security on every table, with one policy that only the app role satisfies.
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS cclab_app_all ON %I', t);
    EXECUTE format('CREATE POLICY cclab_app_all ON %I FOR ALL TO cclab_app USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;
