## Goals

1. Let managers test the full Manager → Owner → Tenant flow without depending on email or WhatsApp delivery.
2. Let managers create many empty units in one action instead of one-by-one.

---

## Part 1 — Testing-mode invite auto-accept

### Behavior
- Manager clicks "Invite owner" / owner clicks "Invite tenant" as today.
- Instead of relying on email/WhatsApp, the invite is created AND immediately fulfilled on the backend:
  - If a user already exists for that email → that user is linked to the unit right away (owner or tenant).
  - If no user exists → a user is auto-created with the entered email and the shared test password `210603810`, profile + role assigned, then linked to the unit.
- The invite is marked used. Manager sees a success toast with the test credentials (email + password) and a copyable backup link (still useful if they want to "log in as" that user).
- WhatsApp deep-link opener is removed from the dialog for now (kept code path but not auto-opened) so there's no "failed to open" noise.

### Where this lives
- New SECURITY DEFINER RPC `dev_auto_accept_invite(p_token)`:
  - Looks up the invite, finds or creates an `auth.users` row with the invite email and password `210603810` (using `auth.admin` via service-role internals is not possible from SQL, so we instead route this through a server route — see next bullet).
- Because Supabase SQL cannot create auth users directly, the auto-accept is done in a TanStack server route `/api/dev/auto-accept-invite` using the admin client:
  - Verifies caller is signed in and is the inviter (manager or owner of that unit).
  - `supabaseAdmin.auth.admin.createUser({ email, password: '210603810', email_confirm: true })` if not existing; otherwise fetches the existing user id.
  - Calls a new SECURITY DEFINER RPC `admin_accept_invite_for(p_token, p_user_id)` that does the same work as `accept_unit_invite` but for an arbitrary user id (only callable with service role).
- Frontend `InviteOwnerDialog` calls the dev route right after `pm_invite_unit_owner` / `landlord_invite_tenant` succeed, then shows the credentials panel.
- A clear "Test mode" badge on the dialog so it's obvious this is not real email delivery. When we later wire Resend/WhatsApp, we just flip the dialog to skip the auto-accept call.

### Security
- The dev route is gated by a `DEV_AUTO_ACCEPT_ENABLED` env flag (default true now, false in production once email is wired). Without the flag the route returns 404.
- Caller auth is still required; the admin client never runs without verifying the caller manages/owns the unit.

---

## Part 2 — Bulk empty-unit creation

### Behavior
On every building card in `BuildingsDirectoryTab`, alongside today's "Add unit" button:

1. **"Add range"** button — opens a small dialog with:
   - Prefix (optional, e.g. `A-`)
   - Start number (e.g. `101`)
   - End number (e.g. `130`)
   - Pad width (optional, e.g. 3 → `101`, `102` … or `A-001`)
   - Preview list of the unit numbers that will be created.
   - "Create N units" button.
2. **"Import CSV"** button — opens a dialog that accepts a `.csv` or pasted list (one unit number per line, or a single column named `unit_number`). Shows preview + duplicate-detection against existing units, then bulk-creates the new ones and skips duplicates.

### Backend
- New SECURITY DEFINER RPC `pm_add_empty_units_bulk(p_building_id uuid, p_unit_numbers text[])`:
  - Same auth checks as `pm_add_empty_unit`.
  - Inserts all unit numbers in one statement using `INSERT ... SELECT unnest($2) ... ON CONFLICT (building_id, unit_number) DO NOTHING`.
  - Returns counts: `{ created: int, skipped_duplicates: int }`.
- Range generation happens client-side, then is sent to the same bulk RPC, so both UIs share one backend path.

### UX details
- Results toast: "Created 28 units, skipped 2 duplicates."
- Building card refreshes its unit list automatically.
- Hard cap of 500 units per call to avoid runaway inserts.

---

## Files to touch

```text
supabase/migrations/<new>.sql
  - pm_add_empty_units_bulk(...)
  - admin_accept_invite_for(...) (callable only by service_role)
  - grants/revokes

src/routes/api/dev/auto-accept-invite.ts   (new server route, admin client)

src/components/pm/BuildingsDirectoryTab.tsx
  - "Add range" dialog
  - "Import CSV" dialog
  - calls to pm_add_empty_units_bulk

src/components/pm/InviteOwnerDialog.tsx
  - "Test mode" UI
  - call /api/dev/auto-accept-invite after invite created
  - show email + test password
  - remove auto WhatsApp window.open (keep copy link)

.env (add DEV_AUTO_ACCEPT_ENABLED=true)
```

---

## Open questions before I build

1. For bulk units, do you prefer **both** the range generator and CSV/paste importer, or is the range generator enough to start?
2. Should the auto-accept "Test mode" be a visible toggle in the invite dialog (so you can choose real-email vs auto-accept per invite), or always-on until real email delivery is wired?
