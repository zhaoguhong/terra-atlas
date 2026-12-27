import {useContext,useId,useState} from 'react'
import {ExperimentScope,useLabState} from '../lib/lab-state'
import {useStudyDialog} from './useStudyDialog'
import {ChevronLeft,ChevronRight,Snowflake,X} from 'lucide-react'
import source from '../../public/data/season-snow.json'
import './SeasonSnowMap.css'

const regions=[
  {name:'全球',west:-180,east:180,north:90,south:-90},
  {name:'青藏高原',west:70,east:108,north:42,south:23},
  {name:'东北亚',west:105,east:165,north:64,south:34},
  {name:'北美',west:-167,east:-47,north:82,south:22},
  {name:'南美南部',west:-90,east:-40,north:-30,south:-55},
]
const legendLabels=['1–20%','21–40%','41–60%','61–80%','81–100%']

function SnowFrame({month,region}:{month:number;region:typeof regions[number]}){
  const [attempt,retry]=useState(0)
  const [state,setState]=useState<'loading'|'ready'|'error'>('loading')
  const lonSpan=region.east-region.west,latSpan=region.north-region.south
  const file=source.months[month-1].path
  return <figure className="season-snow-map" aria-busy={state==='loading'}>
    <img key={attempt} alt={region.name+' · '+source.year+'年'+month+'月平均积雪覆盖率'}
      src={import.meta.env.BASE_URL+file+(attempt?'?retry='+attempt:'')}
      style={{width:360/lonSpan*100+'%',height:180/latSpan*100+'%',
        left:-(region.west+180)/lonSpan*100+'%',top:-(90-region.north)/latSpan*100+'%',visibility:state==='ready'?'visible':'hidden'}}
      onLoad={()=>setState('ready')} onError={()=>setState('error')}/>
    {state==='ready'&&region.name!=='全球'&&source.cityLabels.map(({name,coordinates:[lon,lat]})=>{
      if(lon<=region.west||lon>=region.east||lat<=region.south||lat>=region.north)return null
      const x=(lon-region.west)/lonSpan
      return <span key={name} className="season-snow-city" style={{left:x*100+'%',top:(region.north-lat)/latSpan*100+'%'}}><b data-left={x>.55}>{name}</b></span>
    })}
    {state!=='ready'&&<div className="season-snow-load" role="status">{state==='loading'?'正在读取月图…':<>
      这张月图暂时无法读取。<button className="secondary-button" onClick={()=>{setState('loading');retry(n=>n+1)}}>重试月图</button></>}</div>}
  </figure>
}

export default function SeasonSnowMap(){
  const title=useId()
  const [open,setOpen]=useState(false)
  const dialog=useStudyDialog(open)
  const experiment=useContext(ExperimentScope)
  const [month,setMonth]=useLabState<number>(experiment?'snow-month':'map-snow-month',1,
    m=>Number.isInteger(m)&&m>=1&&m<=source.months.length)
  const [regionIndex,setRegion]=useLabState<number>(experiment?'snow-region':'map-snow-region',0,
    r=>Number.isInteger(r)&&r>=0&&r<regions.length)
  const region=regions[regionIndex]
  return <>
    <button className="secondary-button" aria-haspopup="dialog" onClick={()=>setOpen(true)}><Snowflake size={15}/>逐月观察全球积雪</button>
    {experiment&&<small className="snow-summary">{source.year} 年 {month} 月 · {region.name}</small>}
    {open&&<dialog ref={dialog} className="season-snow-dialog" aria-labelledby={title} onClose={()=>setOpen(false)}>
      <header><h2 id={title}>一年中的积雪</h2><button className="icon-button" aria-label="关闭积雪地图" onClick={()=>dialog.current?.close()}><X size={18}/></button></header>
      <div className="season-snow-controls"><strong>{source.year} 年 {month} 月</strong><label>观察范围 <select value={regionIndex} onChange={event=>setRegion(Number(event.target.value))}>{regions.map((r,i)=><option key={r.name} value={i}>{r.name}</option>)}</select></label></div>
      <SnowFrame key={month} region={region} month={month}/>
      <div className="season-snow-month"><button aria-label="上个月" disabled={month===1} onClick={()=>setMonth(month-1)}><ChevronLeft size={18}/></button>
        <input type="range" min={1} max={12} value={month} aria-label="积雪观测月份" aria-valuetext={month+'月'} onChange={event=>setMonth(Number(event.target.value))}/>
        <button aria-label="下个月" disabled={month===12} onClick={()=>setMonth(month+1)}><ChevronRight size={18}/></button></div>
      <p className="season-snow-key">月平均积雪覆盖率</p>
      <div className="season-snow-legend">{legendLabels.map((label,i)=><span key={label}><i style={{background:source.palette[i+2]}}/>{label}</span>)}<span><i style={{background:source.palette[1]}}/>陆地底色</span></div>
      <p>蓝色越深，月平均积雪覆盖的格网面积比例越高。陆地底色同时包含零覆盖与无有效观测的地方，极夜和云层会影响卫星观测。</p>
      <small>Terra 卫星 MODIS · 原始格网 0.05° · 显示图 0.25° · 海陆底图 Natural Earth</small>
      <footer><a href={source.doi} target="_blank" rel="noreferrer">Hall 与 Riggs（2021）· NASA NSIDC DAAC ↗</a><a href={import.meta.env.BASE_URL+'data/season-snow.json'} target="_blank" rel="noreferrer">处理记录 ↗</a></footer>
    </dialog>}
  </>
}
