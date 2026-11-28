"use client";

import {useRef,useState} from "react";
import {adjacentNewsLink,findSelectedNewsLink,formatNewsLink} from "@/lib/news-links";

type Props={id:string;name:string;value:string;onChange:(value:string)=>void;rows:number;placeholder?:string;required?:boolean;onLinkChange?:()=>void};
export default function NewsLinkEditor({id,name,value,onChange,rows,placeholder,required,onLinkChange}:Props){
 const area=useRef<HTMLTextAreaElement>(null);
 const [draft,setDraft]=useState<{start:number;end:number;label:string;href:string;existing:boolean}|null>(null);
 const [error,setError]=useState("");
 function open(){
  const el=area.current;if(!el)return;
  const start=el.selectionStart,end=el.selectionEnd,existing=findSelectedNewsLink(value,start,end);
  const adjacent=adjacentNewsLink(value,start,end);
  setDraft(existing?{...existing,existing:true}:adjacent?{...adjacent,existing:false}:{start,end,label:value.slice(start,end),href:"",existing:false});setError("");
 }
 function replace(text:string){
  if(!draft)return;const start=draft.start;onChange(value.slice(0,start)+text+value.slice(draft.end));onLinkChange?.();setDraft(null);setError("");
  requestAnimationFrame(()=>{area.current?.focus();area.current?.setSelectionRange(start,start+text.length);});
 }
 return <div className="newsLinkEditor">
  <div className="newsLinkToolbar"><button type="button" onMouseDown={e=>e.preventDefault()} onClick={open}>🔗 Вставить / изменить ссылку</button><small>Выдели слово или поставь курсор внутри существующей ссылки.</small></div>
  <textarea ref={area} id={id} name={name} rows={rows} value={value} onChange={e=>{onChange(e.target.value);setDraft(null);}} placeholder={placeholder} required={required}/>
  {draft&&<div className="newsLinkDialog" role="group" aria-label="Редактор ссылки">
   <label>Текст ссылки<input value={draft.label} onChange={e=>setDraft({...draft,label:e.target.value})} placeholder="aici"/></label>
   <label>Адрес<input value={draft.href} onChange={e=>setDraft({...draft,href:e.target.value})} placeholder="https://… или /matches/7" inputMode="url"/></label>
   {error&&<p role="alert">{error}</p>}
   <div><button type="button" onClick={()=>{const text=formatNewsLink(draft.label,draft.href);if(!text){setError("Укажи текст и корректный адрес HTTP(S) или внутренний путь.");return;}replace(text);}}>Применить</button>
   {draft.existing&&<button type="button" onClick={()=>replace(draft.label)}>Удалить ссылку</button>}
   <button type="button" onClick={()=>setDraft(null)}>Отмена</button></div>
  </div>}
 </div>;
}
