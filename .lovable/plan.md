## Finance Overhaul Plan

Three connected pieces, shipped together so the numbers reconcile end-to-end.

### 1. Receipts & SOA (tenant + landlord clarity)

**Receipt flow polish** (no schema change, just UX on existing `receipt_uploads`):
- Tenant rent tab: status timeline per invoice — *Invoice issued → Receipt uploaded → Under review → Verified/Rejected* with timestamps and verifier name.
- Rejected receipts show `landlord_remarks` prominently with a one-click "Upload new receipt" CTA.
- Landlord receipt approval tab: side-by-side invoice vs uploaded screenshot, reject requires a reason (currently optional), bulk verify for matching references.

**Statement of Account (new):**
- Tenant SOA tab — every invoice (rent + maintenance orders), every payment, running balance, date range filter, **PDF export**.
- Landlord SOA per unit — rent invoiced, rent received (verified only), maintenance paid, **service charges paid to PM**, net cash flow, PDF export.
- Single reusable `<StatementOfAccount/>` component fed by a `get_statement` server fn that joins invoices, receipts, marketplace_orders and (new) service_charge_invoices.

### 2. PM Service Charges (per-sqm, quarterly, includes AGM capex contribution)

**Schema additions:**

```text
properties
  + area_sqm                       numeric        (required for billed units)

buildings
  + service_charge_rate_per_sqm    numeric        BHD/sqm/quarter — opex portion
  + capex_contribution_per_sqm     numeric        BHD/sqm/quarter — set at AGM
  + billing_frequency              text default 'quarterly'
  + reserve_fund_balance           numeric default 0  (cached, recomputed on write)

service_charge_invoices            NEW
  id, building_id, property_id, landlord_id,
  period_start, period_end,                       (quarter boundaries)
  area_sqm, opex_rate, capex_rate,
  opex_amount, capex_amount, total_amount,
  status (pending|paid|overdue|waived),
  paid_at, paid_via, receipt_path,
  created_at, updated_at

operating_expenses                  NEW
  id, building_id,
  category text,                                  (security|elevator|ac|cleaning|utilities|insurance|other)
  vendor_name, vendor_id (nullable FK vendors),
  description, amount, expense_date,
  invoice_no, invoice_path,                       (stored in dwel-vault)
  is_recurring bool, recurrence_months int,
  next_due_date date,                             (auto-computed for recurring)
  funded_from text,                               (operating|reserve)
  created_by, created_at, updated_at

capex_payments                      NEW           (drawdowns against capex_projects)
  id, capex_project_id, amount, paid_on,
  vendor_name, invoice_path, notes,
  created_by, created_at
```

All four follow the standard RLS pattern: PM read/write scoped via `current_pm_id()`, landlord read for own building, super_admin all, with explicit GRANTs.

**Billing engine** (`generate_quarterly_service_charges` SQL function):
- PM clicks "Generate Q3 2026 invoices" → function loops every billable unit in their buildings, computes `opex_amount = area_sqm × opex_rate`, `capex_amount = area_sqm × capex_rate`, inserts one `service_charge_invoices` row per unit for the period. Idempotent — skips units already invoiced for that period.
- Landlords see a new "Service charges" card in their dashboard with pending invoices, can mark paid + upload receipt (mirrors existing rent receipt flow).
- PM verifies the payment, which credits `reserve_fund_balance` for the `capex_amount` portion.

### 3. PM Finance Dashboard

New tab on `/pm` called **Finance** with four sub-views:

1. **Service charges** — generate cycle, collection table (per building, % collected, outstanding amount), per-unit invoice list with status.
2. **Operating expenses** — ledger table, "Log expense" dialog with category, vendor (free-text or pick from vendors), amount, file upload to dwel-vault, recurring toggle. Filters: building, category, date range.
3. **Capex** — extends existing `capex_projects` tab with a payments ledger inline (drawdowns + receipts), reserve-fund-funded vs special-assessment toggle.
4. **Building P&L** — per building: income (service charges collected this period), opex spent, capex spent, **reserve fund balance**, collection rate, simple bar chart. CSV export.

### Implementation order

```text
Migration 1: schema additions + GRANTs + RLS + helper SQL fns
Migration 2: generate_quarterly_service_charges() + reserve fund triggers
Code: SOA component + server fns         (tenant, landlord)
Code: receipt flow polish                (tenant rent tab, landlord approval tab)
Code: PM Finance tab + 4 sub-tabs        (new components under src/components/pm/)
Code: Landlord service-charge payment    (new card on landlord dashboard)
i18n: en + ar strings for everything
```

### Out of scope (call out explicitly)

- Auto-debit / Tap integration for service charges — landlords pay manually + upload receipt for now (matches existing rent flow).
- Multi-currency, foreign owner remittance — BHD only.
- Budget vs actual variance reports — can add later once historical data exists.
- AGM workflow for *setting* the capex_contribution_per_sqm — for now PM edits the building setting directly; AGM voting on this can be wired into existing `agm_meetings` later.

### Technical notes

- All money fields `numeric(14,3)` to match BHD 3-decimal convention (`formatBHD`).
- New tables get the standard `service_role` GRANT for any future server fns.
- PDF export: use existing `src/lib/invoice.ts` pattern (jsPDF) extended with statement layout.
- Service-charge generation runs inside a `SECURITY DEFINER` function so PM permissions are checked once at the top, not per row.

---

Approve to build, or tell me what to cut/add.