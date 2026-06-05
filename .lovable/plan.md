# Fix: "No PM company linked to your profile"

## Root cause
A new `building_manager` profile has no row in `pm_companies` and no link in `building_manager_pm`. `BuildingsDirectoryTab.save()` resolves `pmId` via `current_pm_id()` → null → blocks insert. Onboarding never asks the PM for company info, so the link is never created.

## Fix

### 1. Migration — new RPC `pm_bootstrap_company`
`SECURITY DEFINER`, `search_path=public`, granted to `authenticated`. Takes `p_name`, `p_cr_number`, `p_contact_email`. Behaviour:
- Require `auth.uid()` and `has_role(auth.uid(),'building_manager')`.
- If `building_manager_pm` row already exists for the caller → return existing `pm_id` (idempotent).
- Otherwise insert into `pm_companies` (name, cr_number, contact_email, empty `gateway_keys` jsonb), then insert `building_manager_pm(profile_id=auth.uid(), pm_id=<new id>)`.
- Return the `pm_id` uuid.

### 2. Onboarding step for `building_manager`
In `src/routes/onboarding.tsx`:
- Add `needsPmCompany = role === "building_manager"`.
- Render a Company section with three required inputs: Company name, CR number, Contact email.
- Block "Finish" until all three are filled.
- In `handleFinish`, when `needsPmCompany`, call `supabase.rpc("pm_bootstrap_company", { p_name, p_cr_number, p_contact_email })` before the profile `onboarding_completed` update. Surface errors via toast.
- Add EN/AR i18n strings: `onboarding.pmCompany`, `onboarding.companyName`, `onboarding.crNumber`, `onboarding.contactEmail`, `onboarding.pmCompanyHint`.

### 3. Safety net in `BuildingsDirectoryTab`
If `pmId` is still null when the PM opens the workspace (legacy accounts created before this fix), show an inline "Set up your PM company" card with the same three fields that calls the same RPC, then re-loads. This keeps the existing `manager@dwel.io` admin account unblocked without forcing a re-onboarding.

## Out of scope
- No changes to RLS helpers, building creation flow, or other dashboards.
- `gateway_keys` configuration stays in the PM workspace (later).

## Verification
1. Sign up new building_manager → onboarding shows Company step → finish → land on `/pm` → "Add Building" succeeds.
2. Existing PM with no link sees inline setup card on `/pm`, fills it, then adds a building.
3. Re-running `pm_bootstrap_company` returns the existing pm_id (no duplicates).
