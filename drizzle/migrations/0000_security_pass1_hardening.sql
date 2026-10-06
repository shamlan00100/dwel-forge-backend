-- ===== 2. Email queue RPCs: service_role only + pinned search_path =====
REVOKE EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_email(text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.email_queue_dispatch() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.email_queue_wake() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_email(text, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.email_queue_dispatch() TO service_role;
GRANT EXECUTE ON FUNCTION public.email_queue_wake() TO service_role;
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = public, pg_temp;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public, pg_temp;
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public, pg_temp;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public, pg_temp;
ALTER FUNCTION public._rent_ref_code() SET search_path = public, pg_temp;

-- ===== 3. vendor_private =====
CREATE TABLE public.vendor_private (
  vendor_id uuid PRIMARY KEY REFERENCES public.vendors(id) ON DELETE CASCADE,
  payout_iban text,
  commission_rate numeric NOT NULL DEFAULT 15,
  custom_commission_rate numeric,
  merchant_id text,
  invite_code text UNIQUE,
  agreement_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.vendor_private TO authenticated;
GRANT ALL ON public.vendor_private TO service_role;
ALTER TABLE public.vendor_private ENABLE ROW LEVEL SECURITY;

CREATE POLICY vendor_private_self_select ON public.vendor_private FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.profile_id = auth.uid()));
CREATE POLICY vendor_private_self_update ON public.vendor_private FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.profile_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.profile_id = auth.uid()));
CREATE POLICY vendor_private_admin_all ON public.vendor_private FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));

INSERT INTO public.vendor_private (vendor_id, payout_iban, commission_rate, custom_commission_rate, merchant_id, invite_code, agreement_path)
SELECT id, payout_iban, commission_rate, custom_commission_rate, merchant_id, invite_code, agreement_path FROM public.vendors
ON CONFLICT (vendor_id) DO NOTHING;

-- Vendors may only edit their payout details; commercial terms are admin-only.
CREATE OR REPLACE FUNCTION public.vendor_private_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE candidate text; attempts int := 0;
BEGIN
  IF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    IF NEW.commission_rate IS DISTINCT FROM OLD.commission_rate
       OR NEW.custom_commission_rate IS DISTINCT FROM OLD.custom_commission_rate
       OR NEW.invite_code IS DISTINCT FROM OLD.invite_code
       OR NEW.agreement_path IS DISTINCT FROM OLD.agreement_path
       OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id THEN
      RAISE EXCEPTION 'Only admins can change commission, agreement or invite code';
    END IF;
  END IF;
  IF NEW.invite_code IS NULL OR NEW.invite_code = '' THEN
    LOOP
      candidate := 'VND-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 6));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.vendor_private WHERE invite_code = candidate);
      attempts := attempts + 1;
      IF attempts > 10 THEN RAISE EXCEPTION 'Could not generate unique invite_code'; END IF;
    END LOOP;
    NEW.invite_code := candidate;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.vendor_private_guard() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER vendor_private_guard BEFORE INSERT OR UPDATE ON public.vendor_private
  FOR EACH ROW EXECUTE FUNCTION public.vendor_private_guard();

-- Every vendor gets a private row automatically.
CREATE OR REPLACE FUNCTION public.vendors_create_private()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO public.vendor_private (vendor_id) VALUES (NEW.id) ON CONFLICT (vendor_id) DO NOTHING;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.vendors_create_private() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER vendors_create_private AFTER INSERT ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.vendors_create_private();

-- Claim invite now resolves via vendor_private.
CREATE OR REPLACE FUNCTION public.vendor_claim_invite(p_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_user uuid := auth.uid(); v_vendor_id uuid; v_existing uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT v.id, v.profile_id INTO v_vendor_id, v_existing
    FROM public.vendor_private vp JOIN public.vendors v ON v.id = vp.vendor_id
    WHERE vp.invite_code = btrim(p_code) LIMIT 1;
  IF v_vendor_id IS NULL THEN RAISE EXCEPTION 'Invalid invite code'; END IF;
  IF v_existing IS NOT NULL AND v_existing <> v_user THEN RAISE EXCEPTION 'Invite already claimed'; END IF;
  UPDATE public.vendors SET profile_id = v_user WHERE id = v_vendor_id;
  INSERT INTO public.user_roles (user_id, role) VALUES (v_user, 'vendor') ON CONFLICT (user_id, role) DO NOTHING;
  UPDATE public.profiles SET role = 'vendor' WHERE id = v_user;
  RETURN v_vendor_id;
END; $$;

-- Commission on marketplace orders is computed server-side from the vendor's private rate.
CREATE OR REPLACE FUNCTION public.marketplace_orders_set_commission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_rate numeric;
BEGIN
  SELECT COALESCE(custom_commission_rate, commission_rate, 15) INTO v_rate
    FROM public.vendor_private WHERE vendor_id = NEW.vendor_id;
  v_rate := COALESCE(v_rate, 15);
  IF v_rate <= 0 THEN v_rate := 0; ELSIF v_rate > 1 THEN v_rate := v_rate / 100; END IF;
  NEW.commission_amount := round(COALESCE(NEW.amount, 0) * v_rate, 3);
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.marketplace_orders_set_commission() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER marketplace_orders_set_commission BEFORE INSERT OR UPDATE OF amount, vendor_id, commission_amount, status
  ON public.marketplace_orders FOR EACH ROW EXECUTE FUNCTION public.marketplace_orders_set_commission();

-- Stop invite-code generation on vendors (now in vendor_private).
DROP TRIGGER IF EXISTS gen_vendor_invite_code ON public.vendors;
DO $$ DECLARE t record; BEGIN
  FOR t IN SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.vendors'::regclass AND NOT tgisinternal
           AND tgfoid = 'public.gen_vendor_invite_code'::regproc LOOP
    EXECUTE format('DROP TRIGGER %I ON public.vendors', t.tgname);
  END LOOP;
END $$;

-- Narrow vendor reads: BMs/tenants can no longer read sensitive columns while they still exist.
REVOKE SELECT, UPDATE ON public.vendors FROM authenticated, anon;
GRANT SELECT (id, profile_id, company_name, service_type, coverage_scope, coverage_areas, cr_number, created_at, updated_at) ON public.vendors TO authenticated;
GRANT UPDATE (company_name, cr_number, coverage_scope, coverage_areas, service_type, profile_id, updated_at) ON public.vendors TO authenticated;
COMMENT ON COLUMN public.vendors.payout_iban IS 'DEPRECATED: moved to vendor_private';
COMMENT ON COLUMN public.vendors.commission_rate IS 'DEPRECATED: moved to vendor_private';
COMMENT ON COLUMN public.vendors.custom_commission_rate IS 'DEPRECATED: moved to vendor_private';
COMMENT ON COLUMN public.vendors.merchant_id IS 'DEPRECATED: moved to vendor_private';
COMMENT ON COLUMN public.vendors.invite_code IS 'DEPRECATED: moved to vendor_private';
COMMENT ON COLUMN public.vendors.agreement_path IS 'DEPRECATED: moved to vendor_private';

-- ===== 4. dwel-vault storage scoping =====
CREATE OR REPLACE FUNCTION public.vault_object_building(p_name text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT b FROM (
    SELECT cp.building_id b FROM capex_documents d JOIN capex_projects cp ON cp.id = d.capex_project_id WHERE d.file_path = p_name
    UNION ALL SELECT cp.building_id FROM capex_attachments a JOIN capex_projects cp ON cp.id = a.capex_project_id WHERE a.path = p_name
    UNION ALL SELECT cp.building_id FROM capex_scanned_documents s JOIN capex_projects cp ON cp.id = s.capex_project_id WHERE s.path = p_name
    UNION ALL SELECT cp.building_id FROM capex_payments x JOIN capex_projects cp ON cp.id = x.capex_project_id WHERE x.invoice_path = p_name
    UNION ALL SELECT building_id FROM capex_projects WHERE document_path = p_name
    UNION ALL SELECT building_id FROM oa_board_member_documents WHERE file_path = p_name
    UNION ALL SELECT building_id FROM operating_expenses WHERE invoice_path = p_name
    UNION ALL SELECT id FROM buildings WHERE reserve_fund_statement_path = p_name
    UNION ALL SELECT building_id FROM agm_meetings WHERE minutes_path = p_name
  ) q WHERE b IS NOT NULL LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.vault_object_building(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vault_object_building(text) TO authenticated;

DROP POLICY IF EXISTS "dwel-vault: managers can update" ON storage.objects;
DROP POLICY IF EXISTS "dwel-vault: managers can delete" ON storage.objects;
CREATE POLICY "dwel-vault: scoped update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'dwel-vault' AND (owner = auth.uid() OR public.has_role(auth.uid(), 'super_admin'::app_role)
     OR (public.has_role(auth.uid(), 'building_manager'::app_role) AND public.is_pm_of_building(public.vault_object_building(name)))))
  WITH CHECK (bucket_id = 'dwel-vault' AND (owner = auth.uid() OR public.has_role(auth.uid(), 'super_admin'::app_role)
     OR (public.has_role(auth.uid(), 'building_manager'::app_role) AND public.is_pm_of_building(public.vault_object_building(name)))));
CREATE POLICY "dwel-vault: scoped delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'dwel-vault' AND (owner = auth.uid() OR public.has_role(auth.uid(), 'super_admin'::app_role)
     OR (public.has_role(auth.uid(), 'building_manager'::app_role) AND public.is_pm_of_building(public.vault_object_building(name)))));

DROP POLICY IF EXISTS "Admins upload vendor agreements" ON storage.objects;
CREATE POLICY "Admins upload vendor agreements" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'dwel-vault' AND (storage.foldername(name))[1] = 'vendor-agreements'
    AND (storage.foldername(name))[2] = auth.uid()::text AND public.has_role(auth.uid(), 'super_admin'::app_role));
DROP POLICY IF EXISTS "dwel-vault: auth can upload receipts/documents" ON storage.objects;
CREATE POLICY "dwel-vault: auth can upload receipts/documents" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'dwel-vault' AND (storage.foldername(name))[1] = ANY (ARRAY['receipts','documents'])
    AND (storage.foldername(name))[2] = auth.uid()::text);
DROP POLICY IF EXISTS order_photos_tenant_insert ON storage.objects;
CREATE POLICY order_photos_tenant_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'dwel-vault' AND (storage.foldername(name))[1] = 'order-photos'
    AND (storage.foldername(name))[2] = auth.uid()::text AND public.has_role(auth.uid(), 'tenant'::app_role));

-- ===== 5. gateway_keys: stop writing it =====
CREATE OR REPLACE FUNCTION public.pm_bootstrap_company(p_name text, p_cr_number text, p_contact_email text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_user uuid := auth.uid(); v_pm_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(v_user, 'building_manager') THEN RAISE EXCEPTION 'Only building managers can bootstrap a PM company'; END IF;
  SELECT pm_id INTO v_pm_id FROM public.building_manager_pm WHERE profile_id = v_user LIMIT 1;
  IF v_pm_id IS NOT NULL THEN RETURN v_pm_id; END IF;
  IF p_name IS NULL OR btrim(p_name) = '' OR p_cr_number IS NULL OR btrim(p_cr_number) = '' OR p_contact_email IS NULL OR btrim(p_contact_email) = '' THEN
    RAISE EXCEPTION 'Company name, CR number, and contact email are required';
  END IF;
  INSERT INTO public.pm_companies (name, cr_number, contact_email)
  VALUES (btrim(p_name), btrim(p_cr_number), btrim(p_contact_email)) RETURNING id INTO v_pm_id;
  INSERT INTO public.building_manager_pm (profile_id, pm_id) VALUES (v_user, v_pm_id);
  RETURN v_pm_id;
END; $$;
ALTER TABLE public.pm_companies ALTER COLUMN gateway_keys SET DEFAULT '{}'::jsonb;
ALTER TABLE public.pm_companies ADD COLUMN IF NOT EXISTS gateway_provider text;

-- ===== 6. SECURITY DEFINER hygiene =====
DO $$ DECLARE f record; BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef LOOP
    IF f.proname <> 'peek_unit_invite' THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f.sig);
    END IF;
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION public.peek_unit_invite(text) TO anon, authenticated;

-- Trigger / cron / internal-only functions: no client access at all.
REVOKE EXECUTE ON FUNCTION public.trg_receipt_sync_invoice_status() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.trg_route_ticket_after_insert() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.trg_ticket_status_audit() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_rsvp_no_active_proxy() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_capex_payment_to_reserve() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_overdue_invoices() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.route_maintenance_ticket(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_accept_invite_for(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.landlord_add_unit(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_overdue_invoices() TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_accept_invite_for(text, uuid) TO service_role;

-- ===== 8. Email -> user id lookup for server code (service_role only) =====
CREATE OR REPLACE FUNCTION public.admin_find_user_id_by_email(p_email text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(btrim(p_email)) LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.admin_find_user_id_by_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_find_user_id_by_email(text) TO service_role;

-- ===== 7. Realtime: app only uses postgres_changes, no broadcast/presence =====
DROP POLICY IF EXISTS "authenticated only realtime insert" ON realtime.messages;
DROP POLICY IF EXISTS "authenticated only realtime" ON realtime.messages;