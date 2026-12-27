import {useId,useRef,type PointerEvent} from 'react'
import data from '../../../data/reading/explore/sahara-amazon.json'
import {useLabState} from '../../lib/lab-state'
import {
  sites,labels,measures,thresholds,level,cell,value,monthAt,initial,valid,position,
  note,summary,type Measure,type Season,
} from './SaharaAmazonModel'
import './SaharaAmazon.css'

// Set the arrow width relative to the calendar cell, not the text size.
// A larger type setting must not make adjacent months run together.
function Direction({up}:{up:boolean}){
  return <svg viewBox="0 0 16 20" aria-hidden="true" focusable="false">
    <path d="M8 18V2M2 8L8 2L14 8" transform={up?undefined:'rotate(180 8 10)'}
      stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}

function Key({measure}:{measure:Measure}){
  return measure==='omega'?
    <div className="saz-key">
      <span><b data-tone="up"><Direction up/></b> 负值上升</span>
      <span><b data-tone="down"><Direction up={false}/></b> 正值下沉</span>
      <span>500 百帕，月平均</span>
    </div>:
    <div className="saz-key saz-scale">
      <span>毫米</span>
      {thresholds[measure].map((n,i)=><span key={n}><b data-tone={i}/>{n}+</span>)}
    </div>
}

function Calendar({state,onMonth}:{state:Season;onMonth:(m:number)=>void}){
  const {month,measure}=state
  const touch=useRef<{x:number;y:number}|null>(null)
  function pick(e:PointerEvent<HTMLDivElement>){
    const from=touch.current
    if(!from||!e.isPrimary)return
    if(e.type==='pointerup')touch.current=null
    const dx=Math.abs(e.clientX-from.x),dy=Math.abs(e.clientY-from.y)
    if((dy>5&&dy>dx)||(e.type==='pointermove'&&dx<5))return
    const bounds=e.currentTarget.getBoundingClientRect()
    onMonth(monthAt((e.clientX-bounds.left)/bounds.width))
  }
  return <div className="saz-calendar" aria-hidden="true"
    onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0)return
      e.currentTarget.setPointerCapture(e.pointerId)
      touch.current={x:e.clientX,y:e.clientY}
    }}
    onPointerUp={pick} onPointerMove={pick} onPointerCancel={()=>{touch.current=null}}>
    <div className="saz-months">{sites[0].rain.map((_,i)=>
      <b key={i} data-selected={i+1===month}>{i+1}</b>)}</div>
    {sites.map(site=><div key={site.id} className="saz-strip">
      <div className="saz-header">
        <strong>{site.name}</strong>
        <span><span>{month} 月</span><b>{value(measure,site[measure][month-1])}</b></span>
      </div>
      <div className="saz-row" key={measure}>
        {site[measure].map((n,i)=><span key={i} data-tone={level(measure,n)}
          data-selected={i+1===month}>{measure==='omega'?<Direction up={n<0}/>:<b>{cell(n)}</b>}</span>)}
      </div>
    </div>)}
  </div>
}

export default function SaharaAmazon(){
  const id=useId()
  const [state,set]=useLabState('sahara-amazon',initial,valid)
  const {month,measure}=state
  const choose=(next:number)=>set(old=>old.month===next?old:{...old,month:next})
  return <section className="saz-lab" aria-labelledby={id}>
    <h3 id={id}>{data.title}</h3>
    <p>{data.lead}</p>
    <div role="group" aria-label="比较哪项资料" className="saz-switch">
      {measures.map(key=><button type="button" key={key} aria-pressed={key===measure}
        onClick={()=>set({...state,measure:key})}>{labels[key]}</button>)}
    </div>
    <Key measure={measure}/>
    <Calendar state={state} onMonth={choose}/>
    <div className="saz-controls">
      <button type="button" aria-label="上个月" onClick={()=>choose(month===1?12:month-1)}>←</button>
      <input aria-label="选择月份" aria-valuetext={summary(state)} type="range" min="1" max="12" step="1"
        value={month} onChange={e=>choose(Number(e.target.value))}/>
      <button type="button" aria-label="下个月" onClick={()=>choose(month===12?1:month+1)}>→</button>
    </div>
    <div className="saz-note" role="status" aria-atomic="true">
      <span className="saz-sr">{summary(state)}。</span>
      <strong>{month} 月</strong> {note(state)}
    </div>
    <details>
      <summary>两套格点资料怎样对应？</summary>
      {data.method.map(p=><p key={p}>{p}</p>)}
      {sites.map(s=><div key={s.id} className="saz-locations">
        <strong>{s.name}</strong><span>降水格心 · {position(s.climatePoint)}</span>
        <span>大气格点 · {position(s.airPoint)}</span>
      </div>)}
      {data.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a>)}
    </details>
  </section>
}
