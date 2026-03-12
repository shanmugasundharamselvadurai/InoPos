-- Credit Accounting Engine Migration

-- 1. Create credit_settlements table
CREATE TABLE IF NOT EXISTS credit_settlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    payment_mode TEXT NOT NULL,
    amount NUMERIC NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Indexes
CREATE INDEX IF NOT EXISTS idx_credit_settlements_tenant_id ON credit_settlements(tenant_id);
CREATE INDEX IF NOT EXISTS idx_credit_settlements_customer_id ON credit_settlements(customer_id);

-- 3. RLS
ALTER TABLE credit_settlements ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view settlements in their tenant') THEN
        CREATE POLICY "Users can view settlements in their tenant"
          ON credit_settlements FOR SELECT
          USING (tenant_id = public.get_my_tenant_id());
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can insert settlements in their tenant') THEN
        CREATE POLICY "Users can insert settlements in their tenant"
          ON credit_settlements FOR INSERT
          WITH CHECK (tenant_id = public.get_my_tenant_id());
    END IF;
END $$;

-- 4. Update create_sale_transaction RPC for Credit Support
CREATE OR REPLACE FUNCTION create_sale_transaction(
  p_branch_id uuid,
  p_cashier_id uuid,
  p_customer_id uuid,
  p_payments jsonb,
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
  v_credit_amount numeric := 0;
  v_payment_count integer := 0;
  v_has_credit boolean := false;
BEGIN
  -- 0. Security Check
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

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

  v_grand_total := ROUND(v_subtotal + v_tax_total, 2);

  -- 3. Validate Payments and handle Credit
  FOR v_payment IN SELECT * FROM jsonb_to_recordset(p_payments) AS x(mode text, amount numeric)
  LOOP
    v_payment_total := v_payment_total + v_payment.amount;
    v_payment_count := v_payment_count + 1;
    
    IF v_payment.mode = 'CREDIT' THEN
      IF p_customer_id IS NULL THEN
        RAISE EXCEPTION 'Customer ID is required for Credit payments.';
      END IF;
      v_credit_amount := v_credit_amount + v_payment.amount;
      v_has_credit := true;
    END IF;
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
    v_subtotal, v_tax_total, v_grand_total, 
    CASE WHEN v_payment_count = 1 AND v_has_credit THEN 'CREDIT' ELSE 'SPLIT' END
  ) RETURNING id INTO v_sale_id;

  -- 5. Insert Sale Items and Deduct Stock
  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS x(product_id uuid, quantity numeric, price numeric)
  LOOP
    INSERT INTO sale_items (tenant_id, sale_id, product_id, quantity, price, total)
    VALUES (v_tenant_id, v_sale_id, v_item.product_id, v_item.quantity, v_item.price, (v_item.price * v_item.quantity));

    UPDATE products SET stock = stock - v_item.quantity WHERE id = v_item.product_id;
  END LOOP;

  -- 6. Insert Payments and update Customer Credit
  FOR v_payment IN SELECT * FROM jsonb_to_recordset(p_payments) AS x(mode text, amount numeric)
  LOOP
    INSERT INTO sale_payments (tenant_id, sale_id, payment_mode, amount)
    VALUES (v_tenant_id, v_sale_id, v_payment.mode, v_payment.amount);
    
    IF v_payment.mode = 'CREDIT' THEN
      UPDATE customers 
      SET credit_balance = credit_balance + v_payment.amount
      WHERE id = p_customer_id AND tenant_id = v_tenant_id;
    END IF;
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

-- 5. Credit Settlement RPC
CREATE OR REPLACE FUNCTION settle_customer_credit(
  p_customer_id uuid,
  p_payments jsonb -- Array of {mode: string, amount: number}
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id uuid;
  v_payment_total numeric := 0;
  v_payment record;
  v_current_balance numeric;
BEGIN
  -- 0. Security Check
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_tenant_id := public.get_my_tenant_id();
  
  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Tenant not found for current user.';
  END IF;

  -- 1. Validate customer belongs to tenant and get current balance
  SELECT credit_balance INTO v_current_balance
  FROM customers 
  WHERE id = p_customer_id AND tenant_id = v_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found or access denied.';
  END IF;

  -- 2. Calculate total payment
  FOR v_payment IN SELECT * FROM jsonb_to_recordset(p_payments) AS x(mode text, amount numeric)
  LOOP
    v_payment_total := v_payment_total + v_payment.amount;
  END LOOP;

  v_payment_total := ROUND(v_payment_total, 2);

  -- 3. Prevent over-settlement
  IF v_payment_total > v_current_balance THEN
    RAISE EXCEPTION 'Settlement amount (%) exceeds outstanding credit balance (%).', v_payment_total, v_current_balance;
  END IF;

  -- 4. Process settlements
  FOR v_payment IN SELECT * FROM jsonb_to_recordset(p_payments) AS x(mode text, amount numeric)
  LOOP
    INSERT INTO credit_settlements (tenant_id, customer_id, payment_mode, amount)
    VALUES (v_tenant_id, p_customer_id, v_payment.mode, v_payment.amount);
  END LOOP;

  -- 5. Update customer balance
  UPDATE customers 
  SET credit_balance = credit_balance - v_payment_total
  WHERE id = p_customer_id AND tenant_id = v_tenant_id;

  RETURN jsonb_build_object(
    'success', true,
    'customer_id', p_customer_id,
    'total_settled', v_payment_total,
    'new_balance', v_current_balance - v_payment_total
  );
END;
$$;

-- Force refresh
NOTIFY pgrst, 'reload schema';
