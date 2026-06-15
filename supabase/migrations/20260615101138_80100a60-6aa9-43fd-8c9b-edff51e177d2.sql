ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS tarabut_payment_id text,
  ADD COLUMN IF NOT EXISTS tarabut_status text,
  ADD COLUMN IF NOT EXISTS tarabut_authorized_at timestamptz;

CREATE INDEX IF NOT EXISTS invoices_tarabut_payment_id_idx
  ON public.invoices (tarabut_payment_id)
  WHERE tarabut_payment_id IS NOT NULL;