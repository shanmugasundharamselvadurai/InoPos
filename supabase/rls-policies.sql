-- Enable RLS
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

-- Helper function
CREATE OR REPLACE FUNCTION public.user_tenant_id()
RETURNS UUID AS $$
  SELECT tenant_id FROM public.users WHERE id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER;

-- Branches
CREATE POLICY "branches_select" ON branches FOR SELECT USING (tenant_id = public.user_tenant_id());
CREATE POLICY "branches_insert" ON branches FOR INSERT WITH CHECK (tenant_id = public.user_tenant_id());
CREATE POLICY "branches_update" ON branches FOR UPDATE USING (tenant_id = public.user_tenant_id());
CREATE POLICY "branches_delete" ON branches FOR DELETE USING (tenant_id = public.user_tenant_id());

-- Products
CREATE POLICY "products_select" ON products FOR SELECT USING (tenant_id = public.user_tenant_id());
CREATE POLICY "products_insert" ON products FOR INSERT WITH CHECK (tenant_id = public.user_tenant_id());
CREATE POLICY "products_update" ON products FOR UPDATE USING (tenant_id = public.user_tenant_id());
CREATE POLICY "products_delete" ON products FOR DELETE USING (tenant_id = public.user_tenant_id());

-- Customers
CREATE POLICY "customers_select" ON customers FOR SELECT USING (tenant_id = public.user_tenant_id());
CREATE POLICY "customers_insert" ON customers FOR INSERT WITH CHECK (tenant_id = public.user_tenant_id());
CREATE POLICY "customers_update" ON customers FOR UPDATE USING (tenant_id = public.user_tenant_id());
CREATE POLICY "customers_delete" ON customers FOR DELETE USING (tenant_id = public.user_tenant_id());

-- Sales
CREATE POLICY "sales_select" ON sales FOR SELECT USING (tenant_id = public.user_tenant_id());
CREATE POLICY "sales_insert" ON sales FOR INSERT WITH CHECK (tenant_id = public.user_tenant_id());
CREATE POLICY "sales_update" ON sales FOR UPDATE USING (tenant_id = public.user_tenant_id());
CREATE POLICY "sales_delete" ON sales FOR DELETE USING (tenant_id = public.user_tenant_id());

-- Sale Items
CREATE POLICY "sale_items_select" ON sale_items FOR SELECT USING (EXISTS (SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = public.user_tenant_id()));
CREATE POLICY "sale_items_insert" ON sale_items FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = public.user_tenant_id()));
CREATE POLICY "sale_items_update" ON sale_items FOR UPDATE USING (EXISTS (SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = public.user_tenant_id()));
CREATE POLICY "sale_items_delete" ON sale_items FOR DELETE USING (EXISTS (SELECT 1 FROM sales WHERE sales.id = sale_items.sale_id AND sales.tenant_id = public.user_tenant_id()));

-- Shifts
CREATE POLICY "shifts_select" ON shifts FOR SELECT USING (tenant_id = public.user_tenant_id());
CREATE POLICY "shifts_insert" ON shifts FOR INSERT WITH CHECK (tenant_id = public.user_tenant_id());
CREATE POLICY "shifts_update" ON shifts FOR UPDATE USING (tenant_id = public.user_tenant_id());
CREATE POLICY "shifts_delete" ON shifts FOR DELETE USING (tenant_id = public.user_tenant_id());

-- Expenses
CREATE POLICY "expenses_select" ON expenses FOR SELECT USING (tenant_id = public.user_tenant_id());
CREATE POLICY "expenses_insert" ON expenses FOR INSERT WITH CHECK (tenant_id = public.user_tenant_id());
CREATE POLICY "expenses_update" ON expenses FOR UPDATE USING (tenant_id = public.user_tenant_id());
CREATE POLICY "expenses_delete" ON expenses FOR DELETE USING (tenant_id = public.user_tenant_id());

-- Subscriptions
CREATE POLICY "subscriptions_select" ON subscriptions FOR SELECT USING (tenant_id = public.user_tenant_id());
CREATE POLICY "subscriptions_insert" ON subscriptions FOR INSERT WITH CHECK (tenant_id = public.user_tenant_id());
CREATE POLICY "subscriptions_update" ON subscriptions FOR UPDATE USING (tenant_id = public.user_tenant_id());
CREATE POLICY "subscriptions_delete" ON subscriptions FOR DELETE USING (tenant_id = public.user_tenant_id());
