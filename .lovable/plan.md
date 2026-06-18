
# Dwel Backend — DevOps & Security Audit

Scope: production app on `dwelbh.com`. Scanner ran 95 findings; below are the ones that actually matter, grouped by blast radius. Known/acknowledged items (weak passwords during testing, demo seed data, etc.) excluded.

---

## 1. CRITICAL — Data exposure between tenants of your platform

These are real, exploitable today, not warnings:

### 1a. Vendor IBANs + commission rates leaked to every tenant
- Policy `vendors_tenant_select` lets **any user with `tenant` role** read **every vendor row**, including `payout_iban`, `commission_rate`, `custom_commission_rate`, `merchant_id`.
- **Liability:** PCI-adjacent / financial PII leak across customers. A single tenant signup can scrape every vendor's bank details in Bahrain. Reportable under PDPL (Bahrain Personal Data Protection Law, Law No. 30/2018).
- **Fix:** create a `vendors_public` view exposing only `id, company_name, service_type, rating` and grant tenants SELECT on the view; revoke from base table.

### 1b. Payment-gateway API keys stored in a user-readable DB column
- `pm_companies.gateway_keys` (JSONB) is readable by **any building manager** via `pm_companies_bm_select`.
- **Liability:** one compromised BM account = live gateway credentials for every PM that BM "manages." Cardholder data + financial fraud exposure.
- **Fix:** move keys out of the DB into the secrets store; keep only a non-secret reference (e.g. `gateway_provider`, `merchant_id`) in the row.

### 1c. Storage bucket — building managers can read all files in `dwel-vault`
- Policy grants SELECT to the `building_manager` role with **no building/property scoping**.
- **Liability:** leases, IDs, receipts, KYC docs across **every PM company** readable by any BM. Catastrophic if a PM goes rogue or a BM account is phished.
- **Fix:** join SELECT against `building_manager_pm` → `buildings` → object path, same pattern as `capex docs readable by stakeholders`.

### 1d. RERA audit logs cross-PM readable
- `rera_audit_logs` SELECT not scoped to managed buildings. Compliance log itself becomes a leak source.

### 1e. Realtime channels unauthenticated
- `realtime.messages` has **no RLS**. Any signed-in user can subscribe to any channel — including topics pushing `service_charge_invoices`, `operating_expenses`, `capex_payments` updates. Live financial feed for free.
- **Fix:** RLS on `realtime.messages` scoping topic names by `auth.uid()` + role.

---

## 2. HIGH — Privilege-escalation surface

- **89 SECURITY DEFINER functions** callable by `anon` and/or `authenticated`. Each is a bypass-RLS RPC. Even if today they're "fine," any future bug inside one bypasses all your policies. This is the single biggest long-term liability you have.
- **Fix path:** audit each function, `REVOKE EXECUTE ... FROM anon, authenticated`, grant only to the specific role that should call it; switch to SECURITY INVOKER wherever possible; pin `SET search_path = public, pg_temp` (5 functions still mutable — search-path-hijack via `pg_temp` shadowing).
- Some `USING (true)` permissive policies remain on non-SELECT operations.

---

## 3. HIGH — Auth & account model

- **No leaked-password (HIBP) check** enabled. Easy one-toggle fix.
- **No 2FA / MFA** on admin accounts. The single `admin@dwel.io` account is the kill switch for the whole platform.
- **Anonymous waitlist INSERT** is intentional, but there is no per-IP rate limit or captcha → trivial to flood `waitlist_signups` and burn email-queue budget + reputation.
- **No domain allowlist / email verification gate** for `admin` role promotion. The `has_role` pattern is correct, but role grants happen via server fns; need an audit log of every role change (irreversible-by-design).

---

## 4. HIGH — Operational / supply-chain blind spots

- **No backup verification.** Lovable Cloud takes Supabase backups but you've never restored one. A backup you haven't tested is not a backup. Schedule a quarterly restore-to-staging drill.
- **No staging environment.** You're editing prod schema directly via migrations on the live `dwelbh.com`. A bad migration on a Friday = downtime. Recommend a `dwelbh-staging` project that runs migrations 24h before prod.
- **No monitoring / alerting.** No Sentry, no uptime check, no error budget. You only know something broke when a user tells you (e.g. this week's email pipeline silently failing for hours).
- **No dependency-scan CI.** `bun.lockb` is never audited. A compromised transitive dep (we already saw `react-email` churn) ships straight to prod on next publish.
- **Single-region.** All data + all auth + all email queue in one Supabase region. Region outage = full outage with no read replica.

---

## 5. MEDIUM — Application-layer issues

- **Service-role key surface.** `supabaseAdmin` is used in several `*.functions.ts`. A single accidental top-level `import` (vs. inside-handler `await import`) leaks the admin module into the client bundle. Add an ESLint rule banning module-scope imports from `client.server`.
- **Public `/api/public/*` routes** — `tarabut-webhook` must verify HMAC signature with timing-safe compare; confirm. Webhook secret rotation has no playbook.
- **PII in logs.** `lovable-error-reporting.ts` and any `console.log` in server fns flow to worker logs; verify nothing logs email addresses, tokens, IBANs, or Tarabut payloads.
- **CSP / security headers.** No `Content-Security-Policy`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy` on the published app. XSS would be unconstrained.
- **No CAPTCHA on auth.** Credential stuffing against `/auth` is free.
- **Email unsubscribe & suppression** — good, present. Bounce-rate monitoring on `notify.dwelbh.com` not yet set; one bad campaign torches the sender reputation.

---

## 6. LEGAL / COMPLIANCE liability (Bahrain + EU users)

- **No public Privacy Policy, Terms of Service, DPA, or Cookie banner** detected. PDPL requires a privacy notice at point of collection. The waitlist form collects email + name without one.
- **No data-deletion path** for users (PDPL Art. 22 right to erasure). Cascade deletes exist at FK level but no user-facing "delete my account."
- **No data-export path** (right to portability).
- **No incident-response plan** documented. PDPL requires notification within 72h.
- **No "trust" page** (scanner flagged it). Customers signing up for property management will ask "where is your data hosted, what certifications" — you currently have no answer page.
- **Tarabut integration** = open-banking financial data. Bahrain Central Bank rules likely require a separate compliance review you have not done.

---

## Prioritised remediation (recommended order)

```text
WEEK 1 (stop the bleeding — data exposure)
  1. 1a vendor IBAN view
  2. 1b move gateway_keys to secrets store
  3. 1c scope dwel-vault storage policy by building
  4. 1e RLS on realtime.messages
  5. Enable HIBP + add CAPTCHA on /auth and waitlist

WEEK 2 (privilege model)
  6. Audit + REVOKE EXECUTE on all 89 SECURITY DEFINER funcs
  7. Fix 5 mutable search_path funcs
  8. Add ESLint rule banning module-scope client.server import
  9. Role-change audit log + admin MFA

WEEK 3 (ops resilience)
  10. Staging project + migration gating
  11. Sentry + uptime monitor + bounce-rate alert
  12. Dependency scan in CI; lockfile audit
  13. Backup restore drill

WEEK 4 (legal)
  14. Privacy Policy, ToS, Cookie banner, Trust page
  15. Account delete + data export endpoints
  16. Incident-response runbook
  17. Tarabut/CBB compliance review
```

---

## Out of scope of this audit (call out explicitly)

- Frontend XSS audit of every component (sampling only)
- Load testing / capacity planning
- Cost optimisation
- Mobile / PWA threat model

---

This document is the deliverable. Reply with "implement weeks 1–2" (or a narrower slice) and I'll switch to build mode and start cutting migrations + code. Or pick specific items and I'll plan them in detail.
