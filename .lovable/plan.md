## Goal

Wire Tarabut (Bahrain open banking) Payment Initiation into the tenant rent flow so tenants can pay rent directly from their bank account instead of uploading a receipt.

## What to put in the Tarabut sandbox form right now

Paste this in their **Redirect URL** field, then click Next:

```
https://dwelbh.com/integrations/tarabut/callback
```

This URL won't exist in the app until step 1 below, but Tarabut just stores it — the page only needs to exist when a real payment is attempted.

## Build steps

### 1. Callback page — `src/routes/integrations.tarabut.callback.tsx`
Public page that Tarabut redirects the tenant back to after they authorise the payment in their banking app.
- Reads `paymentId` / `status` / `error` from the URL query string.
- Calls a server function to verify the payment status against Tarabut's API and reconcile it against the tenant's invoice.
- On success: marks the invoice `paid` (or `submitted` pending bank settlement, per Part A precedence rules), shows a confirmation card, "View receipt" + "Back to rent" buttons.
- On failure: shows the error, "Try again" returns to the rent tab.

### 2. Payment initiation — `src/lib/tarabut.functions.ts`
Three `createServerFn` handlers (auth-guarded with `requireSupabaseAuth`):
- `initiateTarabutPayment({ invoiceId })` → calls Tarabut PIS create-payment API with the invoice amount, landlord IBAN, and our callback URL; stores the returned `paymentId` against the invoice; returns Tarabut's `authUrl` so the browser can redirect the tenant to their bank.
- `confirmTarabutPayment({ paymentId })` → called from the callback page; fetches payment status from Tarabut, updates the invoice, writes a `receipt_uploads` row referencing the Tarabut payment so the landlord-side approval flow stays consistent.
- `tarabutWebhookProcess(payload)` → internal helper used by the webhook route below.

All Tarabut HTTP calls go through a small `tarabut.server.ts` helper that holds `baseUrl`, OAuth token caching, and signed-request helpers.

### 3. Webhook — `src/routes/api/public/tarabut-webhook.ts`
Server route under `/api/public/*` so Tarabut can POST status updates without auth. Verifies Tarabut's signature header against `TARABUT_WEBHOOK_SECRET`, then updates the invoice/receipt rows. This is what guarantees status updates even if the tenant closes the browser before the redirect.

### 4. RentTab — `src/components/tenant/RentTab.tsx`
Add a "Pay with bank (Tarabut)" button next to the existing "Upload receipt" flow. Clicking it calls `initiateTarabutPayment` and does `window.location.assign(authUrl)`.

### 5. Database migration
Add columns to `rent_invoices`:
- `tarabut_payment_id text`
- `tarabut_status text`
- `tarabut_authorized_at timestamptz`

No new tables; existing RLS on `rent_invoices` stays. No new GRANTs needed.

### 6. Secrets (after the user gets sandbox creds from Tarabut)
- `TARABUT_CLIENT_ID`
- `TARABUT_CLIENT_SECRET`
- `TARABUT_WEBHOOK_SECRET`
- `TARABUT_BASE_URL` (defaults to sandbox `https://api.sandbox.tarabutgateway.io` — switch to production later)

I'll prompt for these via the secrets tool right after the code lands.

## Out of scope for this round
- Landlord-side IBAN onboarding UI changes (we'll reuse whatever IBAN is already on the landlord profile).
- Production credentials, switching `TARABUT_BASE_URL` to live.
- Refunds, partial payments, multi-currency.

## What you do next on the Tarabut portal

1. Use `https://dwelbh.com/integrations/tarabut/callback` as the Redirect URL and click Next.
2. Finish the rest of the sandbox app wizard.
3. Once Tarabut shows you a Client ID and Client Secret, come back here and I'll request them as secrets and the flow goes live in sandbox.
