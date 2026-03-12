-- INOTECH SmartPOS Row Level Security Policies
-- Execute this AFTER running schema.sql

-- Enable Row Level Security on all tenant tables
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

-- Helper function to get current user's tenant_id
CREATE OR REPLACE FUNCTION auth.user_tenant_id()
RETURNS UUID AS $$
  SELECT tenant_id FROM users WHERE id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER;

-- Tenants Policies
CREATE POLICY "Users can view their own tenant"
  ON tenants FOR SELECT
  USING (id = auth.user_tenant_id());

CREATE POLICY "Users can update their own tenant"
  ON tenants FOR UPDATE
  USING (id = auth.user_tenant_id());

-- Users Policies
CREATE POLICY "Users can view users in their tenant"
  ON users FOR SELECT
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can insert users in their tenant"
  ON users FOR INSERT
  WITH CHECK (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can update users in their tenant"
  ON users FOR UPDATE
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can delete users in their tenant"
  ON users FOR DELETE
  USING (tenant_id = auth.user_tenant_id());

-- Branches Policies
CREATE POLICY "Users can view branches in their tenant"
  ON branches FOR SELECT
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can insert branches in their tenant"
  ON branches FOR INSERT
  WITH CHECK (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can update branches in their tenant"
  ON branches FOR UPDATE
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can delete branches in their tenant"
  ON branches FOR DELETE
  USING (tenant_id = auth.user_tenant_id());

-- Products Policies
CREATE POLICY "Users can view products in their tenant"
  ON products FOR SELECT
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can insert products in their tenant"
  ON products FOR INSERT
  WITH CHECK (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can update products in their tenant"
  ON products FOR UPDATE
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can delete products in their tenant"
  ON products FOR DELETE
  USING (tenant_id = auth.user_tenant_id());

-- Customers Policies
CREATE POLICY "Users can view customers in their tenant"
  ON customers FOR SELECT
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can insert customers in their tenant"
  ON customers FOR INSERT
  WITH CHECK (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can update customers in their tenant"
  ON customers FOR UPDATE
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can delete customers in their tenant"
  ON customers FOR DELETE
  USING (tenant_id = auth.user_tenant_id());

-- Sales Policies
CREATE POLICY "Users can view sales in their tenant"
  ON sales FOR SELECT
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can insert sales in their tenant"
  ON sales FOR INSERT
  WITH CHECK (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can update sales in their tenant"
  ON sales FOR UPDATE
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can delete sales in their tenant"
  ON sales FOR DELETE
  USING (tenant_id = auth.user_tenant_id());

-- Sale Items Policies
CREATE POLICY "Users can view sale items for their tenant sales"
  ON sale_items FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = auth.user_tenant_id()
  ));

CREATE POLICY "Users can insert sale items for their tenant sales"
  ON sale_items FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = auth.user_tenant_id()
  ));

CREATE POLICY "Users can update sale items for their tenant sales"
  ON sale_items FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = auth.user_tenant_id()
  ));

CREATE POLICY "Users can delete sale items for their tenant sales"
  ON sale_items FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = auth.user_tenant_id()
  ));

-- Shifts Policies
CREATE POLICY "Users can view shifts in their tenant"
  ON shifts FOR SELECT
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can insert shifts in their tenant"
  ON shifts FOR INSERT
  WITH CHECK (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can update shifts in their tenant"
  ON shifts FOR UPDATE
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can delete shifts in their tenant"
  ON shifts FOR DELETE
  USING (tenant_id = auth.user_tenant_id());

-- Expenses Policies
CREATE POLICY "Users can view expenses in their tenant"
  ON expenses FOR SELECT
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can insert expenses in their tenant"
  ON expenses FOR INSERT
  WITH CHECK (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can update expenses in their tenant"
  ON expenses FOR UPDATE
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can delete expenses in their tenant"
  ON expenses FOR DELETE
  USING (tenant_id = auth.user_tenant_id());

-- Subscriptions Policies
CREATE POLICY "Users can view subscriptions in their tenant"
  ON subscriptions FOR SELECT
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can insert subscriptions in their tenant"
  ON subscriptions FOR INSERT
  WITH CHECK (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can update subscriptions in their tenant"
  ON subscriptions FOR UPDATE
  USING (tenant_id = auth.user_tenant_id());

CREATE POLICY "Users can delete subscriptions in their tenant"
  ON subscriptions FOR DELETE
  USING (tenant_id = auth.user_tenant_id());
