-- CRM campaigns + Referrals + Integrations persistence
-- Run this in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS crm_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    created_by UUID REFERENCES users(id),
    title TEXT NOT NULL,
    channel TEXT NOT NULL CHECK (channel IN ('WhatsApp', 'SMS', 'Email')),
    audience_label TEXT,
    status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Scheduled', 'Active')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS referral_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    created_by UUID REFERENCES users(id),
    name TEXT NOT NULL,
    channel TEXT NOT NULL CHECK (channel IN ('WhatsApp', 'SMS', 'In-App')),
    reward_type TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    sent_count INTEGER NOT NULL DEFAULT 0,
    conversion_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS referrals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    campaign_id UUID REFERENCES referral_campaigns(id) ON DELETE SET NULL,
    referrer_customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    referrer_name TEXT,
    referred_name TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'Direct Link' CHECK (source IN ('WhatsApp', 'SMS', 'Direct Link')),
    purchase_value NUMERIC NOT NULL DEFAULT 0,
    reward_amount NUMERIC NOT NULL DEFAULT 0,
    reward_points INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Joined', 'Rewarded')),
    rewarded_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS referral_reward_settlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    referral_id UUID NOT NULL REFERENCES referrals(id) ON DELETE CASCADE,
    settled_by UUID REFERENCES users(id),
    reward_amount NUMERIC NOT NULL DEFAULT 0,
    reward_points INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS integration_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    api_key TEXT,
    webhook_secret TEXT,
    endpoint_url TEXT,
    auto_retry BOOLEAN NOT NULL DEFAULT TRUE,
    last_synced_at TIMESTAMP WITH TIME ZONE,
    updated_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (tenant_id, provider)
);

CREATE TABLE IF NOT EXISTS integration_webhook_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    event_type TEXT NOT NULL,
    status_code INTEGER NOT NULL DEFAULT 200,
    response_ms INTEGER NOT NULL DEFAULT 0,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_campaigns_tenant_id ON crm_campaigns(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_campaigns_created_at ON crm_campaigns(created_at);

CREATE INDEX IF NOT EXISTS idx_referral_campaigns_tenant_id ON referral_campaigns(tenant_id);
CREATE INDEX IF NOT EXISTS idx_referrals_tenant_id ON referrals(tenant_id);
CREATE INDEX IF NOT EXISTS idx_referrals_campaign_id ON referrals(campaign_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer_customer_id ON referrals(referrer_customer_id);
CREATE INDEX IF NOT EXISTS idx_referral_settlements_tenant_id ON referral_reward_settlements(tenant_id);
CREATE INDEX IF NOT EXISTS idx_referral_settlements_referral_id ON referral_reward_settlements(referral_id);

CREATE INDEX IF NOT EXISTS idx_integration_configs_tenant_id ON integration_configs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_integration_webhook_logs_tenant_id ON integration_webhook_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_integration_webhook_logs_provider ON integration_webhook_logs(provider);
CREATE INDEX IF NOT EXISTS idx_integration_webhook_logs_created_at ON integration_webhook_logs(created_at);

ALTER TABLE crm_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_reward_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_webhook_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'crm_campaigns' AND policyname = 'crm_campaigns_select'
    ) THEN
        CREATE POLICY "crm_campaigns_select"
          ON crm_campaigns FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'crm_campaigns' AND policyname = 'crm_campaigns_insert'
    ) THEN
        CREATE POLICY "crm_campaigns_insert"
          ON crm_campaigns FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'crm_campaigns' AND policyname = 'crm_campaigns_update'
    ) THEN
        CREATE POLICY "crm_campaigns_update"
          ON crm_campaigns FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'crm_campaigns' AND policyname = 'crm_campaigns_delete'
    ) THEN
        CREATE POLICY "crm_campaigns_delete"
          ON crm_campaigns FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referral_campaigns' AND policyname = 'referral_campaigns_select'
    ) THEN
        CREATE POLICY "referral_campaigns_select"
          ON referral_campaigns FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referral_campaigns' AND policyname = 'referral_campaigns_insert'
    ) THEN
        CREATE POLICY "referral_campaigns_insert"
          ON referral_campaigns FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referral_campaigns' AND policyname = 'referral_campaigns_update'
    ) THEN
        CREATE POLICY "referral_campaigns_update"
          ON referral_campaigns FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referral_campaigns' AND policyname = 'referral_campaigns_delete'
    ) THEN
        CREATE POLICY "referral_campaigns_delete"
          ON referral_campaigns FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referrals' AND policyname = 'referrals_select'
    ) THEN
        CREATE POLICY "referrals_select"
          ON referrals FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referrals' AND policyname = 'referrals_insert'
    ) THEN
        CREATE POLICY "referrals_insert"
          ON referrals FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referrals' AND policyname = 'referrals_update'
    ) THEN
        CREATE POLICY "referrals_update"
          ON referrals FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referrals' AND policyname = 'referrals_delete'
    ) THEN
        CREATE POLICY "referrals_delete"
          ON referrals FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referral_reward_settlements' AND policyname = 'referral_settlements_select'
    ) THEN
        CREATE POLICY "referral_settlements_select"
          ON referral_reward_settlements FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referral_reward_settlements' AND policyname = 'referral_settlements_insert'
    ) THEN
        CREATE POLICY "referral_settlements_insert"
          ON referral_reward_settlements FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referral_reward_settlements' AND policyname = 'referral_settlements_update'
    ) THEN
        CREATE POLICY "referral_settlements_update"
          ON referral_reward_settlements FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referral_reward_settlements' AND policyname = 'referral_settlements_delete'
    ) THEN
        CREATE POLICY "referral_settlements_delete"
          ON referral_reward_settlements FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'integration_configs' AND policyname = 'integration_configs_select'
    ) THEN
        CREATE POLICY "integration_configs_select"
          ON integration_configs FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'integration_configs' AND policyname = 'integration_configs_insert'
    ) THEN
        CREATE POLICY "integration_configs_insert"
          ON integration_configs FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'integration_configs' AND policyname = 'integration_configs_update'
    ) THEN
        CREATE POLICY "integration_configs_update"
          ON integration_configs FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'integration_configs' AND policyname = 'integration_configs_delete'
    ) THEN
        CREATE POLICY "integration_configs_delete"
          ON integration_configs FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'integration_webhook_logs' AND policyname = 'integration_webhook_logs_select'
    ) THEN
        CREATE POLICY "integration_webhook_logs_select"
          ON integration_webhook_logs FOR SELECT
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'integration_webhook_logs' AND policyname = 'integration_webhook_logs_insert'
    ) THEN
        CREATE POLICY "integration_webhook_logs_insert"
          ON integration_webhook_logs FOR INSERT
          WITH CHECK (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'integration_webhook_logs' AND policyname = 'integration_webhook_logs_update'
    ) THEN
        CREATE POLICY "integration_webhook_logs_update"
          ON integration_webhook_logs FOR UPDATE
          USING (tenant_id = public.user_tenant_id());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'integration_webhook_logs' AND policyname = 'integration_webhook_logs_delete'
    ) THEN
        CREATE POLICY "integration_webhook_logs_delete"
          ON integration_webhook_logs FOR DELETE
          USING (tenant_id = public.user_tenant_id());
    END IF;
END $$;
