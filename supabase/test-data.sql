-- SQL to create test data for tenant isolation testing
-- Execute this in Supabase SQL Editor

-- This script creates 2 test tenants with sample data
-- You can then create auth users and link them to these tenants

-- Tenant 1: "Test Store A"
INSERT INTO tenants (id, name, plan) VALUES 
('11111111-1111-1111-1111-111111111111', 'Test Store A', 'starter');

-- Tenant 2: "Test Store B"
INSERT INTO tenants (id, name, plan) VALUES 
('22222222-2222-2222-2222-222222222222', 'Test Store B', 'starter');

-- Sample products for Tenant 1
INSERT INTO products (tenant_id, name, sku, price, cost_price, stock, tax_rate) VALUES
('11111111-1111-1111-1111-111111111111', 'Product A1', 'SKU-A1', 100.00, 80.00, 50, 18.00),
('11111111-1111-1111-1111-111111111111', 'Product A2', 'SKU-A2', 200.00, 150.00, 30, 18.00),
('11111111-1111-1111-1111-111111111111', 'Product A3', 'SKU-A3', 150.00, 120.00, 40, 18.00);

-- Sample products for Tenant 2
INSERT INTO products (tenant_id, name, sku, price, cost_price, stock, tax_rate) VALUES
('22222222-2222-2222-2222-222222222222', 'Product B1', 'SKU-B1', 300.00, 250.00, 20, 18.00),
('22222222-2222-2222-2222-222222222222', 'Product B2', 'SKU-B2', 400.00, 350.00, 15, 18.00),
('22222222-2222-2222-2222-222222222222', 'Product B3', 'SKU-B3', 250.00, 200.00, 25, 18.00);

-- Sample customers for Tenant 1
INSERT INTO customers (tenant_id, name, phone, loyalty_points, credit_balance) VALUES
('11111111-1111-1111-1111-111111111111', 'Customer A1', '9876543210', 100, 0),
('11111111-1111-1111-1111-111111111111', 'Customer A2', '9876543211', 50, 0);

-- Sample customers for Tenant 2
INSERT INTO customers (tenant_id, name, phone, loyalty_points, credit_balance) VALUES
('22222222-2222-2222-2222-222222222222', 'Customer B1', '9876543220', 200, 0),
('22222222-2222-2222-2222-222222222222', 'Customer B2', '9876543221', 75, 0);

-- Sample branches for Tenant 1
INSERT INTO branches (tenant_id, name, address) VALUES
('11111111-1111-1111-1111-111111111111', 'Store A - Main Branch', '123 Main St, City A');

-- Sample branches for Tenant 2
INSERT INTO branches (tenant_id, name, address) VALUES
('22222222-2222-2222-2222-222222222222', 'Store B - Main Branch', '456 Market St, City B');

-- Instructions:
-- 1. Run this SQL to create test data
-- 2. Create 2 auth users via signup (this will create new tenants)
-- 3. OR manually link auth users to these test tenants by inserting into users table:
--    INSERT INTO users (id, tenant_id, role) VALUES ('auth-user-id-here', 'tenant-id-here', 'owner');
-- 4. Visit /test-isolation to verify tenant isolation
