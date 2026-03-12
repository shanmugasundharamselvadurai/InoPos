-- POS Transaction Engine for atomic sales
-- Run this in Supabase SQL Editor

CREATE OR REPLACE FUNCTION create_sale_transaction(
  p_branch_id uuid,
  p_cashier_id uuid,
  p_customer_id uuid,
  p_payment_mode text,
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
  v_subtotal numeric := 0;
  v_tax_total numeric := 0;
  v_grand_total numeric := 0;
  v_product_price numeric;
  v_product_tax_rate numeric;
  v_product_stock numeric;
  v_product_tenant_id uuid;
  v_points_earned integer;
BEGIN
  -- 0. Security Check: Authenticated user only
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Get tenant_id from JWT metadata
  v_tenant_id := ((auth.jwt() -> 'user_metadata'::text) ->> 'tenant_id'::text)::uuid;
  
  -- Ensure cashier_id matches authenticated user
  IF p_cashier_id != auth.uid() THEN
    RAISE EXCEPTION 'Unauthorized: Cashier ID mismatch';
  END IF;

  -- 1. Validate shift is open and belongs to this cashier/tenant
  IF NOT EXISTS (
    SELECT 1 FROM shifts 
    WHERE id = p_open_shift_id 
    AND status = 'open' 
    AND tenant_id = v_tenant_id
    AND cashier_id = p_cashier_id
    AND branch_id = p_branch_id
  ) THEN
    RAISE EXCEPTION 'Shift is not open or invalid for this branch/cashier.';
  END IF;

  -- 2. First pass: Calculate totals and validate products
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
      RAISE EXCEPTION 'Insufficient stock for product %. Available: %, Requested: %', v_item.product_id, v_product_stock, v_item.quantity;
    END IF;

    -- Update running totals
    v_subtotal := v_subtotal + (v_item.price * v_item.quantity);
    v_tax_total := v_tax_total + (v_item.price * v_item.quantity * (COALESCE(v_product_tax_rate, 0) / 100));
  END LOOP;

  v_grand_total := v_subtotal + v_tax_total;

  -- 3. Insert into sales table
  INSERT INTO sales (
    tenant_id, branch_id, cashier_id, customer_id, 
    subtotal, tax, total, payment_mode
  ) VALUES (
    v_tenant_id, p_branch_id, p_cashier_id, p_customer_id,
    v_subtotal, v_tax_total, v_grand_total, p_payment_mode
  ) RETURNING id INTO v_sale_id;

  -- 4. Second pass: Sale items and Stock deduction
  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS x(product_id uuid, quantity numeric, price numeric)
  LOOP
    INSERT INTO sale_items (
      sale_id, product_id, quantity, price, total
    ) VALUES (
      v_sale_id, v_item.product_id, v_item.quantity, v_item.price, (v_item.price * v_item.quantity)
    );

    UPDATE products 
    SET stock = stock - v_item.quantity
    WHERE id = v_item.product_id;
  END LOOP;

  -- 5. Update loyalty points (1 point per 100)
  IF p_customer_id IS NOT NULL THEN
    v_points_earned := floor(v_grand_total / 100);
    UPDATE customers 
    SET loyalty_points = loyalty_points + v_points_earned
    WHERE id = p_customer_id AND tenant_id = v_tenant_id;
  END IF;

  RETURN jsonb_build_object(
    'sale_id', v_sale_id,
    'subtotal', v_subtotal,
    'tax', v_tax_total,
    'total', v_grand_total
  );
END;
$$;

-- Force PostgREST to reload schema
NOTIFY pgrst, 'reload schema';
