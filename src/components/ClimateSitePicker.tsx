import {useState} from 'react'
import {Search} from 'lucide-react'
import type {ClimatePlace} from '../types'

export function ClimateSitePicker({places,name,choose}:{places:ClimatePlace[];name:(p:ClimatePlace)=>string;choose:(p:ClimatePlace,slot:'A'|'B')=>void}){
  const [term,setTerm]=useState('')
  const query=term.trim().toLowerCase()
  const matches=query?places.filter(p=>name(p).includes(query)||p.id.slice('climate-place-'.length).includes(query)):[]
  return <details className="cr-finder" onToggle={e=>{if(!e.currentTarget.open)setTerm('')}}>
    <summary><Search size={15} aria-hidden="true"/>按名称查找地点</summary>
    <div>
      <input type="search" placeholder={'搜索 '+places.length+' 处地点'} aria-label="查找气候地点" value={term}
        onChange={event=>setTerm(event.currentTarget.value)}
        onKeyDown={event=>{
          if(event.key==='Escape'&&!term){
            const panel=event.currentTarget.closest('details')!
            panel.open=false
            panel.querySelector('summary')?.focus()
          }
        }}/>
      <small role="status">{query&&(matches.length?('找到 '+matches.length+' 处'+(matches.length>10?'，先列出前 10 处':'')):'没有匹配的地点，试试只输入地名中的一两个字。')}</small>
      {matches.slice(0,10).map(p=><div key={p.id} className="cr-match">
        <span>{name(p)}</span>
        {(['A','B'] as const).map(slot=><button key={slot} aria-label={'将'+name(p)+'设为地点 '+slot} onClick={e=>{
          const panel=e.currentTarget.closest('details')!
          choose(p,slot)
          panel.open=false
          panel.querySelector('summary')?.focus()
        }}>设为 {slot}</button>)}
      </div>)}
    </div>
  </details>
}
