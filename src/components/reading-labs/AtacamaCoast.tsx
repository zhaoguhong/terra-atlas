import {useId,useRef,type PointerEvent,type Ref} from 'react'
import data from '../../../data/reading/explore/atacama-coast.json'
import {useLabState} from '../../lib/lab-state'
import {
  rows,initial,valid,samples,width,cells,indexAt,elevations,description,mm,rainY,
  type Sample,type Section,
} from './AtacamaCoastModel'
import './AtacamaCoast.css'

const coordinates=(s:Sample)=>'西经 '+s.lon+'°'

function SectionPlot({row,cell,select,slider}:{
  row:Section;cell:number;select:(i:number)=>void;slider:Ref<HTMLInputElement>
}){
  const id=useId()
  const touching=useRef<{x:number;y:number}|null>(null)
  function drag(e:PointerEvent<HTMLDivElement>){
    const start=touching.current
    if(!e.isPrimary||!start)return
    if(e.type==='pointerup')touching.current=null
    const dx=Math.abs(e.clientX-start.x),dy=Math.abs(e.clientY-start.y)
    if(dy>5&&dy>dx||e.type==='pointermove'&&dx<5)return
    const box=e.currentTarget.getBoundingClientRect()
    select(indexAt((e.clientX-box.left)/box.width))
  }
  return <div className="ata-figure">
    <div className="ata-orientation">
      <span>西 · 太平洋</span><b>南纬 {row.latitude}°</b><span>东 · 内陆</span>
    </div>
    <div className="ata-plot" aria-hidden="true">
      <div className="ata-axis">
        <span>5000 米</span><span>0</span><span>−3000</span>
        <span>1200</span><span>600</span><span>0</span>
      </div>
      <div className="ata-panel"
        onPointerDown={e=>{
          if(e.isPrimary&&e.button===0){
            touching.current={x:e.clientX,y:e.clientY}
            e.currentTarget.setPointerCapture(e.pointerId)
          }
        }}
        onPointerMove={drag} onPointerUp={drag}
        onPointerCancel={()=>{touching.current=null}}>
        <svg viewBox={'0 0 '+width+' 224'} preserveAspectRatio="none">
          <defs>
            <linearGradient id={id+'-earth'} x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--ata-rock)"/>
              <stop offset="100%" stopColor="var(--ata-sand)"/>
            </linearGradient>
            <pattern id={id+'-gap'} width="8" height="8" patternUnits="userSpaceOnUse">
              <path d="M0 8 8 0" stroke="var(--ink-muted)" opacity=".34" strokeWidth="1.75"/>
            </pattern>
          </defs>
          <rect y="55" width={width} height="55" fill="var(--ata-water)"/>
          <path d={row.line+'V110H.5Z'} fill={'url(#'+id+'-earth)'}/>
          <path d={row.line} stroke="var(--ata-edge)" strokeWidth="1.5" fill="none"/>
          <path d="M0 55H390" stroke="var(--ata-edge)" strokeWidth=".8"/>
          <path d="M0 5H390M0 85H390M0 118H390M0 168H390M0 218H390" stroke="var(--ink-muted)"
            strokeWidth=".75" strokeDasharray="4 4" opacity=".65"/>
          {row.cells.map(({index,rain})=>{
            const x=index*samples
            return <g key={index} transform={'translate('+x+' 0)'}>
              {rain?<g>
                <rect x="4" width="22" y={rainY(rain.year)} height={rain.year/12} fill="var(--ata-rain)"/>
                <rect x="4" width="22" y={rainY(rain.summer)} height={rain.summer/12} fill="var(--ata-summer)"/>
              </g>:<rect x="4" y="118" width="22" height="100" fill={'url(#'+id+'-gap)'}/>}
            </g>
          })}
          <rect x={cell*samples+1.5} width={samples-3} y="1.5" height="220"
            stroke="var(--ata-mark)" strokeWidth="2.5" fill="var(--ata-mark)" fillOpacity=".09" rx="3"/>
        </svg>
      </div>
    </div>
    <div className="ata-key">
      <span>年降水（毫米）</span><span>夏季</span><span>其余月份</span><span>无资料</span>
    </div>
    <div className="ata-navigation">
      <button aria-label="向西一格" disabled={cell===0} onClick={()=>select(cell-1)}>←</button>
      <input ref={slider} type="range" min="0" max={cells-1} value={cell} step="1"
        aria-label="沿剖面从西往东选格"
        aria-valuetext={'南纬 '+row.latitude+'°，'+description(row.cells[cell])}
        onChange={e=>select(Number(e.target.value))}/>
      <button aria-label="向东一格" disabled={cell===cells-1} onClick={()=>select(cell+1)}>→</button>
    </div>
  </div>
}

function Readout({row,point,home}:{row:Section;point:Sample;home:(keyboard:boolean)=>void}){
  const {rain}=point
  const {station}=row
  const atStation=point.index===row.stationIndex
  return <div className="ata-result">
    <div role="status" aria-atomic="true">
      <strong>{coordinates(point)}</strong>
      <div>沿线高程 {elevations(point)}</div>
      {rain?<div className="ata-values">
        <div>年降水 <b>约 {mm(rain.year)}</b></div>
        <div>夏季（12—2 月）<b>约 {mm(rain.summer)}</b></div>
        <div>冬季（6—8 月）<b>约 {mm(rain.winter)}</b></div>
        <div className="ata-share">夏季占全年 <b>{rain.share}%</b></div>
      </div>:<p>这个格子有高程数据，缺少降水估计。图上的斜纹表示资料空缺。</p>}
      {atStation&&<div className="ata-station">同格的{station.name}机场站，年降水实测常年值为 <b>{station.annual} 毫米</b>。</div>}
    </div>
    {!atStation&&<button onClick={e=>home(!e.detail)}>回到{station.name}机场站所在格</button>}
  </div>
}

export default function AtacamaCoast(){
  const id=useId()
  const slider=useRef<HTMLInputElement>(null)
  const [state,set]=useLabState('atacama-coast',initial,valid)
  const {row:which,cell}=state
  const row=rows[which]
  const select=(i:number)=>set(old=>old.cell===i?old:{...old,cell:i})
  return <section className="ata-lab" aria-labelledby={id}>
    <h3 id={id}>{data.title}</h3>
    <p>{data.lead}</p>
    <div className="ata-tracks" role="group" aria-label="按机场站选择纬度带">
      {rows.map(({station,stationIndex},i)=><button key={station.code} aria-pressed={i===which}
        onClick={()=>set({row:i,cell:stationIndex})}>{station.name}</button>)}
    </div>
    <div className="ata-stage">
      <SectionPlot row={row} cell={cell} select={select} slider={slider}/>
      <Readout row={row} point={row.cells[cell]} home={keyboard=>{
        select(row.stationIndex)
        if(keyboard)slider.current?.focus()
      }}/>
    </div>
    <details>
      <summary>怎样读剖面和 1991—2020 年降水资料？</summary>
      {data.method.map(p=><p key={p}>{p}</p>)}
      {data.sources.filter((s,i)=>i<2||s.url.endsWith('/'+row.station.code))
        .map(s=><a key={s.url} href={s.url} rel="noopener noreferrer" target="_blank">{s.title} ↗</a>)}
    </details>
  </section>
}
