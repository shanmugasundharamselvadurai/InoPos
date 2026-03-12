-- Link existing auth users to test tenants
-- User IDs from Supabase Authentication

-- User 1: Link to Tenant A (Test Store A)
INSERT INTO users (id, tenant_id, role, branch_id) VALUES 
('091070e8-b331-4113-950a-cd9e7a609493', '11111111-1111-1111-1111-111111111111', 'owner', NULL);

-- User 2: Link to Tenant B (Test Store B)
INSERT INTO users (id, tenant_id, role, branch_id) VALUES 
('95108201-8328-4749-9030-0c28f817f645', '22222222-2222-2222-2222-222222222222', 'owner', NULL);

-- Verify the setup
SELECT 
  u.id as user_id,
  u.tenant_id,
  u.role,
  t.name as tenant_name
FROM users u
JOIN tenants t ON t.id = u.tenant_id;
