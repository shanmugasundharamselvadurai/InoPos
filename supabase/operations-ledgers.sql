-- POS reconciliation + Inventory movement ledgers
-- Run this in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS pos_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES branches(id),
    cashier_id UUID REFERENCES users(id),
    customer_id UUID REFERENCES customers(id),
    receipt_number TEXT NOT NULL,
    subtotal NUMERIC NOT NULL DEFAULT 0,
    tax NUMERIC NOT NULL DEFAULT 0,
    total NUMERIC NOT NULL DEFAULT 0,
    paid_total NUMERIC NOT NULL DEFAULT 0,
    variance NUMERIC NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'BALANCED' CHECK (status IN ('BALANCED', 'MISMATCH')),
    payment_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (tenant_id, sale_id),
    UNIQUE (tenant_id, receipt_number)
);

CREATE TABLE IF NOT EXISTS payment_reconciliation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    expected_total NUMERIC NOT NULL DEFAULT 0,
    paid_total NUMERIC NOT NULL DEFAULT 0,
    variance NUMERIC NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'BALANCED' CHECK (status IN ('BALANCED', 'MISMATCH')),
    payment_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('SALE', 'PURCHASE', 'ADJUSTMENT', 'DAMAGE', 'TRANSFER_OUT', 'TRANSFER_IN')),
    quantity NUMERIC NOT NULL,
    before_stock NUMERIC,
    after_stock NUMERIC,
    branch_id UUID REFERENCES branches(id),
    source_branch TEXT,
    destination_branch TEXT,
    reference_id TEXT,
    reason TEXT,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pos_receipts_tenant_id ON pos_receipts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_pos_receipts_created_at ON pos_receipts(created_at);
CREATE INDEX IF NOT EXISTS idx_recon_logs_tenant_id ON payment_reconciliation_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_recon_logs_created_at ON payment_reconciliation_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_tenant_id ON inventory_movements(tenant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_id ON inventory_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_created_at ON inventory_movements(created_at);

ALTER TABLE pos_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_reconciliation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'pos_receipts' AND policyname = 'pos_receipts_select'
    ) THEN
        CREATE POLICY "pos_receipts_select"
          ON pos_receipts FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'pos_receipts' AND policyname = 'pos_receipts_insert'
    ) THEN
        CREATE POLICY "pos_receipts_insert"
          ON pos_receipts FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'pos_receipts' AND policyname = 'pos_receipts_update'
    ) THEN
        CREATE POLICY "pos_receipts_update"
          ON pos_receipts FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'pos_receipts' AND policyname = 'pos_receipts_delete'
    ) THEN
        CREATE POLICY "pos_receipts_delete"
          ON pos_receipts FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'payment_reconciliation_logs' AND policyname = 'recon_logs_select'
    ) THEN
        CREATE POLICY "recon_logs_select"
          ON payment_reconciliation_logs FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'payment_reconciliation_logs' AND policyname = 'recon_logs_insert'
    ) THEN
        CREATE POLICY "recon_logs_insert"
          ON payment_reconciliation_logs FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'payment_reconciliation_logs' AND policyname = 'recon_logs_update'
    ) THEN
        CREATE POLICY "recon_logs_update"
          ON payment_reconciliation_logs FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'payment_reconciliation_logs' AND policyname = 'recon_logs_delete'
    ) THEN
        CREATE POLICY "recon_logs_delete"
          ON payment_reconciliation_logs FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'inventory_movements' AND policyname = 'inventory_movements_select'
    ) THEN
        CREATE POLICY "inventory_movements_select"
          ON inventory_movements FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'inventory_movements' AND policyname = 'inventory_movements_insert'
    ) THEN
        CREATE POLICY "inventory_movements_insert"
          ON inventory_movements FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'inventory_movements' AND policyname = 'inventory_movements_update'
    ) THEN
        CREATE POLICY "inventory_movements_update"
          ON inventory_movements FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'inventory_movements' AND policyname = 'inventory_movements_delete'
    ) THEN
        CREATE POLICY "inventory_movements_delete"
          ON inventory_movements FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;
END $$;
