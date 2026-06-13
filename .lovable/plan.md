
Four-part change. Scope is fixed below — nothing outside it.

## Part A — Rent status precedence (submitted ≠ overdue)

**DB migration**
- `mark_overdue_invoices()`: `UPDATE invoices SET status='overdue' WHERE status='pending' AND due_date < current_date` — add explicit `status='pending'` (skip submitted). Confirmed today's function already filters that way; tighten with an explicit guard and a comment.
- `invoice_status` enum already has `submitted`. Ensure receipt-upload path flips `invoices.status` from `pending`/`overdue` → `submitted`; on receipt rejection flip back to `pending` (re-evaluated to `overdue` if past due by the sweep).
- Add trigger `trg_receipt_status_sync` on `receipt_uploads`: on INSERT → set invoice `submitted`; on `verified_status='rejected'` → invoice back to `pending`; on `verified_status='approved'` → `paid`.

**UI**
- `RentTab.tsx`: badge map gains `submitted` → neutral "Awaiting landlord approval · uploaded {date}". Overdue badge only when `status='overdue'` (which by definition is pending past due). Hide Pay button on `submitted`; show rejection reason (`receipt_uploads.landlord_remarks` of latest) + "Re-upload" when reverted to `pending` after rejection.
- Reminders: overdue tile counts only `status='overdue'`. No code changes elsewhere — cadence is already due-date driven on overdue invoices.

**Arrears**
- `owner_voting_status` view: change `sci.status <> 'paid'` to `sci.status NOT IN ('paid','submitted')`. Same change wherever service-charge arrears are computed (search-replace `<> 'paid'` in service_charge contexts).

## Part B — Service charge generation

**DB migration**
- `pm_generate_service_charges`: change math so capex is split, not added.
  - `v_total = round(area * rate * months, 3)`
  - `v_capex = round(v_total * v_pct/100.0, 3)`
  - `v_opex  = v_total - v_capex`
  - Remove the per-sqm rate split (`v_opex_rate`/`v_capex_rate`) — store `opex_rate = rate * (1 - pct/100)`, `capex_rate = rate * pct/100` for traceability, but amounts derive from total split.
- Generate for **every property with area_sqm > 0**, not just owner-linked. Add column `service_charge_invoices.billed_to text NOT NULL DEFAULT 'owner' CHECK (billed_to IN ('owner','unassigned'))`. When `landlord_id IS NULL`, insert with `billed_to='unassigned'`, `landlord_id = <building pm_company owner placeholder>` — but FK requires landlords row. Solution: make `service_charge_invoices.landlord_id` nullable; relax FK and adjust RLS (`sci_landlord_select` already keys on landlord_id=auth.uid() — still safe). Update GRANTs unchanged.
- Backfill recalc: `UPDATE service_charge_invoices SET capex_amount = round(total_amount * (capex_amount/(opex_amount+capex_amount)),3) ...` — actually simpler: recompute from building pct. Only touch `status='pending'`.
- Capex pct: already a per-building column (`capex_contribution_percent`). Set default 20 going forward (only for new buildings — `ALTER COLUMN ... SET DEFAULT 20`). Don't backfill existing.

**UI**
- `ServiceChargesPanel.tsx` (PM): show generation banner "X% allocated to reserve fund". Add inline edit for `capex_contribution_percent`. List ownerless invoices with amber "no owner linked" badge; exclude from collection % (filter `billed_to='owner'`).
- `ServiceChargesCard.tsx` (owner): single Total + period + due + Pay; secondary line "includes BHD X.XXX reserve contribution".

## Part C — Owner opening balances

**DB**
- `ALTER TABLE service_charge_invoices ADD COLUMN is_opening_balance boolean NOT NULL DEFAULT false`.
- Partial unique index: `CREATE UNIQUE INDEX uniq_opening_balance_per_property ON service_charge_invoices(property_id) WHERE is_opening_balance`.
- RPC `pm_set_opening_balance(p_property, p_amount)`: PM/admin only; reject < 0 ("credits not yet supported"); upsert opening balance row only if existing is `pending`; total=amount, opex=amount, capex=0, period_start=period_end=current_date, due_date=current_date, status=pending, note='Opening balance — carried forward at onboarding', is_opening_balance=true. Requires nullable period (no — keep current_date to satisfy NOT NULLs).

**Import**
- `pm-import.functions.ts`: parse optional `owner_opening_balance_bhd`. Validate >= 0. After unit upsert, if > 0 and property has landlord, call `pm_set_opening_balance`. Add to CSV header template + dry-run validator.

**UI**
- Owner `ServiceChargesCard` + PM list: badge "Opening balance" when `is_opening_balance=true`, hide period column.
- Collection % filter: `WHERE NOT is_opening_balance`.
- `FinanceExportPanel` RERA export: exclude opening balances.
- Outstanding totals & `owner_voting_status` arrears: include them (already do, no change needed).

## Part D — PM unit detail sheet

**New component** `src/components/pm/UnitDetailSheet.tsx`
- Slide-over (shadcn `Sheet side="right"`, full-screen on `md:` breakpoint via responsive width). Opens from `BuildingsDirectoryTab` row click. Deep-link via search param `?unit=<id>` on `/pm#directory` — `useNavigate` + `useSearch`; back/close restores.
- Sections:
  1. **Unit** — number, area_sqm (inline edit with PATCH on `properties`), unit_mode select. Amber alert when area is 0/null.
  2. **Owner** — name, status badge (Claimed if `landlord_claimed_at`; Pending claim if owner exists but unclaimed; Unassigned otherwise), Invite/Resend (reuse `InviteOwnerDialog` + existing resend RPC), contacts.
  3. **Tenant & lease** — latest lease + tenant claim badge, dates/rent/MOJ ref/contract link. Invite tenant button (existing dialog) when none.
  4. **Financials** — outstanding (sum unpaid sci + invoices), this unit's invoices list with status badges, "Add opening balance" → calls Part C RPC, "Issue ad-hoc invoice" → existing dialog.
  5. **Activity** — open maintenance tickets (existing select), recent documents (existing DocAttachments).

**Directory table change**
- Strip columns down to: unit number, status, owner badge. Remove inline Invite button (moved into sheet). Row is `<button>` opening the sheet.

## Files touched

```text
supabase/migrations/<ts>_rent_sc_opening_unit_sheet.sql   (new)
src/lib/pm-import.functions.ts                            (CSV col + opening balance)
src/components/tenant/RentTab.tsx                         (submitted badge + rejection)
src/components/landlord/ServiceChargesCard.tsx            (single total + reserve line + opening badge)
src/components/landlord/ReceiptApprovalTab.tsx            (no functional change needed; status sync via trigger)
src/components/pm/finance/ServiceChargesPanel.tsx         (capex pct edit, ownerless badge, opening badge, exclude from %)
src/components/pm/finance/FinanceExportPanel.tsx          (exclude opening balances)
src/components/pm/BuildingsDirectoryTab.tsx               (row → sheet, slim columns)
src/components/pm/UnitDetailSheet.tsx                     (new)
src/integrations/supabase/types.ts                        (regenerated post-migration)
```

## Non-goals
- No redesign of PayRentModal, maintenance flow, or HOA voting.
- No changes to RERA exporter beyond the opening-balance exclusion filter.
- No changes to AGM logic beyond the `submitted ≠ arrears` view tweak.
