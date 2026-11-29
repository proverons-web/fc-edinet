export type StandingNote = {id: string|number; competition_id: string|number; text_ru:string; text_ro:string; sort_order:number};
export const STANDINGS_NOTE_FIELDS = "id,competition_id,text_ru,text_ro,sort_order";
export function parseStandingNote(form:FormData) {
 const text_ru=String(form.get('text_ru')??'').trim(),text_ro=String(form.get('text_ro')??'').trim();
 const raw=String(form.get('sort_order')??'').trim(),sort_order=Number(raw);
 if(!text_ru||!text_ro||Array.from(text_ru).length>4000||Array.from(text_ro).length>4000) return null;
 if(!/^\d+$/.test(raw)||!Number.isSafeInteger(sort_order)||sort_order>1000000) return null;
 return {text_ru,text_ro,sort_order};
}
export function standingNoteText(note:StandingNote, locale:"ru"|"ro") {return locale==="ro"?note.text_ro:note.text_ru;}
