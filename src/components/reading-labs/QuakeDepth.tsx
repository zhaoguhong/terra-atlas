import {ChevronLeft,ChevronRight,ExternalLink,RotateCcw} from 'lucide-react'
import article from '../../../data/reading/explore/quake-depth.json'
import {useLabState} from '../../lib/lab-state'
import {columns,km,location,nearby,peer,samples,type Quake} from './QuakeDepthModel'
import {LinkedPlots} from './QuakeDepthPlot'
import './QuakeDepth.css'

const initial={minimum:samples[0].minimum,id:samples[0].largest.id}
const valid=(s:typeof initial)=>s!=null&&samples.some(sample=>
  sample.minimum===s.minimum&&sample.events.some(e=>e.id===s.id))

function Notes(){
  return <details className="qd-notes">
    <summary>剖面画法、测量误差和数据来源</summary>
    {[article.projection,article.reading,article.limits,article.uncertainty,article.magnitudes,article.processing].map(p=><p key={p}>{p}</p>)}
    <ul>{article.sources.map(s=><li key={s.url}>
      <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
      {s.credit && <small>{s.credit}</small>}
    </li>)}</ul>
    <a href={article.sources[0].inputUrl} target="_blank" rel="noreferrer">按原条件在 USGS 查询数据（CSV）</a>
    <p>本站保留 2026 年 12 月 26 日的记录，目录可能继续修订。</p>
  </details>
}

function Reading({event:q}:{event:Quake}){
  return <div className="qd-event">
    <div className="qd-stats">
      <div><span>震源深度</span><b>{km(q.depth)}</b> 千米</div>
      <div><span>震级 · {q.kind}</span><b>{q.mag.toFixed(1)}</b> 级</div>
    </div>
    <time dateTime={q.time}>{q.time.slice(0,10)}　{q.time.slice(11,19)} UTC</time>
    <span>{location(q)}</span>
    <div className="qd-errors">
      <small>深度误差 {km(q.vertical)} 千米</small>
      <small>水平误差 {km(q.horizontal)} 千米</small>
      <small>震级标准误差 {q.magError.toFixed(3)}</small>
    </div>
    <a className="qd-url" href={'https://earthquake.usgs.gov/earthquakes/eventpage/'+q.id+'/executive'} target="_blank" rel="noreferrer">
      USGS · {q.id}<ExternalLink size={13} aria-hidden="true"/>
    </a>
  </div>
}

export default function QuakeDepth(){
  const [{minimum,id},set]=useLabState('quake-depth',initial,valid)
  const floor=samples.findIndex(s=>s.minimum===minimum)
  const {events,sections,largest,deepest}=samples[floor]
  const index=events.findIndex(e=>e.id===id)
  const current=events[index]
  const other=peer(current)
  const select=(q:Quake)=>set({minimum:q.mag<minimum?initial.minimum:minimum,id:q.id})
  const changeFloor=(i:number)=>{
    const sample=samples[i]
    set({minimum:sample.minimum,id:current.mag<sample.minimum?sample.largest.id:id})
  }
  return <section className="qd-lab" aria-label={article.title}>
    <div className="qd-heading">
      <h3>{article.title}</h3>
      <button className="qd-icon" aria-label="还原震源剖面" onClick={()=>set(initial)}><RotateCcw size={16}/></button>
    </div>
    <p>{article.lead}</p>
    <div className="qd-filters">
      <span>震级至少</span>
      <div className="qd-threshold" role="group" aria-label="震级下限">
        {samples.map(({minimum},i)=><button key={i} aria-pressed={i===floor} onClick={()=>changeFloor(i)}>{minimum.toFixed(1)}</button>)}
      </div>
      <span className="qd-count">{events.length} 次地震</span>
    </div>
    <div className="qd-layout">
      <LinkedPlots events={events} index={index} select={select}/>
      <div className="qd-inspector">
        <div className="qd-quick">
          <button aria-pressed={current===largest} onClick={()=>select(largest)}>震级最大</button>
          <button aria-pressed={current===deepest} onClick={()=>select(deepest)}>震源最深</button>
        </div>
        <div className="qd-nearby">
          <span>图上几乎重合的两个震中</span>
          <div className="qd-quick">
            {nearby.map((e,i)=><button key={e.id} aria-pressed={current===e}
              onClick={()=>select(e)}>{i===0?'5 月 26 日':'7 月 23 日'}</button>)}
          </div>
          <div className="qd-help">{other?
            <>菱形标出另一次震源，深度相差 {km(Math.abs(other.depth-current.depth))} 千米。</>:
            floor>0?'这两次震级都低于 4.5，点日期会调回 4.0。':'点击日期或图中的圆点，两图会圈出同一次地震。'}</div>
        </div>
        <div className="qd-stepping">
          <button aria-label="向西选一次地震" disabled={index===0} onClick={()=>select(events[index-1])}><ChevronLeft size={17}/></button>
          <span>从西向东 · {index+1} / {events.length}</span>
          <button aria-label="向东选一次地震" disabled={index+1===events.length} onClick={()=>select(events[index+1])}><ChevronRight size={17}/></button>
        </div>
        <Reading event={current}/>
      </div>
    </div>
    <div className="qd-bands-title">从西向东，每隔 2° 经度比较震源深度中位数</div>
    <div className="qd-bands">
      {sections.map(({title,example,count,median},i)=><button key={i}
        className={i===current.segment?'qd-here':''}
        aria-label={title+'，'+count+' 次，中位数约 '+Math.round(median)+' 千米。查看最接近中位数的一次地震'}
        onClick={()=>select(example)}>
        <span>{title} · {count} 次</span>
        <b>{Math.round(median)} 千米</b>
        <span>{columns[i]}°–{columns[i+1]}°W</span>
      </button>)}
    </div>
    <p className="qd-explain">{floor===2?'西段只剩一次地震，这次的深度就成了中位数。把震级下限调回 4.0，西段能多看到十次地震。':article.finding}</p>
    <p>{article.caution}</p>
    <div className="qd-source">地震目录 <a href={article.sources[0].url} target="_blank" rel="noreferrer">USGS ComCat</a> · 地形 NOAA ETOPO 2022</div>
    <Notes/>
  </section>
}
