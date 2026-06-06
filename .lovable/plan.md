# Role-Tinted Sidebar + Elevated Cards & Tabs

Goal: make each dashboard feel branded end-to-end. The sidebar, cards, and tabs currently read as neutral slate — we'll thread the role accent (tenant sky, owner emerald, manager violet, vendor amber) through all three, while keeping contrast and readability.

Scope is **CSS + small presentational tweaks only**. No logic, routing, props, or queries change.

---

## 1. Role-tinted sidebar (drawer)

Today `--sidebar` is a fixed dark slate for every role. We'll re-point sidebar tokens inside each `.role-*` scope in `src/styles.css` so the sidebar inherits the role's hue.

- Per role, override: `--sidebar`, `--sidebar-accent`, `--sidebar-primary`, `--sidebar-ring`, `--sidebar-border`.
- Approach: keep the sidebar dark (so it still anchors the layout), but tint it toward the role:
  - tenant → deep sky-navy (`#03131f` base, sky accents)
  - owner → deep emerald (`#03201a` base, emerald accents)
  - manager → deep violet (`#150f24` base, violet accents)
  - vendor → deep amber-brown (`#1f1607` base, amber accents)
- Active nav item gets a soft role-wash background + role-colored left indicator (4px bar).
- Hover state: `color-mix` of role color at ~12% over sidebar bg.
- Sidebar header already shows role-tinted `AppIcon` + label — no change needed there.

## 2. Elevated, role-washed cards

Cards currently use flat white on white. We'll introduce two reusable card treatments via `@utility` in `src/styles.css`:

- `card-elevated` — soft layered shadow (`--shadow-md`), 1px hairline border using `color-mix(role, 18%)`, subtle top-to-bottom gradient from `var(--role-wash)` → transparent. Gives depth without losing the clean aesthetic.
- `card-feature` — stronger variant for hero/KPI cards: larger radius, brighter wash, and a 3px role-colored top accent bar.

Then sweep dashboard surfaces and add the class to the existing `<Card>` wrappers in:
- `src/components/tenant/RentTab.tsx`, `AmenitiesTab.tsx`, `LifestyleTab.tsx`, `MaintenanceTab.tsx`
- `src/components/landlord/*` panels and `YieldTab.tsx`
- `src/components/pm/*` tabs + `finance/*` panels
- `src/components/vendor/*` tabs
- `src/components/finance/StatementOfAccount.tsx`
- `src/components/LinkInviteCard.tsx`

(Only `className` additions — no structural changes.)

## 3. Nicer tabs

Update the shadcn `TabsList` / `TabsTrigger` styling in `src/components/ui/tabs.tsx` so:
- `TabsList` becomes a pill container with a soft `var(--role-wash)` background and inner shadow.
- Active `TabsTrigger` uses a white "lifted" pill with role-colored text + soft shadow (Apple-style segmented control), instead of the current flat underline look.
- Inactive triggers use muted-foreground; hover nudges to role accent.
- Mobile-first: horizontal scroll preserved, no width changes.

## 4. Dashboard polish (small, consistent)

- `DashboardShell` `role-header`: bump padding, add a faint role-colored ring (`box-shadow: inset 0 0 0 1px color-mix(role, 15%)`) and a soft outer shadow so it reads as a banner, not a flat strip.
- KPI numbers across dashboards: apply `font-display` + role accent color so the headline metric pops.
- Add a `.surface-soft` utility (used inside cards for inner sections) — `background: var(--role-wash)`, `border-radius: var(--radius-lg)` — to break up dense card content.

## 5. Dark mode

Mirror every new token/utility under `.dark` with the existing dark-role overrides so contrast holds (cards become near-black with a faint role glow instead of white-on-dark).

---

## Files touched

- `src/styles.css` — sidebar role overrides, `card-elevated`, `card-feature`, `surface-soft` utilities, refined `role-header`, dark-mode variants.
- `src/components/ui/tabs.tsx` — restyle `TabsList` / `TabsTrigger` (className only).
- Dashboard component files listed in §2 — add `card-elevated` / `card-feature` classNames to existing `<Card>` usage. No prop/handler/query changes.
- `src/components/DashboardShell.tsx` — minor className additions on the header + title.

## Out of scope

- No JS/logic changes, no new components beyond the existing brand ones, no routing/query/auth edits, no removal of any class or prop.

## Acceptance

- Switching between tenant/owner/manager/vendor visibly retints sidebar, cards, tabs, and headers.
- Cards have visible depth (shadow + hairline + faint wash) without looking heavy.
- Active tab reads as a lifted pill in the role color.
- Light + dark mode both pass contrast at a glance.
- Zero behavior regressions.
