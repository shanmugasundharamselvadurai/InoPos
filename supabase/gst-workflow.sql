-- GST workflow tables for validation overrides and payment tracking

CREATE TABLE IF NOT EXISTS public.gst_invoice_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('Verified', 'Fix')),
  reason TEXT,
  validated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, sale_id)
);

CREATE INDEX IF NOT EXISTS idx_gst_invoice_reviews_tenant_sale
  ON public.gst_invoice_reviews(tenant_id, sale_id);

CREATE TABLE IF NOT EXISTS public.gst_filing_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  period_label TEXT NOT NULL,
  taxable_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_ref TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PAID' CHECK (status IN ('PAID', 'PENDING', 'FAILED')),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, period_label, payment_ref)
);

CREATE INDEX IF NOT EXISTS idx_gst_filing_payments_tenant_period
  ON public.gst_filing_payments(tenant_id, period_label, created_at DESC);

ALTER TABLE public.gst_invoice_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gst_filing_payments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'gst_invoice_reviews' AND policyname = 'gst_invoice_reviews_select'
  ) THEN
    CREATE POLICY gst_invoice_reviews_select
      ON public.gst_invoice_reviews
      FOR SELECT
      USING (tenant_id = (SELECT tenant_id FROM public.users WHERE id = auth.uid()));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'gst_invoice_reviews' AND policyname = 'gst_invoice_reviews_insert'
  ) THEN
    CREATE POLICY gst_invoice_reviews_insert
      ON public.gst_invoice_reviews
      FOR INSERT
      WITH CHECK (tenant_id = (SELECT tenant_id FROM public.users WHERE id = auth.uid()));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'gst_invoice_reviews' AND policyname = 'gst_invoice_reviews_update'
  ) THEN
    CREATE POLICY gst_invoice_reviews_update
      ON public.gst_invoice_reviews
      FOR UPDATE
      USING (tenant_id = (SELECT tenant_id FROM public.users WHERE id = auth.uid()))
      WITH CHECK (tenant_id = (SELECT tenant_id FROM public.users WHERE id = auth.uid()));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'gst_filing_payments' AND policyname = 'gst_filing_payments_select'
  ) THEN
    CREATE POLICY gst_filing_payments_select
      ON public.gst_filing_payments
      FOR SELECT
      USING (tenant_id = (SELECT tenant_id FROM public.users WHERE id = auth.uid()));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'gst_filing_payments' AND policyname = 'gst_filing_payments_insert'
  ) THEN
    CREATE POLICY gst_filing_payments_insert
      ON public.gst_filing_payments
      FOR INSERT
      WITH CHECK (tenant_id = (SELECT tenant_id FROM public.users WHERE id = auth.uid()));
  END IF;
END
$$;
