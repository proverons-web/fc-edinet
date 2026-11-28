# FC Edineț v2.30.31 — News hyperlinks

- Link controls for full text in RU and RO: insert, edit, remove, select the displayed label and address.
- Selecting the label before an existing `: https://…` automatically fills the URL and replaces the redundant visible address on Apply.
- Plain URLs are automatically clickable; named links display only their label in the published article and local preview. Internal FC Edineț links open in the same tab; external HTTP(S) links open in a new tab with safe rel attributes.
- Plain-text storage with a restricted named-link syntax; no HTML injection or new SQL migration.
- Auto-translation preserves exact named destinations and falls back to the manual translation if it changes them. Editing an RO link enables the existing manual RO lock.
- Includes all v2.30.30 fixes.
