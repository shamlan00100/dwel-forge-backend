# Landing page modernization + bug fixes

All work stays in `src/routes/index.tsx` (the landing is a self-contained `LANDING_STYLE` + `LANDING_HTML` + `Landing()` effect). App functionality (auth CTAs, drawer, sticky nav, scroll reveal, PWA, routing) is preserved.

## 1. Dark mode = default, light toggle kept

- In `Landing()` effect, set `data-theme` to `localStorage.getItem("dwel-theme") ?? "dark"` on first paint instead of leaving it unset.
- Add a tiny pre-hydration inline script in `__root.tsx` `<head>` that reads the same key and sets `data-theme="dark"` (or saved value) before CSS paints, so there's no light-mode flash and the toggle isn't visually "stuck off".
- Toggle wiring (`#themeToggle`, `#themeToggleMobile`) already exists — verify both fire after the markup is injected (re-attach inside a `requestAnimationFrame` to guarantee the nodes exist post-`dangerouslySetInnerHTML`).
- Update the toggle pill so the "on" state reflects dark (currently the knob slides on dark — keep, but flip the default visual).

## 2. Fix "click sidebar link → empty section / page stalls"

- The mobile drawer links (`#solution`, `#features`, `#audience`, `#pricing`) all resolve to real sections, but on mobile the hero's heavy SVG + 4 blooms + scroll-reveal cause jank and the target lands behind the sticky nav.
- Add `scroll-margin-top: 72px` to `.section, .hero` so anchors land below the sticky nav.
- Add `closeDrawer()` to drawer-link click before the browser scrolls (currently only attached to `.drawer-link`, confirm class is present on every `<li><a>` inside `#navDrawer` — three of four are missing the class).
- Reduce hero SVG cost on mobile (`@media (max-width: 768px)`): hide `.hero-bg-svg`, keep only one bloom, drop `.h-dot` animations.
- Replace the 400ms reveal fallback with `IntersectionObserver` + immediate `.in` for any element already above the fold, so sections aren't blank when jumped to.

## 3. Editorial redesign (Instagram-post inspiration)

Adopt the v3 visual language from the attached IG posts and brand v3:

- **Type**: load `DM Serif Display` (already in use) + `Geist Mono` for kickers. Headlines use serif with italic role-colored accent (`<em>` in --tenant/--owner/--manager/--vendor).
- **Per-role section backgrounds**: switch `#audience` from one block into 4 stacked role panels using the IG post recipe — dark role bg (`--tenant-bg`/`--owner-bg`/`--manager-bg`/`--vendor-bg`), two radial bloom gradients (`g1`/`g2`), one faint ring, a mono kicker with leading dash, a 56–72px serif headline with one italic role-colored word, a single sub-line, and one role-colored CTA. Cuts the current dense card grid down to four hero statements.
- **Hero**: trim copy to one headline + one sub + two CTAs. Replace the multi-paragraph value props with a single 3-line manifesto.
- **Solution / Features**: collapse from long bulleted lists into a "split editorial" pattern — left: serif headline + 1 sentence; right: a compact panel (the current feature viewer is OK, just shorten labels + remove duplicate descriptions).
- **Closing CTA**: keep the triad bloom cluster, swap copy to a single serif line + one button.
- Net effect: page goes from ~text-dense to ~40–50% less body copy, with the bold serif/italic editorial voice matching the IG posts.

## 4. Out of scope

- `src/styles.css`, authenticated routes/sidebar, business logic, i18n, backend.
- Pitch-deck content (referenced only for tone).
- No new dependencies; fonts already loaded via Google Fonts link in `__root.tsx`.

## Files touched

- `src/routes/index.tsx` — `LANDING_STYLE` (dark default vars, mobile perf media query, per-role panel styles, scroll-margin), `LANDING_HTML` (trimmed hero, rewritten audience as 4 role panels, shorter features/solution, drawer-link class on all items), `Landing()` effect (default-dark, RAF re-attach, reveal fix).
- `src/routes/__root.tsx` — one inline pre-hydration theme script in `<head>`.
