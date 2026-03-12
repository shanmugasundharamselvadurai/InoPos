-- Auth bootstrap helper for tenant + owner provisioning
-- Run this in Supabase SQL Editor.

CREATE OR REPLACE FUNCTION public.bootstrap_tenant_owner(p_tenant_name TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_tenant_id UUID;
    v_name TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    SELECT tenant_id INTO v_tenant_id
    FROM public.users
    WHERE id = v_user_id
    LIMIT 1;

    IF v_tenant_id IS NOT NULL THEN
        RETURN jsonb_build_object('tenant_id', v_tenant_id, 'created', false);
    END IF;

    v_name := COALESCE(NULLIF(BTRIM(p_tenant_name), ''), 'My Store');

    INSERT INTO public.tenants(name, plan)
    VALUES (v_name, 'starter')
    RETURNING id INTO v_tenant_id;

    INSERT INTO public.users(id, tenant_id, role, branch_id)
    VALUES (v_user_id, v_tenant_id, 'owner', NULL)
    ON CONFLICT (id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id;

    RETURN jsonb_build_object('tenant_id', v_tenant_id, 'created', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.bootstrap_tenant_owner(TEXT) TO authenticated;
