-- Tenant scoped settings for Settings/Admin module persistence

CREATE TABLE IF NOT EXISTS public.tenant_settings (
  tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  business_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  branch_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  rbac_defaults JSONB NOT NULL DEFAULT '{}'::jsonb,
  audit_prefs JSONB NOT NULL DEFAULT '{}'::jsonb,
  subscription_prefs JSONB NOT NULL DEFAULT '{}'::jsonb,
  devices JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.tenant_settings
  ADD COLUMN IF NOT EXISTS business_profile JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.tenant_settings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'tenant_settings' AND policyname = 'tenant_settings_select'
  ) THEN
    CREATE POLICY tenant_settings_select
      ON public.tenant_settings
      FOR SELECT
      USING (tenant_id = (SELECT tenant_id FROM public.users WHERE id = auth.uid()));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'tenant_settings' AND policyname = 'tenant_settings_insert'
  ) THEN
    CREATE POLICY tenant_settings_insert
      ON public.tenant_settings
      FOR INSERT
      WITH CHECK (tenant_id = (SELECT tenant_id FROM public.users WHERE id = auth.uid()));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'tenant_settings' AND policyname = 'tenant_settings_update'
  ) THEN
    CREATE POLICY tenant_settings_update
      ON public.tenant_settings
      FOR UPDATE
      USING (tenant_id = (SELECT tenant_id FROM public.users WHERE id = auth.uid()))
      WITH CHECK (tenant_id = (SELECT tenant_id FROM public.users WHERE id = auth.uid()));
  END IF;
END
$$;
