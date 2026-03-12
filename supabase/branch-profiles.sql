-- Branch profile persistence for UI metadata
-- Run this in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS branch_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    code TEXT,
    city TEXT,
    manager TEXT,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Pending Setup', 'Paused')),
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    setup_progress INTEGER NOT NULL DEFAULT 100,
    gstin TEXT,
    filing_status TEXT NOT NULL DEFAULT 'Due Soon' CHECK (filing_status IN ('Filed', 'Due Soon', 'Overdue')),
    terminals INTEGER NOT NULL DEFAULT 1,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (branch_id)
);

ALTER TABLE branch_profiles
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_branch_profiles_tenant_id ON branch_profiles(tenant_id);
CREATE INDEX IF NOT EXISTS idx_branch_profiles_branch_id ON branch_profiles(branch_id);

ALTER TABLE branch_profiles ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'branch_profiles' AND policyname = 'branch_profiles_select'
    ) THEN
        CREATE POLICY "branch_profiles_select"
          ON branch_profiles FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'branch_profiles' AND policyname = 'branch_profiles_insert'
    ) THEN
        CREATE POLICY "branch_profiles_insert"
          ON branch_profiles FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'branch_profiles' AND policyname = 'branch_profiles_update'
    ) THEN
        CREATE POLICY "branch_profiles_update"
          ON branch_profiles FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'branch_profiles' AND policyname = 'branch_profiles_delete'
    ) THEN
        CREATE POLICY "branch_profiles_delete"
          ON branch_profiles FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;
END $$;
