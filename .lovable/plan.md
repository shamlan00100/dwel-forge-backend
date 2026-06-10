# Mobile UX — Phase 1 (Critical 3)

Scope: presentation only. No logic, auth, routing, RLS, or data changes.

## 1. Visible hamburger + sticky mobile topbar
File: `src/routes/_authenticated/route.tsx`
- Make the header `sticky top-0 z-40` with `pt-[env(safe-area-inset-top)]` and a `bg-background/95 backdrop-blur` so it stays reachable while scrolling.
- Enlarge `SidebarTrigger` to a 40×40 tap target with `aria-label="Open menu"` and a visible "Menu" label on mobile (icon-only from `sm:` up).
- Add a compact role/title slot on the right so users know where they are when the sidebar is closed (reads `profile.role`, no new data).

The existing `Sheet`-based mobile sidebar in `ui/sidebar.tsx` already works — this just makes its trigger discoverable and always tappable.

## 2. Tabs strips: horizontal scroll on mobile
File: `src/components/ui/tabs.tsx` (TabsList base classes)
- Change `TabsList` default from wrapping grid/flex to `flex w-full overflow-x-auto flex-nowrap snap-x scrollbar-none` on mobile, preserving current wrap/grid behavior from `sm:` upward via responsive classes.
- Each `TabsTrigger` gets `shrink-0 snap-start`.

This fixes all 5 persona dashboards (tenant, landlord, pm, vendor, admin) in one edit — no per-page changes needed.

## 3. Table overflow wrappers
Files (wrap the existing `<Table>` in `<div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">`):
- `src/components/landlord/ServiceChargesCard.tsx`
- `src/components/finance/StatementOfAccount.tsx`
- `src/components/landlord/ReceiptApprovalTab.tsx`
- `src/components/asset-register/AssetRegisterTab.tsx`
- `src/components/vendor/VendorJobsTab.tsx`

Tables become horizontally scrollable inside their card instead of forcing the whole page wider than the viewport.

## Out of scope (phase 2, later)
Dialog max-heights, form grid `sm:` prefixes, sticky bottom CTAs, DashboardShell header grid refactor — deferred until phase 1 is verified visually on mobile.

## Verification
After build, switch preview to mobile (375px), confirm:
- hamburger visible + opens sidebar Sheet
- each dashboard's tab row scrolls horizontally without wrapping
- tables scroll inside their card; page no longer has horizontal scroll
