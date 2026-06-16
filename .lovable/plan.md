## Apply Brand v3 to Landing Page Only

**Scope:** Visual updates limited to `src/routes/index.tsx` (landing page). No global token changes — authenticated app routes stay on current styling until you approve a sitewide rollout.

### Changes
1. **Landing page background** — set the page wrapper to `#F2F5F3` (canvas) instead of white.
2. **BrandMark on landing** — update the rendered logo/wordmark to v3:
   - Light tile background `#F2F5F3`
   - Wordmark: `dwel` + `bh` (muted) + `.io` in leaf green
   - Vendor accent (if shown) `#D97706`
3. **Approach** — apply via inline classes / local style on the landing route only. Leave `src/styles.css` semantic tokens and `BrandMark` component defaults untouched so the rest of the app is unaffected.

### After review
If you like it, next pass will:
- Promote canvas + v3 role colors into `src/styles.css` tokens
- Update `BrandMark` defaults to render `.io` everywhere
- Apply across dashboards (tenant/owner/manager/vendor/admin)
