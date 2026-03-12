-- Customer loyalty event ledger
-- Run this in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS customer_loyalty_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_loyalty_events_tenant_id ON customer_loyalty_events(tenant_id);
CREATE INDEX IF NOT EXISTS idx_customer_loyalty_events_customer_id ON customer_loyalty_events(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_loyalty_events_created_at ON customer_loyalty_events(created_at);

ALTER TABLE customer_loyalty_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'customer_loyalty_events' AND policyname = 'customer_loyalty_events_select'
    ) THEN
        CREATE POLICY "customer_loyalty_events_select"
          ON customer_loyalty_events FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'customer_loyalty_events' AND policyname = 'customer_loyalty_events_insert'
    ) THEN
        CREATE POLICY "customer_loyalty_events_insert"
          ON customer_loyalty_events FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'customer_loyalty_events' AND policyname = 'customer_loyalty_events_update'
    ) THEN
        CREATE POLICY "customer_loyalty_events_update"
          ON customer_loyalty_events FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'customer_loyalty_events' AND policyname = 'customer_loyalty_events_delete'
    ) THEN
        CREATE POLICY "customer_loyalty_events_delete"
          ON customer_loyalty_events FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;
END $$;
