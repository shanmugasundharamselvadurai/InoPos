-- Purchase Drafts + GST profile columns setup
-- Run once in Supabase SQL Editor

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS gstin TEXT;

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS hsn_code TEXT;

CREATE INDEX IF NOT EXISTS idx_customers_gstin ON customers(gstin);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_hsn_code ON products(hsn_code);

CREATE TABLE IF NOT EXISTS purchase_drafts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
    supplier_name TEXT,
    bill_no TEXT,
    purchase_date TIMESTAMP WITH TIME ZONE,
    payment_mode TEXT NOT NULL DEFAULT 'Credit' CHECK (payment_mode IN ('Credit', 'Cash', 'Partial')),
    remarks TEXT,
    lines_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    line_count INTEGER NOT NULL DEFAULT 0,
    subtotal NUMERIC NOT NULL DEFAULT 0,
    tax_total NUMERIC NOT NULL DEFAULT 0,
    grand_total NUMERIC NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'POSTED')),
    saved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchase_drafts_tenant_id ON purchase_drafts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_purchase_drafts_branch_id ON purchase_drafts(branch_id);
CREATE INDEX IF NOT EXISTS idx_purchase_drafts_status ON purchase_drafts(status);
CREATE INDEX IF NOT EXISTS idx_purchase_drafts_created_at ON purchase_drafts(created_at DESC);

ALTER TABLE purchase_drafts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'purchase_drafts' AND policyname = 'purchase_drafts_select'
    ) THEN
        CREATE POLICY "purchase_drafts_select"
          ON purchase_drafts FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'purchase_drafts' AND policyname = 'purchase_drafts_insert'
    ) THEN
        CREATE POLICY "purchase_drafts_insert"
          ON purchase_drafts FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'purchase_drafts' AND policyname = 'purchase_drafts_update'
    ) THEN
        CREATE POLICY "purchase_drafts_update"
          ON purchase_drafts FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'purchase_drafts' AND policyname = 'purchase_drafts_delete'
    ) THEN
        CREATE POLICY "purchase_drafts_delete"
          ON purchase_drafts FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;
END $$;
