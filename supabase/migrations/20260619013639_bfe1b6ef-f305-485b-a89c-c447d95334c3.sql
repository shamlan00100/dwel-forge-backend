
-- =========================================================
-- PHASE 1: CRITICAL DATA-EXPOSURE FIXES
-- =========================================================

-- 1a. Vendors: stop leaking IBAN + commission to every tenant
DROP POLICY IF EXISTS vendors_tenant_select ON public.vendors;

CREATE OR REPLACE VIEW public.vendors_public
WITH (security_invoker = true) AS
SELECT
  id,
  company_name,
  service_type,
  coverage_scope,
  coverage_areas,
  cr_number
FROM public.vendors;

REVOKE ALL ON public.vendors_public FROM PUBLIC, anon;
GRANT SELECT ON public.vendors_public TO authenticated;

-- Tenants need to read the safe view; add a permissive policy
-- (security_invoker view runs under caller RLS, so we still need a base SELECT for tenants)
CREATE POLICY vendors_tenant_public_fields_select
  ON public.vendors
  FOR SELECT
  TO authenticated
  USING (
    has_role(auth.uid(), 'tenant'::app_role)
    -- view enforces the column projection; column-level privileges below stop sensitive cols leaking
  );

REVOKE SELECT (payout_iban, commission_rate, custom_commission_rate, merchant_id)
  ON public.vendors FROM authenticated;

-- Super-admin, vendor-self, and building-manager policies stay intact and run as those roles
-- via service_role / their own grants. Re-grant sensitive cols to service_role explicitly.
GRANT SELECT (payout_iban, commission_rate, custom_commission_rate, merchant_id)
  ON public.vendors TO service_role;


-- 1b. pm_companies.gateway_keys: lock the column to server-only
REVOKE SELECT (gateway_keys) ON public.pm_companies FROM authenticated, anon;
GRANT  SELECT (gateway_keys) ON public.pm_companies TO service_role;
-- Existing policies (admin_all, bm_select) still allow reading the rest of the row.


-- 1d. rera_audit_logs: drop broad BM SELECT
DROP POLICY IF EXISTS audit_bm_select ON public.rera_audit_logs;
-- Remaining policies: audit_admin_all (super_admin), audit_self_select (performed_by = auth.uid())


-- 1c. dwel-vault storage: remove the broad building_manager read clause
DROP POLICY IF EXISTS "dwel-vault: auth can read own files" ON storage.objects;

CREATE POLICY "dwel-vault: auth can read own files"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'dwel-vault'
    AND (
      owner = auth.uid()
      OR has_role(auth.uid(), 'super_admin'::app_role)
    )
  );
-- BMs retain access to: capex docs, board-member docs, vendor agreements (admin),
-- and any file they personally own. Cross-PM file enumeration is closed.


-- 1e. realtime.messages: deny anon subscriptions
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated only realtime" ON realtime.messages;
CREATE POLICY "authenticated only realtime"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "authenticated only realtime insert" ON realtime.messages;
CREATE POLICY "authenticated only realtime insert"
  ON realtime.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (true);
-- NOTE: this is a *baseline* deny-anon policy. Tightening per-topic scoping
-- requires knowing your channel naming convention; flagged for Phase 2.
