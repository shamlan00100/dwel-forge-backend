# Maintenance flow — audit & fix plan

## What's happening (root causes)

### 1. "This page didn't load" flicker on /tenant
The crash is React error #130 ("rendering undefined as a component"). Triggered from the **Lifestyle** tab:

`src/components/tenant/LifestyleTab.tsx`
```ts
const ICONS = { cleaning, car_wash, pet_care, maintenance };
const Icon = ICONS[v.service_type]; // undefined for hvac/plumbing/electrical
```
The seeder we just shipped creates vendors with `hvac`, `plumbing`, `electrical` (new enum values). When Lifestyle renders any of those, `<Icon />` is `undefined` → uncaught render error → ErrorBoundary → "This page didn't load". The hash-tab rehydration then remounts, which is the flicker loop. `BASE_PRICE` has the same gap.

### 2. Owner "Approve & open RFQ" looks frozen
`CaseFileSidebar.approve()`:
- Writes `approval_status='approved'` (works).
- Calls `refresh()` — but `refresh()` only re-reads **quotes / events / vendors**, NOT the ticket row. The `ticket` prop is the parent's stale React-Query row.
- Parent (`LandlordMaintenanceTab`) gets `onChanged` and invalidates the list query, but the open sidebar still holds the original `active` object in local state, so the "pending" badge, the Approve button, and the "Tenant has reported…" panel never change.
- No `toast.success`, no visual confirmation. The user concludes it didn't fire.

### 3. Vendor dashboard shows no open RFQs
The only SELECT policy that lets a vendor read a ticket is `tickets_vendor_select`, which requires `assigned_vendor_id = my vendor id`. **An approved ticket with no selected quote has no assigned vendor**, so vendors cannot see it — by RLS, the "Available Jobs" query returns 0 rows for everyone. The UI is correct; the database denies the read.

There is also no scoping by service category — a plumber would see HVAC RFQs. And building-scope tickets (PM-handled) would be mixed into the marketplace.

### 4. Other gaps surfaced during the audit
- `payer_type` enum in code uses `"owner" | "tenant"`, but the DB column may not constrain it; harmless but worth pinning.
- Status select in `CaseFileSidebar` lets vendors flip straight to `closed`; should stop at `resolved` (PM/owner closes).
- `LandlordMaintenanceTab` shows the seeded "Awaiting approval" badge even after approval until the user closes & reopens the sheet (same stale-prop issue).
- The `Move to CAPEX` button has no confirmation and no post-action toast (cosmetic).

---

## Fixes (scoped & minimal)

### A. Stop the Lifestyle crash
- Extend `ICONS` and `BASE_PRICE` in `LifestyleTab.tsx` to cover `hvac`, `plumbing`, `electrical` (icons: Wind, Droplet, Zap from lucide; pricing TBD — placeholder until "lifestyle" vs "maintenance" vendor split is finalized).
- Fallback render: `const Icon = ICONS[v.service_type] ?? Wrench` and skip the card if `BASE_PRICE[type]` is undefined, so any future enum addition can't crash the page.
- Filter the Lifestyle marketplace to lifestyle-only types (`cleaning, car_wash, pet_care, maintenance`) — the new trade vendors belong to the **maintenance RFQ board**, not the consumer marketplace.

### B. Make Approve feel responsive
In `CaseFileSidebar.tsx`:
- After `approve()` / `reject()` / `setLiability()` / `setStatus()` / `setPayer()` / `selectQuote()`, re-fetch the ticket row itself (`supabase.from('maintenance_tickets').select('*').eq('id', ticket.id).single()`) and lift it into local state, so the sheet updates instantly without waiting on the parent.
- Add `toast.success("Approved — RFQ is now open to vendors")` etc.
- Prop signature stays the same; parent keeps invalidating via `onChanged`.

### C. Open the vendor RFQ marketplace (RLS migration)
New SELECT policy on `maintenance_tickets`:
```
tickets_vendor_marketplace_select:
  vendor logged in (has_role vendor)
  AND approval_status = 'approved'
  AND selected_quote_id IS NULL
  AND scope = 'unit'
  AND liability = 'owner'
  AND status = 'reported'
  AND ( ticket.category matches vendor.service_type
        OR vendor.service_type = 'maintenance' )  -- generalists see everything
```
This is **additive** — existing `tickets_vendor_select` (assigned tickets) stays.

Also add a matching SELECT policy on `properties`/`buildings` only if the vendor card needs unit_number/area; otherwise the join in `VendorJobsTab` stays on `maintenance_tickets` columns only (it currently does).

`VendorJobsTab` already queries the right shape, so no FE change required beyond a category filter chip.

### D. Polish
- `CaseFileSidebar`: remove `closed` from the vendor status dropdown; vendors stop at `resolved`. PM/owner can close.
- Add a one-line "Open RFQ — awaiting vendor bids" banner in the sidebar when `approval_status='approved' && !selected_quote_id`, so owners know what state they're in.
- `LandlordMaintenanceTab` card: show a "Bids: N/3" chip pulled from `maintenance_quotes count`.

---

## Current flow status (the audit you asked for)

| Step | State | Notes |
|---|---|---|
| Tenant reports ticket (unit, category, photo) | ✅ Working | `MaintenanceTab.tsx` |
| Trigger auto-routes liability + approval | ✅ Working | `route_maintenance_ticket()` |
| Owner sees "pending" in Landlord tab | ✅ Working | RLS OK |
| Owner approves | ⚠️ Writes succeed, UI stale | Fix B |
| Vendor sees open RFQ | ❌ Blocked by RLS | Fix C |
| Vendor submits quote (≤3 cap) | ✅ Backend ready | Untestable until C |
| Owner picks a quote | ✅ Backend ready (`select_maintenance_quote`) | Untestable until C |
| Vendor marks in-progress/resolved | ✅ Backend ready | Sidebar wiring fine |
| PM moves building-scope to CAPEX | ✅ Working | `promote_ticket_to_capex` |
| Auto-post to ledger on resolved | 🟡 Not implemented yet | Future work — out of scope here |
| Lifestyle tab loads at all | ❌ Crashes | Fix A |

## Implementation order
1. **A** (5 min) — unblocks the entire /tenant page.
2. **B** (10 min) — owner approval becomes visibly real.
3. **C** (migration, ~15 min) — vendor sees and bids; end-to-end loop closes.
4. **D** polish.

Ledger auto-posting on `resolved` is a separate work item and not included here.
