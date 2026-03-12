-- Suppliers and Vendor Ledger module setup for INOTECH SmartPOS
-- Run this in Supabase SQL Editor once per environment.

CREATE TABLE IF NOT EXISTS suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    city TEXT,
    contact TEXT,
    outstanding_balance NUMERIC NOT NULL DEFAULT 0,
    due_days INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS supplier_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    invoice_code TEXT,
    invoice_date DATE,
    description TEXT,
    amount NUMERIC NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Paid', 'Pending', 'Overdue')),
    payment_mode TEXT NOT NULL DEFAULT 'Bank' CHECK (payment_mode IN ('Bank', 'UPI', 'Cash')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_tenant_id ON suppliers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_created_at ON suppliers(created_at);
CREATE INDEX IF NOT EXISTS idx_supplier_invoices_tenant_id ON supplier_invoices(tenant_id);
CREATE INDEX IF NOT EXISTS idx_supplier_invoices_supplier_id ON supplier_invoices(supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_invoices_created_at ON supplier_invoices(created_at);

ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_invoices ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'suppliers' AND policyname = 'suppliers_select'
    ) THEN
        CREATE POLICY "suppliers_select"
          ON suppliers FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'suppliers' AND policyname = 'suppliers_insert'
    ) THEN
        CREATE POLICY "suppliers_insert"
          ON suppliers FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'suppliers' AND policyname = 'suppliers_update'
    ) THEN
        CREATE POLICY "suppliers_update"
          ON suppliers FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'suppliers' AND policyname = 'suppliers_delete'
    ) THEN
        CREATE POLICY "suppliers_delete"
          ON suppliers FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'supplier_invoices' AND policyname = 'supplier_invoices_select'
    ) THEN
        CREATE POLICY "supplier_invoices_select"
          ON supplier_invoices FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'supplier_invoices' AND policyname = 'supplier_invoices_insert'
    ) THEN
        CREATE POLICY "supplier_invoices_insert"
          ON supplier_invoices FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'supplier_invoices' AND policyname = 'supplier_invoices_update'
    ) THEN
        CREATE POLICY "supplier_invoices_update"
          ON supplier_invoices FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'supplier_invoices' AND policyname = 'supplier_invoices_delete'
    ) THEN
        CREATE POLICY "supplier_invoices_delete"
          ON supplier_invoices FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;
END $$;
