import {useState} from 'react'

export default function PlaceNote({note,onSave}:{note:string;onSave:(text:string)=>void}){
  const [draft,setDraft]=useState<string|null>(null)
  const [saved,setSaved]=useState(false)
  return <details className="place-note"><summary>{note?'我的地点笔记':'添加地点笔记'}</summary>
    <form onSubmit={event=>{event.preventDefault();onSave((draft??note).trim());setDraft(null);setSaved(true)}}>
      <label>地点笔记<textarea maxLength={4000} rows={3} value={draft??note}
        onChange={event=>{setDraft(event.target.value);setSaved(false)}}/></label>
      <button className="secondary-button" disabled={draft===null}>保存笔记</button>
      {saved&&<small role="status">笔记已保存</small>}
    </form></details>
}
