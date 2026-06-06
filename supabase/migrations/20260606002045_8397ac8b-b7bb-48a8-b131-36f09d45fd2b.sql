
ALTER TABLE public.buildings
  ADD COLUMN IF NOT EXISTS reserve_fund_notes text,
  ADD COLUMN IF NOT EXISTS reserve_fund_statement_path text,
  ADD COLUMN IF NOT EXISTS reserve_fund_updated_at timestamptz;

ALTER TABLE public.capex_projects
  ADD COLUMN IF NOT EXISTS document_path text;

ALTER PUBLICATION supabase_realtime ADD TABLE public.operating_expenses;
ALTER PUBLICATION supabase_realtime ADD TABLE public.capex_projects;
ALTER PUBLICATION supabase_realtime ADD TABLE public.capex_payments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.buildings;
