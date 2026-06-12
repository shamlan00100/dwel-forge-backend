-- Public peek RPC: returns the invite's email + status by token so an unauthenticated
-- visitor can be told which email to sign in as. Returns NULL row when not found.
CREATE OR REPLACE FUNCTION public.peek_unit_invite(p_token text)
 RETURNS TABLE(email text, invited_role text, expired boolean, used boolean, expires_at timestamptz)
 LANGUAGE sql
 SECURITY DEFINER
 STABLE
 SET search_path TO 'public'
AS $$
  SELECT
    ui.email,
    ui.invited_role::text,
    (ui.expires_at <= now()) AS expired,
    (ui.used_at IS NOT NULL) AS used,
    ui.expires_at
  FROM public.unit_invites ui
  WHERE ui.token = btrim(p_token)
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.peek_unit_invite(text) FROM public;
GRANT EXECUTE ON FUNCTION public.peek_unit_invite(text) TO anon, authenticated;
