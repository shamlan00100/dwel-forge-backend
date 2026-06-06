# Role-Tinted Dashboards & Brand Logo System

Visual-only changes. No logic, routing, queries, or props change.

## 1. Centralize the brand mark (logo + app icon)

Create `src/components/brand/BrandMark.tsx` — single source of truth for the SVG icon mark from the brand guidelines.

```tsx
<BrandMark role="tenant" | "owner" | "manager" | "vendor" | "neutral" size={20|24|32|40|56} withWordmark?: boolean />
```

- Renders the exact SVG (container rect + stem + bowl) per guidelines.
- Per-role stem/bowl/container fill tokens:
  - tenant → sky (`--tenant`, `--tenant-stem`, `--tenant-bg`)
  - owner → emerald (`--owner`, …)
  - manager → violet (`--manager`, …)
  - vendor → amber (`--vendor`, …)
  - neutral → slate/emerald (default for auth, marketing)
- Wordmark `dwel.io` in Outfit 700 + 200 `.io`, identical across the app.
- Add `src/components/brand/AppIcon.tsx` — the square favicon-style version (rounded container, no wordmark) used in sidebar header + PWA tile.

Update consumers (markup only, no behavior change):
- `src/components/AppSidebar.tsx` — replace the inline `d` square + wordmark with `<AppIcon role={role} />` + `<BrandMark withWordmark />`.
- `src/routes/index.tsx` — swap the hand-inlined SVGs already in nav/footer for `<BrandMark role="…" />` so future edits stay consistent.
- `src/routes/auth.tsx` and `src/routes/onboarding.tsx` — use neutral `<BrandMark withWordmark />` in the header.
- Replace `public/favicon.ico` reference / manifest to use the new app icon SVG.

## 2. Role theming layer

In `src/styles.css`, add a `.role-*` scope that re-points the shadcn accent + ring + chart-1 tokens to that role's color, plus a soft wash background:

```css
.role-tenant   { --accent: var(--tenant);   --ring: var(--tenant);   --chart-1: var(--tenant);   --role-wash: var(--tenant-bg); }
.role-owner    { --accent: var(--owner);    --ring: var(--owner);    --chart-1: var(--owner);    --role-wash: var(--owner-bg); }
.role-manager  { --accent: var(--manager);  --ring: var(--manager);  --chart-1: var(--manager);  --role-wash: var(--manager-bg); }
.role-vendor   { --accent: var(--vendor);   --ring: var(--vendor);   --chart-1: var(--vendor);   --role-wash: var(--vendor-bg); }
```

Also add utilities: `.role-header` (gradient strip using `--role-wash` → transparent), `.role-tab-active` (active TabsTrigger uses `--accent`), `.role-chip`.

## 3. Apply role scope per dashboard

Wrap each authenticated dashboard root in the role class. Pure className change.

| Route file | Wrapper class |
|---|---|
| `src/routes/_authenticated/tenant.tsx` | `role-tenant` |
| `src/routes/_authenticated/landlord.tsx` | `role-owner` |
| `src/routes/_authenticated/pm.tsx` | `role-manager` |
| `src/routes/_authenticated/vendor.tsx` | `role-vendor` |
| `src/routes/_authenticated/admin.tsx` | neutral (no class) |

Update `src/components/DashboardShell.tsx` to render a `.role-header` strip behind the title row so each dashboard gets the colored wash + matching role mark on the left.

## 4. Sidebar tinting

`src/components/AppSidebar.tsx`:
- Header uses `<AppIcon role={role} />` (tinted container per current role).
- Role label chip uses `--accent` (now role-scoped via the parent wrapper).
- Active menu item underline / background uses `--accent`.

## 5. Tabs + accents

`src/components/ui/tabs.tsx` already reads `--ring`/`--primary` — no edit needed once the role scope re-maps tokens. Verify `data-state=active` underline picks up `--accent`.

## Out of scope

- No JS, route, query, or prop changes.
- No new dependencies.
- Admin stays neutral slate/emerald.
- Landing page palette unchanged (already redesigned).

## Files touched

New:
- `src/components/brand/BrandMark.tsx`
- `src/components/brand/AppIcon.tsx`

Edited (markup/CSS only):
- `src/styles.css` (role scopes + utilities)
- `src/components/AppSidebar.tsx`
- `src/components/DashboardShell.tsx`
- `src/routes/_authenticated/{tenant,landlord,pm,vendor}.tsx` (wrapper class)
- `src/routes/index.tsx`, `src/routes/auth.tsx`, `src/routes/onboarding.tsx` (use BrandMark)
- favicon / manifest reference
