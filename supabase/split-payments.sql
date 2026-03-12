-- Function to get tenant_id for current user (Dependency)
CREATE OR REPLACE FUNCTION public.get_my_tenant_id()
RETURNS UUID AS $$
  SELECT tenant_id FROM public.users WHERE id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- Split Payments Migration
-- 1. Create sale_payments table
CREATE TABLE IF NOT EXISTS sale_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    sale_id UUID REFERENCES sales(id) ON DELETE CASCADE,
    payment_mode TEXT NOT NULL,
    amount NUMERIC NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Add tenant_id to sale_items if missing
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'sale_items' AND column_name = 'tenant_id') THEN
        ALTER TABLE sale_items ADD COLUMN tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 3. Indexes
CREATE INDEX IF NOT EXISTS idx_sale_payments_tenant_id ON sale_payments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_sale_payments_sale_id ON sale_payments(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_tenant_id ON sale_items(tenant_id);

-- 4. RLS & Policies
ALTER TABLE sale_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    -- sale_payments policies
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view payments in their tenant') THEN
        CREATE POLICY "Users can view payments in their tenant"
          ON sale_payments FOR SELECT
          USING (tenant_id = public.get_my_tenant_id());
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can insert payments in their tenant') THEN
        CREATE POLICY "Users can insert payments in their tenant"
          ON sale_payments FOR INSERT
          WITH CHECK (tenant_id = public.get_my_tenant_id());
    END IF;

    -- sale_items policies
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view sale items in their tenant') THEN
        CREATE POLICY "Users can view sale items in their tenant"
          ON sale_items FOR SELECT
          USING (tenant_id = public.get_my_tenant_id());
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can insert sale items in their tenant') THEN
        CREATE POLICY "Users can insert sale items in their tenant"
          ON sale_items FOR INSERT
          WITH CHECK (tenant_id = public.get_my_tenant_id());
    END IF;
END $$;

-- 5. Update create_sale_transaction RPC
CREATE OR REPLACE FUNCTION create_sale_transaction(
  p_branch_id uuid,
  p_cashier_id uuid,
  p_customer_id uuid,
  p_payments jsonb, -- JSONB array of {mode: string, amount: number}
  p_open_shift_id uuid,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id uuid;
  v_sale_id uuid;
  v_item record;
  v_payment record;
  v_subtotal numeric := 0;
  v_tax_total numeric := 0;
  v_grand_total numeric := 0;
  v_payment_total numeric := 0;
  v_product_price numeric;
  v_product_tax_rate numeric;
  v_product_stock numeric;
  v_product_tenant_id uuid;
  v_points_earned integer;
BEGIN
  -- 0. Security Check
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Use the helper function for reliable tenant identification
  v_tenant_id := public.get_my_tenant_id();
  
  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Tenant not found for current user.';
  END IF;

  IF p_cashier_id != auth.uid() THEN
    RAISE EXCEPTION 'Unauthorized: Cashier ID mismatch';
  END IF;

  -- 1. Validate shift
  IF NOT EXISTS (
    SELECT 1 FROM shifts 
    WHERE id = p_open_shift_id 
    AND status = 'open' 
    AND tenant_id = v_tenant_id
    AND cashier_id = p_cashier_id
    AND branch_id = p_branch_id
  ) THEN
    RAISE EXCEPTION 'Shift is not open or invalid.';
  END IF;

  -- 2. Validate products and calculate totals
  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS x(product_id uuid, quantity numeric, price numeric)
  LOOP
    SELECT price, tax_rate, stock, tenant_id 
    INTO v_product_price, v_product_tax_rate, v_product_stock, v_product_tenant_id
    FROM products 
    WHERE id = v_item.product_id;

    IF v_product_tenant_id IS DISTINCT FROM v_tenant_id THEN
      RAISE EXCEPTION 'Product % does not belong to this tenant.', v_item.product_id;
    END IF;

    IF v_product_stock < v_item.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for product %.', v_item.product_id;
    END IF;

    v_subtotal := v_subtotal + (v_item.price * v_item.quantity);
    v_tax_total := v_tax_total + (v_item.price * v_item.quantity * (COALESCE(v_product_tax_rate, 0) / 100));
  END LOOP;

  -- Round grand total to avoid floating point mismatch with UI
  v_grand_total := ROUND(v_subtotal + v_tax_total, 2);

  -- 3. Validate Payments
  FOR v_payment IN SELECT * FROM jsonb_to_recordset(p_payments) AS x(mode text, amount numeric)
  LOOP
    v_payment_total := v_payment_total + v_payment.amount;
  END LOOP;

  v_payment_total := ROUND(v_payment_total, 2);

  IF v_payment_total < v_grand_total THEN
    RAISE EXCEPTION 'Insufficient payment. Total: %, Received: %', v_grand_total, v_payment_total;
  ELSIF v_payment_total > v_grand_total THEN
     RAISE EXCEPTION 'Payment exceeds total. Total: %, Received: %', v_grand_total, v_payment_total;
  END IF;

  -- 4. Insert Sale
  INSERT INTO sales (
    tenant_id, branch_id, cashier_id, customer_id, 
    subtotal, tax, total, payment_mode
  ) VALUES (
    v_tenant_id, p_branch_id, p_cashier_id, p_customer_id,
    v_subtotal, v_tax_total, v_grand_total, 'SPLIT'
  ) RETURNING id INTO v_sale_id;

  -- 5. Insert Sale Items and Deduct Stock
  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS x(product_id uuid, quantity numeric, price numeric)
  LOOP
    INSERT INTO sale_items (tenant_id, sale_id, product_id, quantity, price, total)
    VALUES (v_tenant_id, v_sale_id, v_item.product_id, v_item.quantity, v_item.price, (v_item.price * v_item.quantity));

    UPDATE products SET stock = stock - v_item.quantity WHERE id = v_item.product_id;
  END LOOP;

  -- 6. Insert Payments
  FOR v_payment IN SELECT * FROM jsonb_to_recordset(p_payments) AS x(mode text, amount numeric)
  LOOP
    INSERT INTO sale_payments (tenant_id, sale_id, payment_mode, amount)
    VALUES (v_tenant_id, v_sale_id, v_payment.mode, v_payment.amount);
  END LOOP;

  -- 7. Loyalty
  IF p_customer_id IS NOT NULL THEN
    v_points_earned := floor(v_grand_total / 100);
    UPDATE customers SET loyalty_points = loyalty_points + v_points_earned
    WHERE id = p_customer_id AND tenant_id = v_tenant_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'sale_id', v_sale_id,
    'total', v_grand_total
  );
END;
$$;

-- Force refresh
NOTIFY pgrst, 'reload schema';
