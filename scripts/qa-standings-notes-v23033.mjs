import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseStandingNote,standingNoteText} from '../lib/standings-notes.ts';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const form=new FormData();form.set('text_ru','  Снято 3 очка  ');form.set('text_ro',' Retrase 3 puncte ');form.set('sort_order','20');
assert.deepEqual(parseStandingNote(form),{text_ru:'Снято 3 очка',text_ro:'Retrase 3 puncte',sort_order:20});
for(const v of ['','-1','1.5','1000001','NaN']){form.set('sort_order',v);assert.equal(parseStandingNote(form),null);}
form.set('sort_order','0');form.set('text_ro','  ');assert.equal(parseStandingNote(form),null);
form.set('text_ro','x'.repeat(4001));assert.equal(parseStandingNote(form),null);
const note={id:1,competition_id:2,text_ru:'RU',text_ro:'RO',sort_order:0};assert.equal(standingNoteText(note,'ro'),'RO');assert.equal(standingNoteText(note,'ru'),'RU');
const sql=read('database/087_standings_notes.sql');assert.match(sql,/REFERENCES public\.competitions\(id\)/);assert.match(sql,/ENABLE ROW LEVEL SECURITY/);assert.match(sql,/GRANT SELECT ON public\.standings_notes TO anon, authenticated/);assert.match(sql,/FOR UPDATE TO authenticated USING .* WITH CHECK/);assert.doesNotMatch(sql,/UPDATE public\.standings\b|DELETE FROM public\.standings\b/);
const action=read('app/admin/standings/actions.ts');assert.match(action,/saveStandingNote[\s\S]*?await requireEditor\(\)/);assert.match(action,/\.delete\(\)\.eq\('id',id\)\.eq\('competition_id',competitionId\)/);assert.match(action,/\.update\(values\)\.eq\('id',id\)\.eq\('competition_id',competitionId\)/);assert.match(action,/updateTag\('fce-public-standings-notes'\)/);
const pub=read('app/standings/page.tsx');assert.match(pub,/\.eq\('competition_id',competitionId\)\.order\('sort_order'\)\.order\('id'\)/);assert.ok(pub.indexOf('<StandingsNotes notes=')>pub.indexOf('<StandingsTable entries='));
const admin=read('app/admin/standings/page.tsx');assert.ok(admin.indexOf('<StandingsNotesAdmin')>admin.indexOf('<StandingsAdminForm'));
assert.match(read('app/components/StandingsNotesAdmin.tsx'),/window\.confirm/);assert.match(read('app/components/StandingsNotes.tsx'),/if\(!notes.length\)return null/);
console.log('PASS: bilingual validation, ordering, season isolation, RLS, cache invalidation, separate CRUD and display.');
