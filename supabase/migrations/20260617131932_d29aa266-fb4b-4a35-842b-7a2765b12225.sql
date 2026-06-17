ALTER TABLE public.waitlist_signups
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS invited_role public.app_role,
  ADD COLUMN IF NOT EXISTS invited_user_id uuid,
  ADD COLUMN IF NOT EXISTS link_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

DO $$
BEGIN
  ALTER TABLE public.waitlist_signups
    DROP CONSTRAINT IF EXISTS waitlist_signups_status_check;

  ALTER TABLE public.waitlist_signups
    ADD CONSTRAINT waitlist_signups_status_check
    CHECK (status IN ('new', 'sent', 'completed'));
END $$;

CREATE INDEX IF NOT EXISTS idx_waitlist_signups_status_created
  ON public.waitlist_signups(status, created_at DESC);

CREATE POLICY "Admins can update waitlist"
  ON public.waitlist_signups
  FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Admins can delete waitlist"
  ON public.waitlist_signups
  FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'));

GRANT SELECT, UPDATE, DELETE ON public.waitlist_signups TO authenticated;