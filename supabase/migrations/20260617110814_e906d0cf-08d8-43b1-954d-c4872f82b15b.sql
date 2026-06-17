UPDATE public.profiles SET role='vendor' WHERE id='fdd28356-4932-4911-920e-0960f6393938';
DELETE FROM public.tenants WHERE id='fdd28356-4932-4911-920e-0960f6393938';
INSERT INTO public.vendors (profile_id, company_name, service_type, commission_rate)
VALUES ('fdd28356-4932-4911-920e-0960f6393938', 'startright', 'maintenance', 10)
ON CONFLICT DO NOTHING;