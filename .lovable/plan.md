## Asset Register feature — PM & Owner only

### 1. Database (migration)
New table `public.assets`:
- `id uuid pk`, `building_id uuid not null`, `capex_project_id uuid` (nullable for manual)
- `name text`, `category text`, `status text default 'active'` (active|warranty|retired)
- `install_date date`, `useful_life_years int`, `warranty_until date`
- `vendor_name text`, `serial_number text`, `location text`, `cost numeric`
- `created_by uuid`, `created_at`, `updated_at`

New table `public.asset_cost_history` (for "Link/Update" — attach quotes/invoices to existing asset):
- `id`, `asset_id uuid`, `capex_project_id uuid`, `amount numeric`, `description text`, `incurred_on date`, `source text` (quote|invoice|repair), `created_at`, `created_by`

RLS:
- PM (`building_manager`) full access to assets in their managed buildings (via `buildings.pm_id = current_pm_id()`).
- Landlord SELECT for assets in buildings where they own a property.
- super_admin all.
- No tenant, no vendor access.

Standard GRANTs to `authenticated` + `service_role`. No `anon`.

### 2. AI extraction server function
`src/lib/asset-extraction.functions.ts` — `extractAssetsFromDocument`:
- Input: `{ capexProjectId, documentText }` (PM pastes/uploads — we'll accept text for now; OCR/PDF parsing out of scope, accept pasted line items or filename + text).
- Uses Lovable AI Gateway (`google/gemini-3-flash-preview`) with AI SDK `Output.object` to classify line items into `{ assets: [{name, category, estimated_cost, useful_life_years?, warranty_months?}], expenses: [{description, amount}] }`.
- Returns parsed result; does NOT persist.
- Protected by `requireSupabaseAuth` + PM role check.

Wire `attachSupabaseAuth` middleware in `src/start.ts` if not already.

### 3. UI components
`src/components/asset-register/AssetRegisterTab.tsx` — master table per building selector (PM) or all owned buildings (owner). Columns: Name, CAPEX project, Status, Install date, Useful life. Add manual asset button.

`src/components/asset-register/ExtractAssetsDialog.tsx` (PM only):
- Triggered from a CAPEX project (button "Extract assets from document").
- Textarea for pasting invoice/quote text (+ note: future PDF OCR).
- Calls extraction serverFn → shows extracted assets list with toggles (Add / Ignore).
- On confirm: for each "Add", run duplicate check against existing assets in same building (fuzzy match on lowercased name + category).
- If duplicate found → `DuplicateWarningDialog` with three choices:
  - **Link/Update**: insert into `asset_cost_history` linked to existing asset + capex project.
  - **Add as new**: insert new row in `assets`.
  - **Ignore**: skip.
- If no duplicate → insert new asset row directly.

`src/components/asset-register/DuplicateWarningDialog.tsx` — small modal handling the 3 choices per duplicate item.

### 4. Dashboard wiring
- `src/routes/_authenticated/pm.tsx`: add `<TabsTrigger value="assets">Asset Register</TabsTrigger>` + content `<AssetRegisterTab scope="pm" />`.
- `src/routes/_authenticated/landlord.tsx`: same with `scope="owner"`.
- Add an "Extract Assets" entry point inside the existing CAPEX panel (`src/components/pm/finance/CapexPanel.tsx`) — PM only.

### 5. Scope restriction
Asset Register UI only mounted in `pm.tsx` and `landlord.tsx`. No tenant/vendor routes touched. RLS enforces data isolation server-side.

### Files
- `supabase/migrations/<ts>_asset_register.sql`
- `src/lib/asset-extraction.functions.ts`
- `src/lib/ai-gateway.server.ts` (gateway helper if missing)
- `src/components/asset-register/AssetRegisterTab.tsx`
- `src/components/asset-register/ExtractAssetsDialog.tsx`
- `src/components/asset-register/DuplicateWarningDialog.tsx`
- edit `src/routes/_authenticated/pm.tsx`, `src/routes/_authenticated/landlord.tsx`, `src/components/pm/finance/CapexPanel.tsx`, possibly `src/start.ts`
