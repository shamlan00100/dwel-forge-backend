
-- =========================================================================
-- EXTENSIONS
-- =========================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =========================================================================
-- ENUMS
-- =========================================================================
CREATE TYPE public.app_role             AS ENUM ('tenant','landlord','building_manager','vendor','super_admin');
CREATE TYPE public.property_status      AS ENUM ('vacant','occupied','maintenance');
CREATE TYPE public.invoice_type         AS ENUM ('rent','service_charge','utility');
CREATE TYPE public.invoice_status       AS ENUM ('pending','paid','unpaid','overdue');
CREATE TYPE public.receipt_status       AS ENUM ('pending','approved','rejected');
CREATE TYPE public.vendor_service_type  AS ENUM ('cleaning','car_wash','pet_care','maintenance');
CREATE TYPE public.order_status         AS ENUM ('pending','completed','cancelled');

-- =========================================================================
-- UPDATED_AT TRIGGER FN
-- =========================================================================
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =========================================================================
-- TABLE: profiles  (PK = auth.users.id)
-- =========================================================================
CREATE TABLE public.profiles (
  id               uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role             public.app_role NOT NULL DEFAULT 'tenant',
  full_name        text NOT NULL,
  phone            text,
  cpr_number       text UNIQUE CHECK (cpr_number ~ '^[0-9]{9}$'),
  nationality_code text CHECK (nationality_code ~ '^[A-Z]{2}$'),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: user_roles (authoritative role store; avoids RLS recursion)
-- =========================================================================
CREATE TABLE public.user_roles (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role       public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

-- =========================================================================
-- TABLE: pm_companies
-- =========================================================================
CREATE TABLE public.pm_companies (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  cr_number     text NOT NULL UNIQUE,
  contact_email text NOT NULL CHECK (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  gateway_keys  jsonb NOT NULL DEFAULT '{}'::jsonb,  -- metadata only; secrets live in env
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_pm_companies_updated BEFORE UPDATE ON public.pm_companies
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: building_manager_pm (one PM company per building manager)
-- =========================================================================
CREATE TABLE public.building_manager_pm (
  profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  pm_id      uuid NOT NULL REFERENCES public.pm_companies(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =========================================================================
-- TABLE: buildings
-- =========================================================================
CREATE TABLE public.buildings (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pm_id                uuid NOT NULL REFERENCES public.pm_companies(id) ON DELETE RESTRICT,
  name                 text NOT NULL,
  address              text NOT NULL,
  rera_strata_license  text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_buildings_updated BEFORE UPDATE ON public.buildings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: landlords (PK = profiles.id)
-- =========================================================================
CREATE TABLE public.landlords (
  id           uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  iban         text NOT NULL UNIQUE CHECK (iban ~ '^BH[0-9]{2}[A-Z0-9]{18}$'),
  country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  is_resident  boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_landlords_updated BEFORE UPDATE ON public.landlords
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: properties
-- =========================================================================
CREATE TABLE public.properties (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id     uuid NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  unit_number     text NOT NULL,
  landlord_id     uuid NOT NULL REFERENCES public.landlords(id) ON DELETE RESTRICT,
  status          public.property_status NOT NULL DEFAULT 'vacant',
  rera_ad_qr_url  text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (building_id, unit_number)
);
CREATE TRIGGER trg_properties_updated BEFORE UPDATE ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: tenants (PK = profiles.id)
-- =========================================================================
CREATE TABLE public.tenants (
  id                       uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  emergency_contact_name   text,
  emergency_contact_phone  text,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_tenants_updated BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: leases
-- =========================================================================
CREATE TABLE public.leases (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id           uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  tenant_id             uuid NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  start_date            date NOT NULL,
  end_date              date NOT NULL,
  monthly_rent          numeric(10,3) NOT NULL CHECK (monthly_rent >= 0),
  moj_registration_ref  text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date > start_date)
);
CREATE TRIGGER trg_leases_updated BEFORE UPDATE ON public.leases
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: invoices
-- =========================================================================
CREATE TABLE public.invoices (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id        uuid NOT NULL REFERENCES public.leases(id) ON DELETE RESTRICT,
  type            public.invoice_type NOT NULL,
  amount          numeric(10,3) NOT NULL CHECK (amount >= 0),
  vat_amount      numeric(10,3) NOT NULL DEFAULT 0.000 CHECK (vat_amount >= 0),
  due_date        date NOT NULL,
  status          public.invoice_status NOT NULL DEFAULT 'pending',
  reference_code  text NOT NULL UNIQUE CHECK (char_length(reference_code) = 12),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_invoices_updated BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: receipt_uploads
-- =========================================================================
CREATE TABLE public.receipt_uploads (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id          uuid NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
  screenshot_url      text NOT NULL,
  uploaded_by         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reference_number    text,
  extracted_reference text,  -- nullable; populated by future OCR pipeline
  verified_status     public.receipt_status NOT NULL DEFAULT 'pending',
  verified_at         timestamptz,
  verified_by         uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_receipts_updated BEFORE UPDATE ON public.receipt_uploads
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: vendors
-- =========================================================================
CREATE TABLE public.vendors (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  company_name    text NOT NULL,
  service_type    public.vendor_service_type NOT NULL,
  commission_rate numeric(5,2) NOT NULL CHECK (commission_rate >= 0 AND commission_rate <= 100),
  payout_iban     text CHECK (payout_iban ~ '^BH[0-9]{2}[A-Z0-9]{18}$'),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_vendors_updated BEFORE UPDATE ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: marketplace_orders
-- =========================================================================
CREATE TABLE public.marketplace_orders (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  vendor_id         uuid NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  amount            numeric(10,3) NOT NULL CHECK (amount >= 0),
  vat_amount        numeric(10,3) NOT NULL DEFAULT 0.000 CHECK (vat_amount >= 0),
  commission_amount numeric(10,3) NOT NULL CHECK (commission_amount >= 0),
  status            public.order_status NOT NULL DEFAULT 'pending',
  tap_charge_id     text UNIQUE,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_orders_updated BEFORE UPDATE ON public.marketplace_orders
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- TABLE: rera_audit_logs
-- =========================================================================
CREATE TABLE public.rera_audit_logs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action       text NOT NULL,
  performed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  details      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- =========================================================================
-- SECURITY DEFINER HELPERS
-- =========================================================================
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.current_pm_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pm_id FROM public.building_manager_pm WHERE profile_id = auth.uid()
$$;

-- =========================================================================
-- handle_new_user trigger: create profile + default tenant role
-- =========================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _role public.app_role := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'role','')::public.app_role,
    'tenant'
  );
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    _role
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, _role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =========================================================================
-- INDEXES
-- =========================================================================
CREATE INDEX idx_user_roles_user            ON public.user_roles(user_id);
CREATE INDEX idx_bm_pm_pm                   ON public.building_manager_pm(pm_id);
CREATE INDEX idx_buildings_pm               ON public.buildings(pm_id);
CREATE INDEX idx_properties_building        ON public.properties(building_id);
CREATE INDEX idx_properties_landlord        ON public.properties(landlord_id);
CREATE INDEX idx_leases_property            ON public.leases(property_id);
CREATE INDEX idx_leases_tenant              ON public.leases(tenant_id);
CREATE INDEX idx_invoices_lease             ON public.invoices(lease_id);
CREATE INDEX idx_invoices_status_due        ON public.invoices(status, due_date);
CREATE INDEX idx_receipts_invoice           ON public.receipt_uploads(invoice_id);
CREATE INDEX idx_receipts_uploaded_by       ON public.receipt_uploads(uploaded_by);
CREATE INDEX idx_orders_tenant              ON public.marketplace_orders(tenant_id);
CREATE INDEX idx_orders_vendor              ON public.marketplace_orders(vendor_id);
CREATE INDEX idx_vendors_profile            ON public.vendors(profile_id);
CREATE INDEX idx_audit_performed_by         ON public.rera_audit_logs(performed_by);

-- =========================================================================
-- GRANTS (PostgREST/Data API)
-- =========================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles            TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles          TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pm_companies        TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.building_manager_pm TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.buildings           TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.landlords           TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.properties          TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenants             TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leases              TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoices            TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.receipt_uploads     TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendors             TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketplace_orders  TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rera_audit_logs     TO authenticated;

GRANT ALL ON public.profiles, public.user_roles, public.pm_companies,
  public.building_manager_pm, public.buildings, public.landlords,
  public.properties, public.tenants, public.leases, public.invoices,
  public.receipt_uploads, public.vendors, public.marketplace_orders,
  public.rera_audit_logs TO service_role;

-- =========================================================================
-- ENABLE RLS
-- =========================================================================
ALTER TABLE public.profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pm_companies        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.building_manager_pm ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buildings           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landlords           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leases              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipt_uploads     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_orders  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rera_audit_logs     ENABLE ROW LEVEL SECURITY;

-- =========================================================================
-- POLICIES
-- =========================================================================

-- ---------- profiles ----------
CREATE POLICY profiles_self_select ON public.profiles
  FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY profiles_self_update ON public.profiles
  FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY profiles_admin_all ON public.profiles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY profiles_bm_select ON public.profiles
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'building_manager')
    AND EXISTS (
      SELECT 1
      FROM public.leases l
      JOIN public.properties p ON p.id = l.property_id
      JOIN public.buildings b  ON b.id = p.building_id
      WHERE b.pm_id = public.current_pm_id()
        AND (l.tenant_id = profiles.id OR p.landlord_id = profiles.id)
    )
  );

-- ---------- user_roles ----------
CREATE POLICY user_roles_self_select ON public.user_roles
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY user_roles_admin_all ON public.user_roles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ---------- pm_companies ----------
CREATE POLICY pm_companies_bm_select ON public.pm_companies
  FOR SELECT TO authenticated
  USING (id = public.current_pm_id());
CREATE POLICY pm_companies_admin_all ON public.pm_companies
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ---------- building_manager_pm ----------
CREATE POLICY bm_pm_self_select ON public.building_manager_pm
  FOR SELECT TO authenticated USING (profile_id = auth.uid());
CREATE POLICY bm_pm_admin_all ON public.building_manager_pm
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ---------- buildings ----------
CREATE POLICY buildings_bm_all ON public.buildings
  FOR ALL TO authenticated
  USING (pm_id = public.current_pm_id() AND public.has_role(auth.uid(),'building_manager'))
  WITH CHECK (pm_id = public.current_pm_id() AND public.has_role(auth.uid(),'building_manager'));
CREATE POLICY buildings_admin_all ON public.buildings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ---------- landlords ----------
CREATE POLICY landlords_self_select ON public.landlords
  FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY landlords_self_update ON public.landlords
  FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY landlords_bm_select ON public.landlords
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.properties p
      JOIN public.buildings b ON b.id = p.building_id
      WHERE p.landlord_id = landlords.id AND b.pm_id = public.current_pm_id()
    )
  );
CREATE POLICY landlords_admin_all ON public.landlords
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ---------- tenants ----------
CREATE POLICY tenants_self_select ON public.tenants
  FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY tenants_self_update ON public.tenants
  FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY tenants_bm_select ON public.tenants
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.leases l
      JOIN public.properties p ON p.id = l.property_id
      JOIN public.buildings b  ON b.id = p.building_id
      WHERE l.tenant_id = tenants.id AND b.pm_id = public.current_pm_id()
    )
  );
CREATE POLICY tenants_admin_all ON public.tenants
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ---------- properties ----------
CREATE POLICY properties_tenant_select ON public.properties
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.leases l WHERE l.property_id = properties.id AND l.tenant_id = auth.uid())
  );
CREATE POLICY properties_landlord_select ON public.properties
  FOR SELECT TO authenticated USING (landlord_id = auth.uid());
CREATE POLICY properties_bm_all ON public.properties
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (SELECT 1 FROM public.buildings b WHERE b.id = properties.building_id AND b.pm_id = public.current_pm_id())
  )
  WITH CHECK (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (SELECT 1 FROM public.buildings b WHERE b.id = properties.building_id AND b.pm_id = public.current_pm_id())
  );
CREATE POLICY properties_admin_all ON public.properties
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));

-- ---------- leases ----------
CREATE POLICY leases_tenant_select ON public.leases
  FOR SELECT TO authenticated USING (tenant_id = auth.uid());
CREATE POLICY leases_landlord_select ON public.leases
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.id = leases.property_id AND p.landlord_id = auth.uid()));
CREATE POLICY leases_bm_all ON public.leases
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.properties p
      JOIN public.buildings b ON b.id = p.building_id
      WHERE p.id = leases.property_id AND b.pm_id = public.current_pm_id()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.properties p
      JOIN public.buildings b ON b.id = p.building_id
      WHERE p.id = leases.property_id AND b.pm_id = public.current_pm_id()
    )
  );
CREATE POLICY leases_admin_all ON public.leases
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));

-- ---------- invoices ----------
CREATE POLICY invoices_tenant_select ON public.invoices
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.leases l WHERE l.id = invoices.lease_id AND l.tenant_id = auth.uid()));
CREATE POLICY invoices_landlord_select ON public.invoices
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.leases l
      JOIN public.properties p ON p.id = l.property_id
      WHERE l.id = invoices.lease_id AND p.landlord_id = auth.uid()
    )
  );
CREATE POLICY invoices_bm_all ON public.invoices
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.leases l
      JOIN public.properties p ON p.id = l.property_id
      JOIN public.buildings b  ON b.id = p.building_id
      WHERE l.id = invoices.lease_id AND b.pm_id = public.current_pm_id()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.leases l
      JOIN public.properties p ON p.id = l.property_id
      JOIN public.buildings b  ON b.id = p.building_id
      WHERE l.id = invoices.lease_id AND b.pm_id = public.current_pm_id()
    )
  );
CREATE POLICY invoices_admin_all ON public.invoices
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));

-- ---------- receipt_uploads ----------
CREATE POLICY receipts_tenant_select ON public.receipt_uploads
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.invoices i
      JOIN public.leases l ON l.id = i.lease_id
      WHERE i.id = receipt_uploads.invoice_id AND l.tenant_id = auth.uid()
    )
  );
CREATE POLICY receipts_tenant_insert ON public.receipt_uploads
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND verified_status = 'pending'
    AND verified_at IS NULL
    AND verified_by IS NULL
    AND EXISTS (
      SELECT 1 FROM public.invoices i
      JOIN public.leases l ON l.id = i.lease_id
      WHERE i.id = receipt_uploads.invoice_id AND l.tenant_id = auth.uid()
    )
  );
CREATE POLICY receipts_landlord_select ON public.receipt_uploads
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.invoices i
      JOIN public.leases l ON l.id = i.lease_id
      JOIN public.properties p ON p.id = l.property_id
      WHERE i.id = receipt_uploads.invoice_id AND p.landlord_id = auth.uid()
    )
  );
CREATE POLICY receipts_bm_all ON public.receipt_uploads
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.invoices i
      JOIN public.leases l ON l.id = i.lease_id
      JOIN public.properties p ON p.id = l.property_id
      JOIN public.buildings b  ON b.id = p.building_id
      WHERE i.id = receipt_uploads.invoice_id AND b.pm_id = public.current_pm_id()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(),'building_manager')
    AND EXISTS (
      SELECT 1 FROM public.invoices i
      JOIN public.leases l ON l.id = i.lease_id
      JOIN public.properties p ON p.id = l.property_id
      JOIN public.buildings b  ON b.id = p.building_id
      WHERE i.id = receipt_uploads.invoice_id AND b.pm_id = public.current_pm_id()
    )
  );
CREATE POLICY receipts_admin_all ON public.receipt_uploads
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));

-- ---------- vendors ----------
CREATE POLICY vendors_self_select ON public.vendors
  FOR SELECT TO authenticated USING (profile_id = auth.uid());
CREATE POLICY vendors_self_update ON public.vendors
  FOR UPDATE TO authenticated USING (profile_id = auth.uid()) WITH CHECK (profile_id = auth.uid());
CREATE POLICY vendors_bm_select ON public.vendors
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'building_manager'));
CREATE POLICY vendors_tenant_select ON public.vendors
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'tenant'));
CREATE POLICY vendors_admin_all ON public.vendors
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));

-- ---------- marketplace_orders ----------
CREATE POLICY orders_tenant_select ON public.marketplace_orders
  FOR SELECT TO authenticated USING (tenant_id = auth.uid());
CREATE POLICY orders_tenant_insert ON public.marketplace_orders
  FOR INSERT TO authenticated
  WITH CHECK (tenant_id = auth.uid() AND status = 'pending');
CREATE POLICY orders_vendor_select ON public.marketplace_orders
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = marketplace_orders.vendor_id AND v.profile_id = auth.uid())
  );
CREATE POLICY orders_admin_all ON public.marketplace_orders
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));

-- ---------- rera_audit_logs ----------
CREATE POLICY audit_authenticated_insert ON public.rera_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (performed_by = auth.uid());
CREATE POLICY audit_self_select ON public.rera_audit_logs
  FOR SELECT TO authenticated USING (performed_by = auth.uid());
CREATE POLICY audit_bm_select ON public.rera_audit_logs
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'building_manager'));
CREATE POLICY audit_admin_all ON public.rera_audit_logs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));
