import {standingNoteText,type StandingNote} from "@/lib/standings-notes";
export default function StandingsNotes({notes,locale}:{notes:StandingNote[];locale:"ru"|"ro"}){
 if(!notes.length)return null;
 return <aside className="standingsNotes" aria-label={locale==='ro'?'Note':'Примечания'}><strong>{locale==='ro'?'Note':'Примечания'}</strong>{notes.length===1?<p>{standingNoteText(notes[0],locale)}</p>:<ol>{notes.map(note=><li key={note.id}>{standingNoteText(note,locale)}</li>)}</ol>}</aside>;
}
