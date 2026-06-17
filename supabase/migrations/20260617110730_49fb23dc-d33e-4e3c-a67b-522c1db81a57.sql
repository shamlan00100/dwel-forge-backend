DELETE FROM public.user_roles WHERE user_id = 'fdd28356-4932-4911-920e-0960f6393938';
INSERT INTO public.user_roles (user_id, role) VALUES ('fdd28356-4932-4911-920e-0960f6393938', 'vendor')
ON CONFLICT (user_id, role) DO NOTHING;
UPDATE auth.users SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'vendor', 'invited_role', 'vendor')
WHERE id = 'fdd28356-4932-4911-920e-0960f6393938';