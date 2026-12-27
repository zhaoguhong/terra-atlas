import {Camera,ChevronLeft,ChevronRight,RotateCcw} from 'lucide-react'
import article from '../../../data/reading/explore/cyclone-history.json'
import {useLabState} from '../../lib/lab-state'
import {extra,land,last,peak,photo,track,type RecordPoint} from './CycloneHistoryTrack'
import {MapPlot,TimePlot} from './CycloneHistoryPlot'
import './CycloneHistory.css'

const valid=(n:number)=>Number.isInteger(n)&&n>=0&&n<=last
const moments=[
  {name:'照片当天',p:photo[0]},
  {name:'风速最高',p:peak},
  {name:'登陆美国',p:land},
  {name:'转为温带',p:extra},
]

function Satellite({onShow}:{onShow:()=>void}){
  return <a className="cy-photo" href={article.sources[6].url} target="_blank" rel="noreferrer"
    onClick={e=>{
      if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return
      const opener=e.currentTarget.closest('[data-reading-section]')
        ?.querySelector<HTMLButtonElement>('[data-media-id="isabel-eye"] .reading-image-button')
      if(opener){e.preventDefault();onShow();opener.click()}
    }}><Camera size={15} aria-hidden="true"/>看 9 月 10 日的卫星照片</a>
}

function story(q:RecordPoint){
  if(q.day<10)return article.growth
  if(q.day===10)return article.photo
  if(q.i<=land.i)return article.compare
  if(q.i<extra.i)return article.inland
  return article.ending
}

function SourceNotes(){
  return <details className="cy-notes">
    <summary>风速、移速的算法和资料来源</summary>
    {[article.method,article.motion,article.processing].map(t=><p key={t}>{t}</p>)}
    <ul>{article.sources.map(s=><li key={s.url}>
      <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
      {s.credit&&<small>{s.credit}</small>}
      {s.licenseUrl&&<small>{s.license} <a href={s.licenseUrl} target="_blank" rel="noreferrer">使用说明</a></small>}
    </li>)}</ul>
  </details>
}

function Metrics({q}:{q:RecordPoint}){
  return <>
    <div className="cy-phase"><strong>{q.phase}{q.landfall?' · 登陆':''}</strong><span>{q.position}</span></div>
    <div className="cy-values">
      <div className="cy-wind"><span>最大持续风速</span><b>{Math.round(q.wind)}</b> 千米/时<small>{q.knots} 节</small></div>
      <div className="cy-speed"><span>中心移速</span><b>{q.speed===null?'—':Math.round(q.speed)}</b> 千米/时<small>{q.interval?'此前 '+q.interval+' 小时':'首条记录'}</small></div>
      <div className="cy-pressure"><span>中心气压</span><b>{q.pressure}</b> 百帕<small>海平面</small></div>
    </div>
    <div className="cy-travel">{q.interval?
      <>相隔 {q.interval} 小时，两次中心位置相距约 <b>{Math.round(q.km)} 千米</b>。</>:
      '这是第一条记录，还无法计算中心移速。'}</div>
  </>
}

export default function CycloneHistory(){
  const [index,select]=useLabState<number>('cyclone-history',peak.i,valid)
  const q=track[index]
  return <section className="cy-lab" aria-label={article.title}>
    <span className="sr-only" role="status">{q.label}</span>
    <div className="cy-heading">
      <h3>{article.title}</h3>
      <button className="cy-reset" aria-label="还原伊莎贝尔路径" onClick={()=>select(peak.i)}><RotateCcw size={16}/></button>
    </div>
    <p>{article.lead}</p>
    <div className="cy-moments" role="group" aria-label="伊莎贝尔的四个阶段">
      {moments.map(({name,p})=><button key={name} aria-pressed={p===photo[0]?q.day===10:q===p}
        onClick={()=>select(p.i)}>{name}</button>)}
    </div>
    <div className="cy-layout">
      <MapPlot q={q} select={select}/>
      <div className="cy-reading">
        <div className="cy-controls">
          <button aria-label="上一条记录" disabled={!index} onClick={()=>select(index-1)}><ChevronLeft size={19}/></button>
          <div>
            <time dateTime={q.iso}>{q.date} UTC</time>
            <span>2003 年 · 第 {index+1} / {track.length} 条</span>
          </div>
          <button aria-label="下一条记录" disabled={index===last} onClick={()=>select(index+1)}><ChevronRight size={19}/></button>
        </div>
        <Metrics q={q}/>
      </div>
    </div>
    <div className="cy-helper">
      <span>路径小圆点标出每日 0 时。点选路径或滑动图表查看记录。</span>
      <Satellite onShow={()=>{if(q.day!==10)select(photo[0].i)}}/>
    </div>
    <div className="cy-legend" aria-hidden="true">
      <span className="cy-wind">风速 {Math.round(q.wind)}</span>
      <span className="cy-speed">移速 {q.speed===null?'—':Math.round(q.speed)}</span><span>千米/时</span>
    </div>
    <div className="cy-series">
      <div className="cy-legend cy-secondary" aria-hidden="true">
        <span className="cy-pressure">中心气压 {q.pressure}</span>百帕
        <time dateTime={q.iso}>{q.date} UTC</time>
      </div>
      <TimePlot q={q} select={select}/>
    </div>
    <div className="cy-reading-note">
      <p>{story(q)}</p>
    </div>
    <p>{article.explain}</p>
    <div className="cy-source">历史轨迹 · <a href={article.sources[1].url} target="_blank" rel="noreferrer">NOAA / NHC</a> · AL132003</div>
    <SourceNotes/>
  </section>
}
