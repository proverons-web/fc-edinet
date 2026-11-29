"use client";
import {useActionState,useEffect,useState} from "react";
import {saveStandingNote,type StandingsState} from "@/app/admin/standings/actions";
import type {StandingNote} from "@/lib/standings-notes";

export default function StandingsNotesAdmin({competitionId,notes,unavailable}:{competitionId:string;notes:StandingNote[];unavailable:boolean}){
 const [adding,setAdding]=useState(false);
 return <section className="standingsNotesAdmin"><div className="standingsNotesAdminHead"><div><h2>Примечания к таблице</h2><p>Пояснения к начислению и снятию очков. Сохраняются отдельно для выбранного турнира и сезона.</p></div><button type="button" className="primaryButton" disabled={unavailable} onClick={()=>setAdding(v=>!v)}>{adding?'Закрыть':'＋ Добавить примечание'}</button></div>
 {unavailable?<p className="formError">Примечания недоступны. Выполни миграцию 087_standings_notes.sql в Supabase.</p>:<>{notes.length===0&&!adding&&<p>Пока нет примечаний.</p>}{notes.map(note=><NoteForm key={note.id} competitionId={competitionId} note={note} order={note.sort_order}/>)}{adding&&<NoteForm competitionId={competitionId} order={Math.min(1000000,Math.max(0,...notes.map(n=>n.sort_order))+10)} onSaved={()=>setAdding(false)}/>}</>}
 </section>;
}
function NoteForm({competitionId,note,order,onSaved}:{competitionId:string;note?:StandingNote;order:number;onSaved?:()=>void}){
 const [state,action,pending]=useActionState(saveStandingNote,{} as StandingsState);
 const [ru,setRu]=useState(note?.text_ru??''),[ro,setRo]=useState(note?.text_ro??''),[sort,setSort]=useState(String(order));
 useEffect(()=>{if(state.success&&!note)onSaved?.();},[state,note,onSaved]);
 return <form className="standingsNoteForm" action={action}><input type="hidden" name="competition_id" value={competitionId}/><input type="hidden" name="note_id" value={note?.id??''}/>
 <label>RU · Примечание<textarea name="text_ru" rows={4} maxLength={4000} required value={ru} onChange={e=>setRu(e.target.value)}/></label>
 <label>RO · Notă<textarea name="text_ro" rows={4} maxLength={4000} required value={ro} onChange={e=>setRo(e.target.value)}/></label>
 <div className="standingsNoteActions"><label>Порядок<input name="sort_order" type="number" min={0} max={1000000} step={1} required value={sort} onChange={e=>setSort(e.target.value)}/></label><button type="submit" name="intent" value="save" className="primaryButton" disabled={pending}>{pending?'Сохраняем…':'Сохранить примечание'}</button>{note&&<button type="submit" name="intent" value="delete" formNoValidate disabled={pending} className="standingsNoteDelete" onClick={e=>{if(!window.confirm('Удалить это примечание?'))e.preventDefault();}}>Удалить</button>}</div>
 {state.error&&<p className="formError" role="alert">{state.error}</p>}{state.success&&<p className="formSuccess" role="status">{state.success}</p>}
 </form>;
}
