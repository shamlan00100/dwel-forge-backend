## Full v3 Brand Rebrand — Landing Page

Scoped to `src/routes/index.tsx` only. No global tokens, no other routes touched.

### 1. Foundation tokens (LANDING_STYLE `:root`)
- `--bg: #F2F5F3` (canvas)
- `--bg-2: #E9EEEB` (canvas-2)
- `--bg-3: #DDE4DF`
- `--surface: #F2F5F3`
- `--surface-2: #E9EEEB`
- `--text: #0F2419` (charcoal, green-tinted)
- `--text-2: #2A3D33`
- `--text-muted: #5A6B62`
- Retire `--gold*` aliases → repoint to leaf green (already partially done)
- Add `--charcoal: #0F2419`, `--leaf: #10b981`, `--leaf-deep: #064e3b`
- Vendor accent token: `--vendor: #D97706`

### 2. Section accents
- Hero: keep canvas bg, brighten radial gradients slightly for contrast on green-white
- `.section-alt`: `--bg-2` (visible band separation)
- `.section-emerald`: deepen from `#064e3b` → keep emerald but layer with `--charcoal` accents
- Nav stuck bg: `rgba(242,245,243,.92)` + leaf-tinted border
- Trust logos: chip on `--bg-2`, leaf-green hover border

### 3. Role-tinted feature cards
Wherever feature/audience cards render (audiences section, feature grid):
- Tenant cards: stem `#E0F2FE`, accent `#0ea5e9`
- Owner cards: stem `#FDFBF7`, accent `#064e3b`
- Manager cards: stem `#EDE9FE`, accent `#7c3aed`
- Vendor cards: stem `#FEF9EE`, accent `#D97706` (was `#f59e0b`)

### 4. CTA buttons
- `.btn-primary`: bg `--charcoal` (was slate `#0f172a`), keep canvas text
- Dark-mode primary: keep leaf green
- `.nav-cta-solid`: same charcoal treatment

### 5. BrandMark tiles inline in landing
- Nav logo SVG: container `#F2F5F3` (done), stroke stays leaf
- Footer logo SVG: container stays dark `#031210` (v3 dark container)
- Any other inline brand SVGs in feature sections: update to v3 role palette

### Out of scope
- `src/styles.css` global tokens — untouched
- `BrandMark` component defaults — untouched
- Authenticated dashboards (tenant/owner/manager/vendor/admin) — untouched
- Tarabut/Stripe payment work — separate task
