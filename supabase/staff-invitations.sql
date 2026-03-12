-- Staff invite workflow table for Staff & RBAC module

CREATE TABLE IF NOT EXISTS public.staff_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  invited_role TEXT NOT NULL CHECK (invited_role IN ('owner', 'manager', 'cashier', 'inventory')),
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invite_token TEXT NOT NULL UNIQUE,
  auth_user_id UUID,
  invited_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.staff_invitations
  ADD COLUMN IF NOT EXISTS auth_user_id UUID;

CREATE INDEX IF NOT EXISTS idx_staff_invitations_tenant_status
  ON public.staff_invitations(tenant_id, status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_invitations_active_email
  ON public.staff_invitations(tenant_id, email)
  WHERE status = 'pending';

ALTER TABLE public.staff_invitations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'staff_invitations' AND policyname = 'staff_invitations_select'
  ) THEN
    CREATE POLICY staff_invitations_select
      ON public.staff_invitations
      FOR SELECT
      USING (tenant_id = public.user_tenant_id());
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'staff_invitations' AND policyname = 'staff_invitations_insert'
  ) THEN
    CREATE POLICY staff_invitations_insert
      ON public.staff_invitations
      FOR INSERT
      WITH CHECK (tenant_id = public.user_tenant_id());
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'staff_invitations' AND policyname = 'staff_invitations_update'
  ) THEN
    CREATE POLICY staff_invitations_update
      ON public.staff_invitations
      FOR UPDATE
      USING (tenant_id = public.user_tenant_id())
      WITH CHECK (tenant_id = public.user_tenant_id());
  END IF;
END
$$;
