# Plan

Three focused changes, all UI-layer. No business logic, no backend.

## 1. Animate the v3 bloom orbs (landing page only)

Today the orange/green/blue/violet blooms sit static in `.hero`, `.section`, and `.section-cta`. Make them drift across the whole viewport with a calm, coordinated rhythm — never confined to a single section.

- Lift the bloom layer out of each section into one fixed full-viewport layer (`.bloom-stage`) injected once at the top of `LANDING_HTML`, `position: fixed; inset: 0; pointer-events: none; z-index: 0;` behind content. Remove the per-section inline bloom divs that currently re-anchor to each section box.
- Place 4 orbs: emerald (#10B981), sky (#0EA5E9), amber (#D97706), violet (#7C3AED). Each gets a long-period CSS keyframe (`drift-a`…`drift-d`, 38–55s, `ease-in-out`, infinite, alternate) translating along distinct elliptical paths spanning the full viewport (top↔bottom + slight horizontal sway), plus a subtle scale breath (0.95↔1.08).
- "Bounce off each other" moment: orchestrate two orbs (emerald + sky) so their paths cross near the centre every ~22s, then briefly pulse opacity (+15%) and ease apart — implemented purely with offset keyframe timing, no JS physics. Reads as a quiet "handshake" then back to their orbit.
- Respect `prefers-reduced-motion: reduce` → freeze orbs in their start position.
- Mobile (`max-width: 768px`): keep all 4 orbs (user explicitly wants them) but reduce blur radius and cap translate amplitude to ~60% so they don't whip across small screens. Keep `pointer-events: none` so they never block taps.
- Remove the per-section bloom `<div>`s now that the global stage covers everything; keep the hero SVG concentric rings as-is.

## 2. Nav logo: use v3 dark mark in dark mode

The top nav currently renders the wordmark `d wel bh` as text. In dark mode the user wants the attached v3 mark visible instead of staying "light".

- Upload `dwel_mark_v3_primary.png` via `lovable-assets` → `src/assets/dwel-mark-v3.png.asset.json`.
- Replace the `<a class="nav-logo">` text content with two layers:
  - `<img class="nav-mark nav-mark-light" …>` — current text wordmark (keep as-is, shown only when `[data-theme="light"]`).
  - `<img class="nav-mark nav-mark-dark" src={dwelMarkV3.url}>` — 28px square rounded mark, shown only when `[data-theme="dark"]`.
- Add CSS to toggle visibility via `[data-theme]` selectors. Same swap applied to the mobile drawer header logo.
- Footer logo: leave as-is (wordmark works on both themes there).

## 3. Persistent, role-aware "Install App" button

Today the browser's `beforeinstallprompt` fires once; if dismissed the user loses it. Make a stable in-app entry point.

- Add `src/lib/pwa-install.ts`: a tiny module that
  - listens once for `beforeinstallprompt`, stores the event on `window`, and exposes `getDeferredPrompt()` + `subscribe(cb)`.
  - exposes `isStandalone()` (checks `display-mode: standalone` + iOS `navigator.standalone`).
  - exposes `isIOS()` for the fallback path (iOS Safari never fires the event; needs "Add to Home Screen" instructions).
- Add `src/components/InstallAppButton.tsx`:
  - Subscribes to the module above; renders nothing when already installed.
  - When a deferred prompt exists → button "Install app" that calls `prompt()`.
  - On iOS (no event, not standalone) → button opens a small dialog with the Share → Add to Home Screen steps.
  - On other browsers with no prompt yet → still render the button; clicking shows a "Open this site in Chrome/Edge on your phone to install" hint. This guarantees the button never disappears once the user is signed in, fixing the "I lost the chance" problem.
- Mount it in `DashboardShell` header `actions` slot — appears top-right on every authenticated page (tenant / owner / manager / vendor / admin). Already signed-in scope is guaranteed because `DashboardShell` only renders inside `_authenticated/*`.
- Role-aware icon: the manifest's installed icon is fixed at install time (OS caches it), so we can't truly swap the home-screen icon per role after install. What we *can* do — and what this plan does — is set the manifest `icons` and `apple-touch-icon` link tag dynamically *before* the install prompt fires, based on `useAuth().role`:
  - Generate 4 role variants of the 192/512 icons from the existing `BrandMark` SVG into `public/icon-{tenant,owner,manager,vendor}-{192,512}.png` (build-time, via the existing PIL script pattern).
  - In `DashboardShell`, when role changes, swap the `<link rel="apple-touch-icon">` href and the `<link rel="manifest">` to `/manifest-{role}.webmanifest` (4 small manifest files, each pointing at its role icons, theme_color tweaked per role).
  - Document in the install dialog copy: "Installs with your {Tenant|Owner|Manager|Vendor} icon."

## Out of scope

- `src/styles.css`, authenticated page bodies, sidebar nav, i18n strings, backend, animations on already-installed app icon (OS-cached), `BrandMark` component internals.

## Files touched

- `src/routes/index.tsx` — bloom stage refactor + keyframes, nav logo swap markup.
- `src/assets/dwel-mark-v3.png.asset.json` — new (via `lovable-assets`).
- `src/lib/pwa-install.ts` — new.
- `src/components/InstallAppButton.tsx` — new.
- `src/components/DashboardShell.tsx` — mount InstallAppButton in `actions`, swap manifest/apple-touch-icon link tags on role change.
- `public/manifest-{tenant,owner,manager,vendor}.webmanifest` + `public/icon-{role}-{192,512}.png` — new, generated.
- `src/routes/__root.tsx` — keep default manifest; no other changes.
