-- Staff status profile + RBAC permission persistence
-- Run this in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS public.staff_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'on_leave', 'inactive')),
  shift_label TEXT NOT NULL DEFAULT '09:00 AM - 06:00 PM',
  today_sales NUMERIC NOT NULL DEFAULT 0,
  tickets INTEGER NOT NULL DEFAULT 0,
  last_active_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id)
);

CREATE TABLE IF NOT EXISTS public.staff_role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'cashier', 'inventory')),
  module_name TEXT NOT NULL,
  can_view BOOLEAN NOT NULL DEFAULT FALSE,
  can_create BOOLEAN NOT NULL DEFAULT FALSE,
  can_edit BOOLEAN NOT NULL DEFAULT FALSE,
  can_approve BOOLEAN NOT NULL DEFAULT FALSE,
  can_export BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, role, module_name)
);

CREATE INDEX IF NOT EXISTS idx_staff_profiles_tenant_user ON public.staff_profiles(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_staff_permissions_tenant_role ON public.staff_role_permissions(tenant_id, role);

ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_role_permissions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
	  IF NOT EXISTS (
	    SELECT 1 FROM pg_policies
	    WHERE schemaname = 'public' AND tablename = 'staff_profiles' AND policyname = 'staff_profiles_select'
	  ) THEN
	    CREATE POLICY staff_profiles_select
	      ON public.staff_profiles
	      FOR SELECT
	      USING (tenant_id = public.user_tenant_id());
	  END IF;

	  IF NOT EXISTS (
	    SELECT 1 FROM pg_policies
	    WHERE schemaname = 'public' AND tablename = 'staff_profiles' AND policyname = 'staff_profiles_insert'
	  ) THEN
	    CREATE POLICY staff_profiles_insert
	      ON public.staff_profiles
	      FOR INSERT
	      WITH CHECK (tenant_id = public.user_tenant_id());
	  END IF;

	  IF NOT EXISTS (
	    SELECT 1 FROM pg_policies
	    WHERE schemaname = 'public' AND tablename = 'staff_profiles' AND policyname = 'staff_profiles_update'
	  ) THEN
	    CREATE POLICY staff_profiles_update
	      ON public.staff_profiles
	      FOR UPDATE
	      USING (tenant_id = public.user_tenant_id())
	      WITH CHECK (tenant_id = public.user_tenant_id());
	  END IF;

	  IF NOT EXISTS (
	    SELECT 1 FROM pg_policies
	    WHERE schemaname = 'public' AND tablename = 'staff_profiles' AND policyname = 'staff_profiles_delete'
	  ) THEN
	    CREATE POLICY staff_profiles_delete
	      ON public.staff_profiles
	      FOR DELETE
	      USING (tenant_id = public.user_tenant_id());
	  END IF;

	  IF NOT EXISTS (
	    SELECT 1 FROM pg_policies
	    WHERE schemaname = 'public' AND tablename = 'staff_role_permissions' AND policyname = 'staff_permissions_select'
	  ) THEN
	    CREATE POLICY staff_permissions_select
	      ON public.staff_role_permissions
	      FOR SELECT
	      USING (tenant_id = public.user_tenant_id());
	  END IF;

	  IF NOT EXISTS (
	    SELECT 1 FROM pg_policies
	    WHERE schemaname = 'public' AND tablename = 'staff_role_permissions' AND policyname = 'staff_permissions_insert'
	  ) THEN
	    CREATE POLICY staff_permissions_insert
	      ON public.staff_role_permissions
	      FOR INSERT
	      WITH CHECK (tenant_id = public.user_tenant_id());
	  END IF;

	  IF NOT EXISTS (
	    SELECT 1 FROM pg_policies
	    WHERE schemaname = 'public' AND tablename = 'staff_role_permissions' AND policyname = 'staff_permissions_update'
	  ) THEN
	    CREATE POLICY staff_permissions_update
	      ON public.staff_role_permissions
	      FOR UPDATE
	      USING (tenant_id = public.user_tenant_id())
	      WITH CHECK (tenant_id = public.user_tenant_id());
	  END IF;

	  IF NOT EXISTS (
	    SELECT 1 FROM pg_policies
	    WHERE schemaname = 'public' AND tablename = 'staff_role_permissions' AND policyname = 'staff_permissions_delete'
	  ) THEN
	    CREATE POLICY staff_permissions_delete
	      ON public.staff_role_permissions
	      FOR DELETE
	      USING (tenant_id = public.user_tenant_id());
	  END IF;
	END
	$$;
