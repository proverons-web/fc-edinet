# FC Edineț v2.30.32 — Social card framing

- News and album Open Graph cards retain the complete source photograph inside a 568×510 frame; proportional padding replaces destructive cropping.
- Canvas remains 1200×630. Wider photo panel, safer headline sizes and margins. Removed duplicated domain text from the artwork.
- Versioned Open Graph image URLs invalidate the old layout when crawled again. Use Facebook Sharing Debugger to refresh existing URL previews.
- Share menu explicitly exposes Facebook on desktop and mobile. Facebook itself controls the published post text; the site cannot force its removal.
- No new SQL migration. All prior fixes included.
