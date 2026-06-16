# Add v3 "triad bloom" background motif to the landing (resumed)

Previous turn was interrupted right after I located the insertion points — **no files were modified**. Re-issuing the same plan unchanged.

The v3 brand guidelines (`dwel_brand_v3.html`) introduce a signature background effect we haven't shipped yet: the **triad bloom motif** — large, soft, role-colored circles positioned absolutely behind content, plus thin ring outlines, that give every section atmospheric depth without competing with the copy.

The current landing only has emerald radial gradients in the hero. Audience, features, pricing, and the closing CTA sit on flat `--bg` and feel dry compared to the brand doc.

## What the brand v3 doc actually specifies

```css
.bloom       { position: absolute; border-radius: 50%; pointer-events: none; z-index: 0; }
.bloom.fill  { opacity: .08; }
.bloom.ring  { background: none; border: 1.5px solid currentColor; opacity: .22; }
.closing-bloom { position: absolute; border-radius: 50%; opacity: .13; z-index: 1; }
```

Colors come from the four role tokens (no gold):
Tenant `#0EA5E9` · Manager `#7C3AED` · Owner `#10B981` · Vendor `#D97706` · plus Deep Emerald `#064E3B` for grounding.

## Scope

Landing page only (`src/routes/index.tsx`). No global token or `styles.css` changes, no authed dashboards.

## Insertion points (verified from grep)

- `LANDING_STYLE` literal at line 17 → bloom CSS.
- Hero `<section class="hero" id="top">` at line 1291 → 3 fill blooms + 1 ring.
- Features section at line 1481 → 1 amber vendor bloom.
- Audience section at line 1578 → 3 role-tinted blooms behind the card row.
- Final `.section-cta` at line 1735 → 3-bloom closing cluster.

## Changes

### 1. Bloom utility classes (in `LANDING_STYLE`)
```css
.bloom { position: absolute; border-radius: 9999px; pointer-events: none; z-index: 0; filter: blur(40px); }
.bloom-fill { opacity: .10; }
.bloom-ring { background: none !important; border: 1.5px solid currentColor; opacity: .22; filter: none; }
.bloom-soft { opacity: .06; filter: blur(60px); }
.section { position: relative; overflow: hidden; }
.hero-inner, .section > .container { position: relative; z-index: 1; }
```

`blur(40px)` turns "circles on a page" into "atmospheric glow". The brand doc skips blur because it renders print-style — on a live site we need it.

### 2. Hero — true role triad
Replace the emerald-only `.hero::before` gradient stack with real bloom nodes:
- owner emerald, 420px, top:-140px right:-100px
- tenant sky, 320px, top:220px left:-80px
- manager violet, 280px, bottom:-120px right:18%
- leaf ring outline, 180px, top:60% left:8%

### 3. Audience — bloom per role card
Three soft blooms bleeding off the section's top edge, color-matched to the cards (manager / owner / tenant).

### 4. Features — vendor amber moment
One amber `bloom-soft` so all four roles appear at least once.

### 5. Closing CTA — bloom cluster
Mirror the brand doc closing page: 3 overlapping blooms (manager / tenant / owner) behind the final CTA.

### 6. Perf + a11y
- All bloom divs `aria-hidden="true"`.
- `filter: blur()` not `backdrop-filter` (no per-frame re-sampling).
- Max 4 blurred layers per section.

## Out of scope
- Global tokens / `styles.css`.
- Authed pages, auth screen, onboarding.
- Animating the blooms.
- BrandMark / logo SVG changes.

## Files touched
- `src/routes/index.tsx` only.
