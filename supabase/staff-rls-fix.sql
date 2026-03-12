-- Fix Staff module RLS policies to avoid policy recursion by using public.user_tenant_id().
-- Run this in Supabase SQL Editor once (safe to run multiple times).

-- Ensure helper exists (many setups already create this in auth-bootstrap / complete-setup).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'user_tenant_id'
      AND pg_function_is_visible(oid)
  ) THEN
    CREATE OR REPLACE FUNCTION public.user_tenant_id()
    RETURNS UUID AS $fn$
      SELECT tenant_id FROM public.users WHERE id = auth.uid()
    $fn$ LANGUAGE SQL SECURITY DEFINER;
  END IF;
END $$;

-- NOTE: These policy updates require the tables to exist.
-- If you see NOTICE about missing tables, run:
-- 1) staff-invitations.sql
-- 2) staff-rbac.sql

DO $$
BEGIN
  IF to_regclass('public.staff_invitations') IS NULL THEN
    RAISE NOTICE 'Skipping staff_invitations policies: public.staff_invitations does not exist. Run staff-invitations.sql first.';
  ELSE
    EXECUTE 'ALTER TABLE public.staff_invitations ENABLE ROW LEVEL SECURITY';

    EXECUTE 'DROP POLICY IF EXISTS staff_invitations_select ON public.staff_invitations';
    EXECUTE 'DROP POLICY IF EXISTS staff_invitations_insert ON public.staff_invitations';
    EXECUTE 'DROP POLICY IF EXISTS staff_invitations_update ON public.staff_invitations';

    EXECUTE $sql$
      CREATE POLICY staff_invitations_select
        ON public.staff_invitations
        FOR SELECT
        USING (tenant_id = public.user_tenant_id())
    $sql$;

    EXECUTE $sql$
      CREATE POLICY staff_invitations_insert
        ON public.staff_invitations
        FOR INSERT
        WITH CHECK (tenant_id = public.user_tenant_id())
    $sql$;

    EXECUTE $sql$
      CREATE POLICY staff_invitations_update
        ON public.staff_invitations
        FOR UPDATE
        USING (tenant_id = public.user_tenant_id())
        WITH CHECK (tenant_id = public.user_tenant_id())
    $sql$;
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('public.staff_profiles') IS NULL THEN
    RAISE NOTICE 'Skipping staff_profiles policies: public.staff_profiles does not exist. Run staff-rbac.sql first.';
  ELSE
    EXECUTE 'ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY';

    EXECUTE 'DROP POLICY IF EXISTS staff_profiles_select ON public.staff_profiles';
    EXECUTE 'DROP POLICY IF EXISTS staff_profiles_insert ON public.staff_profiles';
    EXECUTE 'DROP POLICY IF EXISTS staff_profiles_update ON public.staff_profiles';
    EXECUTE 'DROP POLICY IF EXISTS staff_profiles_delete ON public.staff_profiles';

    EXECUTE $sql$
      CREATE POLICY staff_profiles_select
        ON public.staff_profiles
        FOR SELECT
        USING (tenant_id = public.user_tenant_id())
    $sql$;

    EXECUTE $sql$
      CREATE POLICY staff_profiles_insert
        ON public.staff_profiles
        FOR INSERT
        WITH CHECK (tenant_id = public.user_tenant_id())
    $sql$;

    EXECUTE $sql$
      CREATE POLICY staff_profiles_update
        ON public.staff_profiles
        FOR UPDATE
        USING (tenant_id = public.user_tenant_id())
        WITH CHECK (tenant_id = public.user_tenant_id())
    $sql$;

    EXECUTE $sql$
      CREATE POLICY staff_profiles_delete
        ON public.staff_profiles
        FOR DELETE
        USING (tenant_id = public.user_tenant_id())
    $sql$;
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('public.staff_role_permissions') IS NULL THEN
    RAISE NOTICE 'Skipping staff_role_permissions policies: public.staff_role_permissions does not exist. Run staff-rbac.sql first.';
  ELSE
    EXECUTE 'ALTER TABLE public.staff_role_permissions ENABLE ROW LEVEL SECURITY';

    EXECUTE 'DROP POLICY IF EXISTS staff_permissions_select ON public.staff_role_permissions';
    EXECUTE 'DROP POLICY IF EXISTS staff_permissions_insert ON public.staff_role_permissions';
    EXECUTE 'DROP POLICY IF EXISTS staff_permissions_update ON public.staff_role_permissions';
    EXECUTE 'DROP POLICY IF EXISTS staff_permissions_delete ON public.staff_role_permissions';

    EXECUTE $sql$
      CREATE POLICY staff_permissions_select
        ON public.staff_role_permissions
        FOR SELECT
        USING (tenant_id = public.user_tenant_id())
    $sql$;

    EXECUTE $sql$
      CREATE POLICY staff_permissions_insert
        ON public.staff_role_permissions
        FOR INSERT
        WITH CHECK (tenant_id = public.user_tenant_id())
    $sql$;

    EXECUTE $sql$
      CREATE POLICY staff_permissions_update
        ON public.staff_role_permissions
        FOR UPDATE
        USING (tenant_id = public.user_tenant_id())
        WITH CHECK (tenant_id = public.user_tenant_id())
    $sql$;

    EXECUTE $sql$
      CREATE POLICY staff_permissions_delete
        ON public.staff_role_permissions
        FOR DELETE
        USING (tenant_id = public.user_tenant_id())
    $sql$;
  END IF;
END $$;
