# Tenant page flicker + current-state audit

## 1. Why the page flickers (open/close/open)

There are **two independent auth listeners** plus a query refetch storm that re-mount the authenticated layout each time Supabase emits an event (`INITIAL_SESSION`, `SIGNED_IN`, `TOKEN_REFRESHED`):

1. `src/routes/__root.tsx` registers `supabase.auth.onAuthStateChange` and on **every** event calls `router.invalidate()` **and** `queryClient.invalidateQueries()` (global, no key filter). That blows away every cached query on the page and forces the whole tree to re-render.
2. `src/lib/auth-context.tsx` also subscribes to `onAuthStateChange` and re-runs `loadProfile` via `setTimeout`, racing with the `getSession()` bootstrap. While that race resolves, `profile` flips null → value, which the `_authenticated` layout uses to decide between "Loading…", a redirect to `/onboarding`, and the actual page.
3. The `_authenticated` layout's effect (`if (!user) navigate /auth; if (!profile.onboarding_completed) navigate /onboarding`) runs on every one of those re-renders. On a fresh tab the order is: render Loading → render content → auth event fires → invalidate → render Loading → render content. That's the visible flicker.

Fix direction (to do in build mode):
- In `__root.tsx`, drop the `onAuthStateChange` block entirely (AuthProvider already owns it), **or** only invalidate on `SIGNED_IN` / `SIGNED_OUT` and never on `INITIAL_SESSION` / `TOKEN_REFRESHED`.
- In `auth-context.tsx`, set `loading=false` once on the first event (whichever of `getSession` or `onAuthStateChange` lands first), and skip the duplicate `loadProfile` when the user id hasn't changed.
- In `_authenticated/route.tsx`, gate the redirect effect on `!loading` only and avoid calling `navigate` if we're already on the target route.

## 2. Current flow — what's wired up

### Auth & onboarding
- `/auth` — email/password sign-in & sign-up (Supabase). Google provider is configured.
- `/post-auth` — picks landing route based on role.
- `/onboarding` — collects profile + role; sets `profiles.onboarding_completed`.
- `_authenticated` layout — guards every dashboard route, renders sidebar + topbar.

### Property Manager (`/pm`)
- Buildings Directory — create building, **bulk add empty units** (range / paste), per-unit "Invite owner".
- Invite Owner dialog — calls `pm_invite_unit_owner` RPC, then immediately POSTs to `/api/dev/auto-accept-invite` (test-mode: auto-creates the auth user with password `210603810` and links them to the unit).
- RERA Exporter, HOA Governance, Maintenance Dispatcher, Amenities Admin, PM Finance (P&L, CapEx, Operating Expenses, Service Charges, Export), Security Log.

### Landlord / Owner (`/landlord`)
- If no unit linked → "invite-only" empty state.
- Otherwise: unit switcher (All Units / per-unit), tabs filtered by `unit_mode` (resident vs investor vs vacant) and portfolio aggregate.
- Tabs: Properties, Receipt Approval (investor), Service Charges, SOA, Yield (investor), HOA/AGM, Asset Register, Vault, Amenities, Lifestyle.
- "Invite tenant" — calls `landlord_invite_tenant` (just fixed: ambiguous `id` + `extensions.gen_random_bytes` issues).

### Tenant (`/tenant`)
- If no lease → `LinkInviteCard` to paste invite token.
- Otherwise tabs: Rent, SOA, Amenities, Lifestyle, Maintenance.

### Vendor / Admin
- Vendor: Profile, Quotes, Calendar, Payouts.
- Admin: Metrics, Subscriptions, Commissions, Vendor KYC.

### Server side
- `src/routes/api/dev/auto-accept-invite.ts` — test-mode invite auto-acceptance.
- `requireSupabaseAuth` middleware + `attachSupabaseAuth` global function middleware are wired.

## 3. What's working

- PM building creation, bulk unit creation, owner invite (with auto-accept).
- Landlord tenant invite (after today's `landlord_invite_tenant` fix).
- Tenant ticket creation (confirmed in your session: "Door broken" submitted, status pipeline rendering).
- Role-based routing and sidebar.

## 4. What's not working / fragile

- **Flicker on `/tenant`** (and any authed page) — root cause in §1.
- Vite HMR websocket disconnects shown in the console — harmless in preview, but the "Failed to fetch dynamically imported module" overlay on the maintenance tab is a stale-chunk symptom of the auth-driven re-mount happening mid-navigation.
- `LinkInviteCard` flow for tenants still relies on the old paste-token UX even though PM/owner invites now auto-accept in test mode; tenants should get the same auto-accept path.
- No real Resend / WhatsApp delivery — only the dev auto-accept endpoint. Anything that assumes an email arrived will look broken in prod.
- `_authenticated` layout assumes `profile.onboarding_completed` exists; if profile fetch fails silently (RLS), users get bounced to `/onboarding` in a loop. Worth a guard.

## 5. Suggested cleanup (separate build-mode pass)

- Delete the duplicate `onAuthStateChange` block in `src/routes/__root.tsx`.
- Remove `LinkInviteCard` paste-token path or hide it behind a "I have a token" toggle once auto-accept covers tenants.
- Audit `i18n` keys used by `MaintenanceTab` (`tenant.stage_*`, `tenant.noActiveLease`) — confirm they exist in `en.json` / `ar.json`, otherwise the stepper shows raw keys.
- Remove the dev-only `auto-accept-invite` route (or gate it behind `DEV_AUTO_ACCEPT_ENABLED`) before going live.
- Old plan/scratch in `.lovable/plan.md` can be pruned.

## 6. Next step

If you approve, the build-mode pass will:
1. Fix the auth-listener duplication + redirect loop (the flicker).
2. Extend test-mode auto-accept to tenant invites so the flow is consistent.
3. Add the safety guards listed in §4 / §5.

No schema changes required for step 1.
