
-- 1) Enum extensions
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'quoted';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'paid';

-- 2) Columns on marketplace_orders
ALTER TABLE public.marketplace_orders
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS quoted_amount numeric(10,3),
  ADD COLUMN IF NOT EXISTS quote_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS service_invoice_no text UNIQUE,
  ADD COLUMN IF NOT EXISTS commission_invoice_no text UNIQUE;

-- 3) Chat messages table
CREATE TABLE IF NOT EXISTS public.marketplace_order_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.marketplace_orders(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  body text NOT NULL CHECK (length(btrim(body)) > 0 AND length(body) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_messages_order ON public.marketplace_order_messages(order_id, created_at);

GRANT SELECT, INSERT ON public.marketplace_order_messages TO authenticated;
GRANT ALL ON public.marketplace_order_messages TO service_role;

ALTER TABLE public.marketplace_order_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "msgs_select_party" ON public.marketplace_order_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.marketplace_orders o
      LEFT JOIN public.vendors v ON v.id = o.vendor_id
      WHERE o.id = order_id
        AND (o.tenant_id = auth.uid() OR v.profile_id = auth.uid())
    )
  );

CREATE POLICY "msgs_insert_party" ON public.marketplace_order_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.marketplace_orders o
      LEFT JOIN public.vendors v ON v.id = o.vendor_id
      WHERE o.id = order_id
        AND (o.tenant_id = auth.uid() OR v.profile_id = auth.uid())
    )
  );

CREATE POLICY "msgs_admin_all" ON public.marketplace_order_messages
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- 4) Tenant update policy so requestor can mark as paid (mock) and add a select policy already exists.
CREATE POLICY "orders_tenant_pay_update" ON public.marketplace_orders
  FOR UPDATE TO authenticated
  USING (tenant_id = auth.uid())
  WITH CHECK (tenant_id = auth.uid());
