# Page-load audit — what's causing the flicker

Below is what I found scanning the router, root layout, auth context, the `_authenticated` shell, and the dashboard routes. Each item is something a user would actually see as a "flash", "blink", or "reload-ish" moment.

## Findings (ranked by visible impact)

### 1. Authed routes do a full-screen "Loading…" flash on every navigation
`src/routes/_authenticated/route.tsx` blocks the entire shell behind `loading || !user || !profile` and renders a centered "Loading…" string. Combined with `ssr: false` on `_authenticated`, every hop between `/tenant`, `/landlord`, `/pm` etc. unmounts the sidebar + header and re-shows the blank loader for a frame or two.

**Fix:** Keep the `SidebarProvider` + `AppSidebar` + header mounted; only swap the `<main>` body for a skeleton while `loading`. Stop hard-gating on `!profile` once we already have a cached `user`.

### 2. Auth-redirect blink (auth page briefly visible, or dashboard briefly visible before /auth)
The redirect to `/auth` / `/onboarding` happens inside `useEffect` after the component renders. For one paint the user sees the loader (or worse, a half-rendered page) before the navigation lands.

**Fix:** Move the redirect into the route's `beforeLoad` so TanStack resolves the destination before painting. Keep the `useEffect` only as a fallback for live sign-out.

### 3. Tab switches refetch and flash because `defaultPreloadStaleTime: 0`
`src/router.tsx` sets `defaultPreloadStaleTime: 0` and individual `useQuery` calls (e.g. `tenant-lease-count`, every tab's data hook) have no `staleTime`. Radix `TabsContent` unmounts the inactive panel, so switching back triggers a fresh fetch + "Loading…" each time.

**Fix:**
- Raise `QueryClient` defaults: `staleTime: 30_000`, `gcTime: 5 * 60_000`, `refetchOnWindowFocus: false`.
- Raise router `defaultPreloadStaleTime` to ~10s so hover-preloaded data is reused on click.
- Keep `placeholderData: keepPreviousData` on lists that paginate/filter so the table doesn't blank between fetches.

### 4. Auth state change triggers a global invalidate on every `USER_UPDATED`
`src/routes/__root.tsx` calls `router.invalidate()` + `queryClient.invalidateQueries()` on `SIGNED_IN`, `SIGNED_OUT`, **and `USER_UPDATED`**. `USER_UPDATED` fires on metadata changes (e.g. profile edits) and nukes every cached query → visible reload across the app.

**Fix:** Drop `USER_UPDATED` from the invalidation set (or scope it to just the profile query). Keep `router.invalidate()` only on `SIGNED_IN` / `SIGNED_OUT`.

### 5. AuthProvider re-renders the whole tree mid-bootstrap
`AuthProvider` calls `setUser` immediately, then defers `loadProfile` via `setTimeout`, then flips `loading` to false. The consumer (`_authenticated`) needs `user && profile` to render → an extra paint between "have user, no profile" and "ready".

**Fix:** Set `loading=false` only after both the initial session check **and** the first `loadProfile` settle. Single state transition → no intermediate paint.

### 6. Header `backdrop-blur` on sticky bar (perf hit on scroll)
`src/routes/_authenticated/route.tsx` uses `bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/75` on the sticky `<header>`. `backdrop-blur` re-samples the page each frame; on lower-end mobile this surfaces as jank when scrolling long lists.

**Fix:** Drop `backdrop-blur`, use a solid `bg-background` with a subtle bottom border. (Matches the stack-overflow guidance flagged in our context.)

### 7. Google Fonts loaded as a render-blocking stylesheet
`__root.tsx` injects the DM Serif / DM Sans / Outfit / Geist Mono / Cairo bundle in one `<link rel="stylesheet">`. First paint waits on the CSS, then swaps fonts → FOUT.

**Fix:** Add `rel="preload" as="style"` for the Google CSS, keep the stylesheet link, and preconnect is already there. Optional: drop unused weights (we ship 5 families × multiple weights).

### 8. Landing page has no `loader` / preload for the home route
`/` (`src/routes/index.tsx`) is fine on its own, but the route doesn't preload `/auth` or `/tenant`. When a logged-in user clicks "Open app" from the landing, they hit findings 1 + 2 immediately.

**Fix:** Add `<Link preload="intent">` semantics (already default in TanStack); ensure the landing CTAs use `<Link>` not `<a href>` so the destination route's chunk is fetched on hover.

### 9. Routes never set `pendingComponent` — every transition shows the full-screen loader
Without `pendingComponent`, the router shows the last route's UI until the new one is ready, but when combined with `_authenticated`'s full-screen gate (#1) it ends up as a blank flash.

**Fix:** Add a layout-level `pendingComponent` on `_authenticated` that renders the shell + a content skeleton, so navigations feel instant.

## Out of scope for this plan
- Restructuring per-tab data hooks (will follow once defaults above land).
- Replacing the Google Fonts CDN with self-hosted fonts.
- Authenticated page redesigns (we agreed v3 rebrand is landing-only for now).
- Server-side auth / SSR for `_authenticated` (`ssr:false` is intentional today).

## Proposed change set (one PR's worth)

| # | File | Change |
|---|------|--------|
| 1 | `src/routes/_authenticated/route.tsx` | Keep sidebar+header mounted; swap only `<main>` for skeleton; drop `backdrop-blur` |
| 2 | `src/routes/_authenticated/route.tsx` | Move redirect into `beforeLoad` (auth + onboarding) |
| 3 | `src/router.tsx` | `QueryClient` defaults: `staleTime: 30_000`, `gcTime: 300_000`, `refetchOnWindowFocus: false`; `defaultPreloadStaleTime: 10_000` |
| 4 | `src/routes/__root.tsx` | Drop `USER_UPDATED` from invalidation; only `SIGNED_IN`/`SIGNED_OUT` |
| 5 | `src/lib/auth-context.tsx` | Flip `loading=false` only after first profile load resolves (one transition) |
| 6 | `src/routes/__root.tsx` | Add `rel="preload" as="style"` for fonts CSS |
| 7 | `src/routes/_authenticated/route.tsx` | Add `pendingComponent` rendering shell + skeleton |

No backend, schema, or business-logic changes. Strictly client perf + render-stability.

Want me to proceed with all 7, or trim the list?
