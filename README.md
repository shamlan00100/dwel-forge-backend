# DwelBH.com

Please analyze our platform requirements and plan a backend-first database build for dwel.io. We are building a B2B PropTech SaaS in Bahrain.

​Do not edit or create any UI components yet. First, map out and generate the SQL schema migrations to be executed in Supabase. We require a highly strict relational PostgreSQL model with strict constraints, foreign keys, and Row-Level Security (RLS) policies.

​Use exactly 3 decimal places for all Bahraini Dinar (BHD) monetary fields (use the PostgreSQL numeric(10,3) type).

​Please construct the following tables, relationships, and RLS policies:

​profiles: id (uuid, primary key referencing auth.users), role (text check: 'tenant', 'landlord', 'building_manager', 'vendor', 'super_admin'), full_name, phone, cpr_number (unique, 9 digits), nationality_code (text, 2-letter ISO), created_at.

​pm_companies: id (uuid, pk), name, cr_number (unique, MoIC Commercial Registration), contact_email, gateway_keys (jsonb to store encrypted Tap/PayTabs metadata).

​buildings: id (uuid, pk), pm_id (references pm_companies), name, address, rera_strata_license (text).

​landlords: id (uuid, pk references profiles), iban (unique, verified 22-char BH IBAN), country_code, is_resident (boolean).

​properties: id (uuid, pk), building_id (references buildings), unit_number, landlord_id (references landlords), status (text check: 'vacant', 'occupied', 'maintenance'), rera_ad_qr_url.

​tenants: id (uuid, pk references profiles), emergency_contact_name, emergency_contact_phone.

​leases: id (uuid, pk), property_id (references properties), tenant_id (references tenants), start_date (date), end_date (date), monthly_rent (numeric(10,3)), moj_registration_ref (text).

​invoices: id (uuid, pk), lease_id (references leases), type (text check: 'rent', 'service_charge', 'utility'), amount (numeric(10,3)), due_date (date), status (text check: 'pending', 'paid', 'unpaid', 'overdue'), reference_code (text, unique 12-char tracking string).

​receipt_uploads: id (uuid, pk), invoice_id (references invoices), screenshot_url, uploaded_by (references profiles), reference_number (text), verified_status (text check: 'pending', 'approved', 'rejected'), verified_at, verified_by (references profiles).

​vendors: id (uuid, pk), company_name, service_type (text check: 'cleaning', 'car_wash', 'pet_care', 'maintenance'), commission_rate (numeric(5,2)), payout_iban (text).

​marketplace_orders: id (uuid, pk), tenant_id (references tenants), vendor_id (references vendors), amount (numeric(10,3)), commission_amount (numeric(10,3)), status (text check: 'pending', 'completed', 'cancelled'), tap_charge_id (text, unique).

​RLS Policies to Enforce:

​Tenants: Read-only access to their own profiles, leases, invoices, receipt_uploads, and marketplace_orders.

​Landlords: Read-only access to their owned properties, leases in their units, and invoices/receipts of rent paid to their units. No visibility into other properties.

​Building Managers: Full CRUD access on properties, leases, invoices, and receipts within buildings owned by their linked pm_id.

​Vendors: Read-only access to marketplace_orders assigned to their vendor_id.

​Please outline your schema execution plan and wait for my confirmation before running the SQL scripts.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://dwel-forge-backend.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/f5507b4c-1de2-49bd-a566-79dde038e689).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
