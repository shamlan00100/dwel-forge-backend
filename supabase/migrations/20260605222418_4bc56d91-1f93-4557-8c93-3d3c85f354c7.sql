
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill any auth users missing a profile
INSERT INTO public.profiles (id, full_name, role)
SELECT u.id,
       COALESCE(u.raw_user_meta_data->>'full_name', u.email),
       COALESCE(NULLIF(u.raw_user_meta_data->>'role','')::public.app_role, 'tenant')
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, COALESCE(NULLIF(u.raw_user_meta_data->>'role','')::public.app_role, 'tenant')
FROM auth.users u
ON CONFLICT (user_id, role) DO NOTHING;
