import {useEffect,useRef,useState} from 'react'
import {ArrowRight,X} from 'lucide-react'
import type {ClimatePlace,ClimateSeries} from '../types'
import {useLocalJson} from '../lib/learning'

const metrics={
  temperature:{label:'月均温',unit:'°C',value:(p:ClimatePlace,m:number)=>p.temperature[m]},
  rain:{label:'全年降水',unit:'mm',value:(p:ClimatePlace)=>p.precipitation.reduce((sum,v)=>sum+v,0)},
  range:{label:'气温年较差',unit:'°C',value:(p:ClimatePlace)=>Math.max(...p.temperature)-Math.min(...p.temperature)},
}
type Metric=keyof typeof metrics
const mapX=(longitude:number)=>(longitude+180)/360*1000
const mapY=(latitude:number)=>(1-Math.asinh(Math.tan(latitude*Math.PI/180))/Math.PI)*500

export default function ClimateFinder({initialId,onClose,onCompare}:{initialId:string;onClose:()=>void;onCompare:(a:string,b:string,month?:number)=>void}){
  const {data,error,retry}=useLocalJson<ClimateSeries>('data/learning-climate.json')
  const [anchorId,setAnchor]=useState(initialId)
  const [span,setSpan]=useState(5)
  const [month,setMonth]=useState(1)
  const [metric,setMetric]=useState<Metric>('temperature')
  const [filter,setFilter]=useState('all')
  const [selected,setSelected]=useState('')
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{dialog.current?.showModal()},[])
  const anchor=data?.places.find(p=>p.id===anchorId)??data?.places[0]
  const measure=metrics[metric]
  const value=(p:ClimatePlace)=>measure.value(p,month-1)
  const candidates=anchor?data!.places.filter(p=>p.id!==anchor.id&&Math.abs(p.coordinates[1]-anchor.coordinates[1])<=span&&
    (filter==='all'||(filter==='higher'?value(p)>value(anchor):value(p)<value(anchor))))
    .sort((a,b)=>value(b)-value(a)||a.name.localeCompare(b.name,'zh-CN')):[]
  const choice=candidates.find(p=>p.id===selected)
  const north=anchor?mapY(Math.min(85,anchor.coordinates[1]+span)):0
  const south=anchor?mapY(Math.max(-85,anchor.coordinates[1]-span)):0
  const top=Math.max(0,Math.min(160,north-12)),bottom=Math.min(1000,Math.max(800,south+12))
  return <dialog ref={dialog} className="field-dialog climate-finder" aria-labelledby="finder-title" onClose={onClose}>
    <header><h2 id="finder-title">按条件找地方</h2><button className="icon-button" aria-label="关闭条件查找" onClick={()=>dialog.current?.close()}><X size={18}/></button></header>
    {anchor?<><div className="finder-controls">
      <label>参照地点<select aria-label="参照地点" value={anchor.id} onChange={e=>setAnchor(e.target.value)}>{data!.places.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>比较指标<select aria-label="比较指标" value={metric} onChange={e=>setMetric(e.target.value as Metric)}>{Object.entries(metrics).map(([id,m])=><option value={id} key={id}>{m.label}</option>)}</select></label>
      {metric==='temperature'&&<label>月份<select aria-label="月份" value={month} onChange={e=>setMonth(Number(e.target.value))}>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1} 月</option>)}</select></label>}
      <label>筛选<select aria-label="筛选" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">全部</option><option value="higher">高于参照地点</option><option value="lower">低于参照地点</option></select></label>
    </div>
    <label className="finder-range">与{anchor.name}的纬度相差不超过 <b>{span}°</b><input type="range" aria-label="纬度差范围" min="1" max="30" value={span} onChange={e=>setSpan(Number(e.target.value))}/></label>
    <svg viewBox={`0 ${top} 1000 ${bottom-top}`} className="finder-map" role="img" aria-label={`纬度带内符合条件的地点共 ${candidates.length} 处`}>
      <image href={import.meta.env.BASE_URL+'terrain/0/0/0.jpg'} width="1000" height="1000"/>
      <rect y={north} width="1000" height={south-north} fill="#f9d57b" fillOpacity=".42" stroke="#69552e" strokeWidth="2"/>
      {candidates.map(p=><circle key={p.id} cx={mapX(p.coordinates[0])} cy={mapY(p.coordinates[1])} r={choice===p?10:6} fill={choice===p?'#bc422b':'#184b52'} stroke="white" strokeWidth="2" onClick={()=>setSelected(p.id)}><title>{p.name}</title></circle>)}
      <path d="M0 -8 8 0 0 8 -8 0Z" transform={`translate(${mapX(anchor.coordinates[0])} ${mapY(anchor.coordinates[1])})`} fill="#792f1d" stroke="white" strokeWidth="2"/>
    </svg>
    <p className="data-caption">◆ {anchor.name} {value(anchor).toFixed(1)} {measure.unit}　● {candidates.length} 个候选，按{measure.label}从高到低排列</p>
    <div className="finder-list" aria-label="候选地点">{candidates.map(p=><button key={p.id} aria-pressed={choice===p} onClick={()=>setSelected(p.id)}><strong>{p.name}</strong><small>{Math.abs(p.coordinates[1]).toFixed(1)}°{p.coordinates[1]<0?'S':'N'}</small><span>{value(p).toFixed(1)} {measure.unit}</span></button>)}</div>
    {!candidates.length&&<p>没有符合条件的参考点，可扩大纬度范围。</p>}
    <footer><button className="secondary-button" disabled={!choice} onClick={()=>choice&&onCompare(anchor.id,choice.id,metric==='temperature'?month:undefined)}>{choice?`对比${anchor.name}与${choice.name}`:'选一个地点进行对比'}<ArrowRight size={15}/></button><small>Beck V3 · 1991–2020 · 0.5° 网格 · 本站 {data!.places.length} 个参考点。地形底图 © Natural Earth。</small></footer></>:error?<p>{error} <button onClick={retry}>重新读取</button></p>:<p>正在读取月气候资料…</p>}
  </dialog>
}
