import {useId,type PointerEvent} from 'react'
import {Minus,Plus,RotateCcw} from 'lucide-react'
import copy from '../../../data/reading/explore/power-loss.json'
import {useLabState} from '../../lib/lab-state'
import {initial,maxKm,options,segmentCount,segmentKm,sentMW,transmission,valid} from './PowerLossModel'
import './PowerLoss.css'

// One filled square per MW. A group is always 200 km, including when
// the voltage changes. Empty groups mark distances beyond the selection.
function squares(count:number){
  const side=Math.sqrt(count)
  return Array.from({length:count},(_,i)=>{
    const x=(4-side)*5+3+i%side*10,y=(4-side)*5+3+Math.floor(i/side)*10
    return 'M'+x+' '+y+'h8v8h-8Z'
  }).join('')
}
const groups=Array.from({length:segmentCount},(_,i)=>i)

function Line({line,move}:{line:ReturnType<typeof transmission>;move:(km:number)=>void}){
  const {kv,amps,lost,received,perSegment,km}=line
  const blocks=squares(perSegment)
  function select(e:PointerEvent<SVGSVGElement>){
    const box=e.currentTarget.getBoundingClientRect()
    const index=Math.floor(segmentCount*(e.clientX-box.left)/box.width)
    move(Math.min(segmentCount,Math.max(1,index+1))*segmentKm)
  }
  return <div className="power-line">
    <div className="power-values">
      <span><strong>{kv} 千伏</strong> · {amps} 安</span>
      <span>每组 {perSegment} 兆瓦</span>
    </div>
    <svg viewBox={'0 0 '+segmentCount*48+' 44'} aria-hidden="true"
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return
        e.currentTarget.setPointerCapture(e.pointerId)
        select(e)
      }}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))select(e)}}>
      {groups.map(i=>{
        const active=i*segmentKm<km
        return <g key={i} transform={'translate('+(i*48+2)+' 0)'}>
          <rect className={active?'power-used':'power-empty'} x="1" y="1" width="42" height="42" rx="4"/>
          {active&&<path d={blocks}/>}
        </g>
      })}
    </svg>
    <div className="power-values power-totals">
      <span>损失 <strong>{lost}</strong> 兆瓦</span>
      <span>送达 <strong>{received}</strong> 兆瓦</span>
    </div>
  </div>
}

export default function PowerLoss(){
  const id=useId()
  const [state,set]=useLabState('power-loss',initial,valid)
  const {km,kv}=state
  const before=transmission(km,400),after=transmission(km,kv)
  const saved=before.lost-after.lost
  const ratio=kv/400
  const move=(distance:number)=>set(old=>old.km===distance?old:{...old,km:distance})
  return <section className="power-lab" aria-labelledby={id}>
    <div className="power-head">
      <h3 id={id}>{copy.title}</h3>
      <button aria-label="还原输电实验" title="还原输电实验" onClick={()=>set(initial)}><RotateCcw size={17}/></button>
    </div>
    <p>{copy.intro}</p>
    <div className="power-voltage" role="group" aria-label="升压后的送端电压">
      <span>从 400 千伏升到</span>
      {options.map(v=><button key={v} aria-pressed={v===kv} onClick={()=>set({...state,kv:v})}>{v} 千伏</button>)}
    </div>
    <div className="power-length">
      <div className="power-values">
        <span>单程 <strong>{km}</strong> 公里</span>
        <span>往返总电阻 <b>{after.ohms}</b> 欧</span>
      </div>
      <div className="power-adjust">
        <button aria-label="缩短 200 公里" disabled={km===segmentKm} onClick={()=>move(km-segmentKm)}><Minus size={17}/></button>
        <input type="range" min={segmentKm} max={maxKm} step={segmentKm} value={km}
          aria-label="单程输电距离" aria-valuetext={km+' 公里'} onChange={e=>move(+e.currentTarget.value)}/>
        <button aria-label="延长 200 公里" disabled={km===maxKm} onClick={()=>move(km+segmentKm)}><Plus size={17}/></button>
      </div>
    </div>
    <div className="power-chart">
      <div className="power-caption">{copy.hint}</div>
      <Line line={before} move={move}/>
      <Line line={after} move={move}/>
    </div>
    <div className="power-result" role="status" aria-atomic="true">
      电流降到原来的 1/{ratio}，发热损失只剩 <b>1/{ratio**2}</b>，少了 <b>{saved} 兆瓦</b>。连续输送 1 小时，远方就能多收到 {saved} 兆瓦时电（{saved*1000} 度）。
    </div>
    <details>
      <summary>200 公里为什么会损失 16 兆瓦？</summary>
      {copy.method.map(p=><p key={p}>{p}</p>)}
      <div className="power-equations">
        <strong>按 {kv} 千伏、单程 {km} 公里计算</strong>
        <span>电流　{sentMW} 兆瓦 ÷ {kv} 千伏 = {after.amps/1000} 千安</span>
        <span>损失　({after.amps/1000} 千安)² × {after.ohms} 欧 = {after.lost} 兆瓦</span>
        <span>送达　{sentMW} 兆瓦 − {after.lost} 兆瓦 = {after.received} 兆瓦</span>
        <span>接收端电压　{kv} 千伏 − {after.amps/1000} 千安 × {after.ohms} 欧 = {after.receivedKV} 千伏</span>
      </div>
      <p>{copy.limit}</p>
      <ul>{copy.sources.slice(0,2).map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a></li>)}</ul>
    </details>
  </section>
}
