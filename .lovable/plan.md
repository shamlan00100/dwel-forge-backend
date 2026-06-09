## Scope
Refactor the maintenance module end-to-end into a policy-driven, audit-trailed workflow with RFQ procurement and ledger posting. Safe, additive migrations only — no drops, no destructive renames.

## 1. Database (additive only)

### `maintenance_tickets` — ALTER, do NOT drop
Add (IF NOT EXISTS):
- `scope text` — `'unit' | 'building'` (default `'unit'`)
- `liability text` — `'owner' | 'tenant' | 'building' | 'unassigned'` (default `'unassigned'`)
- `category text` — `'hvac' | 'plumbing' | 'electrical' | 'appliance' | 'structural' | 'cleaning' | 'security' | 'other'`
- `building_id uuid` (denormalized for HOA queries; backfill from `properties.building_id`)
- `reporter_id uuid` + `reporter_role text` (tenant/owner/pm)
- `approval_status text` — `pending|approved|rejected|not_required`
- `approval_comment text`, `approved_by uuid`, `approved_at timestamptz`
- `payer_type text` — `owner|tenant|building` (default `owner`)
- `selected_quote_id uuid` (FK added after `maintenance_quotes` exists)
- `resolved_at timestamptz`, `ledger_posted_at timestamptz`

Backfill `scope='unit'`, `liability='unassigned'`, `building_id` from join, `reporter_role='tenant'`, `approval_status='not_required'`.

### `buildings` — ALTER
Add `maintenance_coverage_policy boolean default false` (false = Owner-Managed / Private; true = Building-Managed). No drops.

### `maintenance_quotes` — CREATE IF NOT EXISTS
`id, ticket_id (FK), vendor_id (FK vendors), price numeric, eta_days int, notes text, status text (submitted|selected|rejected|withdrawn), created_at, updated_at`. Unique `(ticket_id, vendor_id)`. Trigger: cap at 3 active submissions per ticket.

### `maintenance_payments` — CREATE IF NOT EXISTS
`id, ticket_id (FK), payer_type text (owner|tenant|building), payer_id uuid, amount numeric, status text (pending|authorized|paid|failed|refunded), method text, reference_code text, paid_at, created_at, updated_at`.

### `maintenance_ticket_events` — CREATE IF NOT EXISTS (audit trail)
`id, ticket_id, actor_id, event_type text (created|status_change|comment|photo|approval|rejection|quote_submitted|quote_selected|payment|capex_promoted|liability_set|ledger_posted), payload jsonb, created_at`. Triggered automatically on ticket status/liability change; manual inserts for comments.

All new tables: `GRANT` to `authenticated` + `service_role`, enable RLS, policies scoped via existing helpers (`is_tenant_of_property`, `is_pm_of_building`, `bm_can_see_property`, ownership of `properties.landlord_id`, vendor via `vendors.profile_id`).

### Functions
- `route_maintenance_ticket(ticket_id)` — security definer; implements the routing brain (sets `liability`, `approval_status`, opens RFQ when needed).
- `select_maintenance_quote(quote_id)` — owner-only; marks others rejected, sets `selected_quote_id`, status → `assigned`, vendor assigned, estimated_cost set.
- `promote_ticket_to_capex(ticket_id)` — PM-only; inserts into `capex_projects` and links back.
- `post_ticket_to_ledger(ticket_id)` — on `resolved`; inserts `invoices` row (unit ledger when payer=owner/tenant via lease, building ledger when payer=building via `operating_expenses`).

## 2. Routing Brain (`route_maintenance_ticket`)
```text
if scope = 'building'                       → manager (HOA)
elif scope = 'unit' and policy = true       → manager
elif scope = 'unit' and policy = false:
     if reporter = tenant                   → owner approval, then RFQ
     if reporter = resident_owner           → RFQ directly (skip approval)
```
Triggered on insert + when liability/scope updated.

## 3. Frontend

### Building Directory — Edit Building modal
Add **Maintenance Policy** tab (`src/components/pm/BuildingsDirectoryTab.tsx`):
- Toggle "Building-Managed Coverage" → writes `buildings.maintenance_coverage_policy`.
- Help text explaining routing impact.

### Case File Sidebar (replaces existing `<Sheet>` modals)
New `src/components/maintenance/CaseFileSidebar.tsx`, shared by tenant/owner/PM/vendor with persona-aware sections:
- **Top — Report & Liability**: reporter info, category, photos, scope; PM-only liability assignment select.
- **Middle — Workflow Engine**: dynamic actions per liability + role (approve/reject/delegate payment/select quote/mark in-progress/mark resolved). Rejection/dispute/delegation → mandatory comment textarea.
- **Bottom — Audit Trail**: timeline from `maintenance_ticket_events`.

Wired into:
- `src/components/pm/MaintenanceDispatcherTab.tsx` (replace existing Sheet)
- `src/components/tenant/MaintenanceTab.tsx` (open on ticket click)
- New `src/components/landlord/MaintenanceTab.tsx` (owner approvals + bid selection)
- New `src/components/vendor/VendorJobsTab.tsx`

### HOA Maintenance sub-tab
New `src/components/pm/hoa/HoaMaintenanceTab.tsx` inside `HoaGovernanceTab`:
- Filter `scope='building'`.
- Group by `category`.
- Summary widget "Active Common Area Issues by Category".
- Per-row **Move to CAPEX** button → calls `promote_ticket_to_capex`.

### Vendor Jobs Board
New route content in `src/components/vendor/VendorJobsTab.tsx` (added to vendor workspace tabs):
- **Available Jobs**: open RFQs matching vendor service_type → submit quote (price + ETA + notes), capped at 3 bids server-side.
- **Active Jobs**: tickets where this vendor's quote was selected → status transitions (`in_progress` → `resolved`) + completion photo + actual cost.

### Owner bid selection
In new landlord Maintenance tab: show up to 3 quotes (price+ETA+vendor), select one → `select_maintenance_quote`. Payment Responsibility toggle (default Owner; Tenant option creates pending `maintenance_payments` for tenant + notification).

### Tenant fixes
In `MaintenanceTab.tsx`: lease/unit selector when tenant has >1 lease, urgency i18n keys, category dropdown, render uploaded photo via signed URL, full stage stepper incl. `closed`.

### Persona UX rules
- Hide Approval buttons unless `role=landlord && approval_status='pending' && ticket.property.landlord_id=auth.uid()`.
- Hide bid select unless owner of unit.
- Hide liability/CAPEX controls unless PM.
- Vendor sees only their assigned/quoted tickets.

### Ledger Integration
On `status='resolved'` with `actual_cost` set:
- payer=owner|tenant → `invoices` row against current lease (type = `maintenance`).
- payer=building → `operating_expenses` row (category=category).
Idempotent via `ledger_posted_at` guard.

## 4. i18n
Add keys: `maintenance.scope.*`, `maintenance.liability.*`, `maintenance.category.*`, `maintenance.policy.*`, `maintenance.rfq.*`, `maintenance.payer.*`, plus the missing `urgency.*` keys in tenant select.

## 5. Out of scope / cleanup
- Remove dev-only `src/routes/api/dev/auto-accept-invite.ts` before publish (separate task, not part of this plan).

## Migration order
1. ALTER `maintenance_tickets` + `buildings` (additive, backfill).
2. CREATE `maintenance_quotes`, `maintenance_payments`, `maintenance_ticket_events`, grants, RLS, policies, triggers.
3. CREATE functions (`route_maintenance_ticket`, `select_maintenance_quote`, `promote_ticket_to_capex`, `post_ticket_to_ledger`).
4. Frontend: Building policy tab → Case File Sidebar → HOA tab → Vendor Jobs → Owner bid UI → Tenant polish.

## Open question (please confirm before I switch to build)
**Resident-owner detection**: should "resident owner" = `properties.is_owner_occupied=true AND landlord_id=auth.uid()`, OR a new explicit flag on the ticket reporter? I'll use the former unless you say otherwise.
