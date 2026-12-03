# Supabase emergency egress hotfix (2026-12-03)
- Public image display uses an exact-origin, exact-public-path manifest of content-hashed local copies.
- No DB URLs, private files, avatars, originals or admin data are changed. Unknown/new URLs keep the normal direct-storage fallback.
- 98 verified public raster assets, 45,449,825 original bytes → 15,786,466 output bytes (including duplicates before content deduplication). Galleries use distinct thumbnails and full images.
- Vercel Image Optimization remains disabled. The static assets are cached by browser/CDN; this shifts public media delivery away from Supabase to the existing site's static bandwidth, which must be monitored.
- New club photos, hall photos and team raster logos are normalized before upload, without cropping, preserving transparency; SVGs are untouched.
- When a public original is removed/replaced, remove its old entry and corresponding unused public/media-cache file from the next release; the CMS still uses canonical Storage URLs. Existing deployed copies can remain cached until expires; do not mirror private assets.
- Rollback: revert this commit (no Supabase migration required).
- Verification: npm run qa:cost, npm run typecheck, node scripts/qa-public-asset-cache.mjs, npm run build.
