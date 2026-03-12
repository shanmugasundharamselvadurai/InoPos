-- INOTECH SmartPOS - Clean Database Setup
-- This will DROP existing tables and recreate everything fresh
-- WARNING: This will delete all existing data!

-- ============================================
-- STEP 1: DROP EXISTING TABLES (if any)
-- ============================================

DROP TABLE IF EXISTS sale_items CASCADE;
DROP TABLE IF EXISTS sales CASCADE;
DROP TABLE IF EXISTS expenses CASCADE;
DROP TABLE IF EXISTS shifts CASCADE;
DROP TABLE IF EXISTS subscriptions CASCADE;
DROP TABLE IF EXISTS customers CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS branches CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS tenants CASCADE;

-- Drop the helper function if it exists
DROP FUNCTION IF EXISTS public.user_tenant_id();

-- ============================================
-- STEP 2: CREATE SCHEMA
-- ============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Tenants Table
CREATE TABLE tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'starter',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Users Table
CREATE TABLE users (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'cashier', 'inventory')),
    branch_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Branches Table
CREATE TABLE branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    address TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Products Table
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES branches(id),
    name TEXT NOT NULL,
    sku TEXT,
    price NUMERIC NOT NULL,
    cost_price NUMERIC,
    stock NUMERIC DEFAULT 0,
    tax_rate NUMERIC DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Customers Table
CREATE TABLE customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name TEXT,
    phone TEXT,
    email TEXT,
    city TEXT,
    loyalty_points NUMERIC DEFAULT 0,
    credit_balance NUMERIC DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. Sales Table
CREATE TABLE sales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES branches(id),
    cashier_id UUID REFERENCES users(id),
    customer_id UUID REFERENCES customers(id),
    subtotal NUMERIC NOT NULL,
    tax NUMERIC NOT NULL,
    total NUMERIC NOT NULL,
    payment_mode TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. Sale Items Table
CREATE TABLE sale_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id),
    quantity NUMERIC NOT NULL,
    price NUMERIC NOT NULL,
    total NUMERIC NOT NULL
);

-- 8. Shifts Table
CREATE TABLE shifts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES branches(id),
    cashier_id UUID REFERENCES users(id),
    opening_cash NUMERIC NOT NULL,
    closing_cash NUMERIC,
    status TEXT NOT NULL CHECK (status IN ('open', 'closed')),
    opened_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    closed_at TIMESTAMP WITH TIME ZONE
);

-- 9. Expenses Table
CREATE TABLE expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES branches(id),
    title TEXT NOT NULL,
    amount NUMERIC NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 10. Subscriptions Table
CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    plan TEXT,
    status TEXT,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add foreign key constraint for users.branch_id
ALTER TABLE users ADD CONSTRAINT users_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES branches(id);

-- ============================================
-- STEP 3: CREATE INDEXES
-- ============================================

-- Indexes for tenant_id
CREATE INDEX idx_users_tenant_id ON users(tenant_id);
CREATE INDEX idx_branches_tenant_id ON branches(tenant_id);
CREATE INDEX idx_products_tenant_id ON products(tenant_id);
CREATE INDEX idx_customers_tenant_id ON customers(tenant_id);
CREATE INDEX idx_sales_tenant_id ON sales(tenant_id);
CREATE INDEX idx_shifts_tenant_id ON shifts(tenant_id);
CREATE INDEX idx_expenses_tenant_id ON expenses(tenant_id);
CREATE INDEX idx_subscriptions_tenant_id ON subscriptions(tenant_id);

-- Indexes for branch_id
CREATE INDEX idx_users_branch_id ON users(branch_id);
CREATE INDEX idx_products_branch_id ON products(branch_id);
CREATE INDEX idx_sales_branch_id ON sales(branch_id);
CREATE INDEX idx_shifts_branch_id ON shifts(branch_id);
CREATE INDEX idx_expenses_branch_id ON expenses(branch_id);

-- Indexes for created_at
CREATE INDEX idx_tenants_created_at ON tenants(created_at);
CREATE INDEX idx_users_created_at ON users(created_at);
CREATE INDEX idx_branches_created_at ON branches(created_at);
CREATE INDEX idx_products_created_at ON products(created_at);
CREATE INDEX idx_customers_created_at ON customers(created_at);
CREATE INDEX idx_sales_created_at ON sales(created_at);
CREATE INDEX idx_shifts_opened_at ON shifts(opened_at);
CREATE INDEX idx_expenses_created_at ON expenses(created_at);
CREATE INDEX idx_subscriptions_created_at ON subscriptions(created_at);

-- Additional useful indexes
CREATE INDEX idx_sales_sale_id ON sale_items(sale_id);
CREATE INDEX idx_products_sku ON products(sku);
CREATE INDEX idx_customers_phone ON customers(phone);
CREATE INDEX idx_shifts_status ON shifts(status);

-- ============================================
-- STEP 4: ENABLE ROW LEVEL SECURITY
-- ============================================

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

-- ============================================
-- STEP 5: CREATE HELPER FUNCTION
-- ============================================

CREATE OR REPLACE FUNCTION public.user_tenant_id()
RETURNS UUID AS $$
  SELECT tenant_id FROM public.users WHERE id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER;

-- ============================================
-- STEP 6: CREATE RLS POLICIES
-- ============================================

-- Tenants Policies
CREATE POLICY "Users can view their own tenant"
  ON tenants FOR SELECT
  USING (id = public.user_tenant_id());

CREATE POLICY "Users can update their own tenant"
  ON tenants FOR UPDATE
  USING (id = public.user_tenant_id());

-- Users Policies
CREATE POLICY "Users can view users in their tenant"
  ON users FOR SELECT
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can insert users in their tenant"
  ON users FOR INSERT
  WITH CHECK (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can update users in their tenant"
  ON users FOR UPDATE
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can delete users in their tenant"
  ON users FOR DELETE
  USING (tenant_id = public.user_tenant_id());

-- Branches Policies
CREATE POLICY "Users can view branches in their tenant"
  ON branches FOR SELECT
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can insert branches in their tenant"
  ON branches FOR INSERT
  WITH CHECK (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can update branches in their tenant"
  ON branches FOR UPDATE
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can delete branches in their tenant"
  ON branches FOR DELETE
  USING (tenant_id = public.user_tenant_id());

-- Products Policies
CREATE POLICY "Users can view products in their tenant"
  ON products FOR SELECT
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can insert products in their tenant"
  ON products FOR INSERT
  WITH CHECK (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can update products in their tenant"
  ON products FOR UPDATE
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can delete products in their tenant"
  ON products FOR DELETE
  USING (tenant_id = public.user_tenant_id());

-- Customers Policies
CREATE POLICY "Users can view customers in their tenant"
  ON customers FOR SELECT
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can insert customers in their tenant"
  ON customers FOR INSERT
  WITH CHECK (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can update customers in their tenant"
  ON customers FOR UPDATE
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can delete customers in their tenant"
  ON customers FOR DELETE
  USING (tenant_id = public.user_tenant_id());

-- Sales Policies
CREATE POLICY "Users can view sales in their tenant"
  ON sales FOR SELECT
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can insert sales in their tenant"
  ON sales FOR INSERT
  WITH CHECK (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can update sales in their tenant"
  ON sales FOR UPDATE
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can delete sales in their tenant"
  ON sales FOR DELETE
  USING (tenant_id = public.user_tenant_id());

-- Sale Items Policies
CREATE POLICY "Users can view sale items for their tenant sales"
  ON sale_items FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = public.user_tenant_id()
  ));

CREATE POLICY "Users can insert sale items for their tenant sales"
  ON sale_items FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = public.user_tenant_id()
  ));

CREATE POLICY "Users can update sale items for their tenant sales"
  ON sale_items FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = public.user_tenant_id()
  ));

CREATE POLICY "Users can delete sale items for their tenant sales"
  ON sale_items FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = public.user_tenant_id()
  ));

-- Shifts Policies
CREATE POLICY "Users can view shifts in their tenant"
  ON shifts FOR SELECT
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can insert shifts in their tenant"
  ON shifts FOR INSERT
  WITH CHECK (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can update shifts in their tenant"
  ON shifts FOR UPDATE
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can delete shifts in their tenant"
  ON shifts FOR DELETE
  USING (tenant_id = public.user_tenant_id());

-- Expenses Policies
CREATE POLICY "Users can view expenses in their tenant"
  ON expenses FOR SELECT
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can insert expenses in their tenant"
  ON expenses FOR INSERT
  WITH CHECK (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can update expenses in their tenant"
  ON expenses FOR UPDATE
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can delete expenses in their tenant"
  ON expenses FOR DELETE
  USING (tenant_id = public.user_tenant_id());

-- Subscriptions Policies
CREATE POLICY "Users can view subscriptions in their tenant"
  ON subscriptions FOR SELECT
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can insert subscriptions in their tenant"
  ON subscriptions FOR INSERT
  WITH CHECK (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can update subscriptions in their tenant"
  ON subscriptions FOR UPDATE
  USING (tenant_id = public.user_tenant_id());

CREATE POLICY "Users can delete subscriptions in their tenant"
  ON subscriptions FOR DELETE
  USING (tenant_id = public.user_tenant_id());
