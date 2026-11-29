# FC Edineț v2.30.33 — Bilingual standings notes

- Separate RU/RO notes under the full tournament table, in a compact readable font. Multiple notes per competition, sorted by sort_order then ID.
- Admin/editor can add, edit, reorder and delete notes in the existing standings editor independently from team statistics.
- Notes are scoped to a competition record (the season edition). No changes to standings or automatic points calculations.
- New migration `database/087_standings_notes.sql`: dedicated table, foreign key, ordering index, explicit permissions and editor/admin RLS. Apply in Supabase SQL Editor before deployment.
- Old tables remain visible even if the migration has not yet been run; the admin notes panel reports the missing migration.
