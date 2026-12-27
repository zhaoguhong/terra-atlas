import {useLabState} from '../../lib/lab-state'
import {memo, useId, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react'
import {ChevronLeft, ChevronRight, RotateCcw} from 'lucide-react'
import copy from '../../../data/reading/explore/rain-lab.json'
import {blockRain, directVolume, districtBalance, durations, flow, lastMinute, maxStorage, parcelCount,
  stormAt, stormPeak, travelLimit, type Duration} from './rainModel'
import './RainLab.css'

type Kind = 'storm-peak' | 'urban-rain'
const number = (n:number)=>n.toLocaleString('zh-CN',{maximumFractionDigits:0})
const title = (duration:Duration)=>duration===30?'半小时':duration/60+' 小时'
const percent = (ratio:number)=>ratio*100+'%'

const Methods = memo(function Methods({kind}:{kind:Kind}) {
  const storm = kind==='storm-peak'
  const sources = storm ? copy.sources.slice(0,2) : copy.sources.slice(2)
  const text = storm ? copy.storm : copy.urban
  return <details className="rain-method">
    <summary>{storm?'这条流量曲线怎么算？':'这 500 立方米怎么算？'}</summary>
    {storm && <p>{copy.storm.explain}</p>}
    {text.method.map(p=><p key={p}>{p}</p>)}
    <ul>{sources.map(({title,url})=><li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{title} ↗</a></li>)}</ul>
  </details>
})

// One common six-hour axis and one common flow scale. The filled curve is
// sampled only for drawing; the peak and cumulative volumes are analytical.
const w = 720, h = 180
const x = (time:number)=>time/lastMinute*w
const y = (rate:number)=>h-rate*30
const paths = new Map(durations.map(duration=>[duration,Array.from({length:lastMinute+1},(_,t)=>
  (t===0?'M':'L')+x(t)+' '+y(flow(duration,t)).toFixed(3)).join('')]))

const Hydrograph = memo(function Hydrograph({duration}:{duration:Duration}) {
  const id = useId()
  const other = duration===240 ? 30 : 240
  const peak = stormPeak(duration)
  return <>
    <svg viewBox={'0 0 '+w+' '+h} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".28"/>
          <stop offset="100%" stopColor="currentColor" stopOpacity=".07"/>
        </linearGradient>
      </defs>
      {[0,2,4,6].map(rate=><line key={rate} x1="0" x2={w} y1={y(rate)} y2={y(rate)} className="rain-rule"/>)}
      {[60,120,180,240,300].map(time=><line key={time} x1={x(time)} x2={x(time)} y1="0" y2={h} className="rain-rule"/>)}
      <rect x="0" y="0" width={x(duration)} height={h} className="rain-wet"/>
      <line x1={x(duration)} x2={x(duration)} y1="0" y2={h} className="rain-stop" vectorEffect="non-scaling-stroke"/>
      <path d={paths.get(duration)+'L'+w+' '+h+'Z'} fill={'url(#'+id+')'}/>
      <path d={paths.get(other)} className="rain-reference" fill="none" vectorEffect="non-scaling-stroke"/>
      <path d={paths.get(duration)} className="rain-selected" fill="none" vectorEffect="non-scaling-stroke"/>
    </svg>
    {[0,2,4,6].map(rate=><span key={rate} className="rain-y" style={{bottom:percent(rate/6)}}>{rate}</span>)}
    {[0,1,2,3,4,5,6].map(hr=><span key={hr} className="rain-x" style={{left:percent(hr/6)}}>{hr===6?'6 小时':hr}</span>)}
    <span className="rain-stop-tag" style={{left:percent(duration/lastMinute)}}>雨停</span>
    <span className="rain-peak-dot" style={{left:percent(peak.start/lastMinute),bottom:percent(peak.discharge/6)}}/>
  </>
})

function Storm() {
  const id = useId()
  const [duration,setDuration] = useLabState<Duration>('storm-duration',30,d=>durations.includes(d))
  const [minute,setMinute] = useLabState<number>('storm-minute',75,n=>Number.isInteger(n)&&n>=0&&n<=lastMinute&&n%5===0)
  const peak = stormPeak(duration)
  const reached = stormAt(duration,minute)
  const delay = peak.start-duration
  const volume = Math.round(reached.arrived)
  const waiting = Math.round(reached.remaining)
  const moving = directVolume-volume-waiting
  function select(d:Duration) {
    setDuration(d)
    setMinute(stormPeak(d).start)
  }
  function scrub(event:PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const fraction = Math.min(1,Math.max(0,(event.clientX-box.left)/box.width))
    setMinute(Math.round(fraction*lastMinute/5)*5)
  }
  const peakText = peak.end>peak.start ? '第 '+peak.start+' 至 '+peak.end+' 分钟' :
    '第 '+peak.start+' 分钟'
  const comparison = duration===240 ? 30 : 240
  return <section className="reading-experiment rain-lab rain-storm" aria-labelledby={id}>
    <h3 id={id}>{copy.storm.title}</h3>
    <p>{copy.storm.intro}</p>
    <div className="rain-stage">
      <div className="rain-setting">
        <div className="rain-options" role="group" aria-label="降雨时长">
          {durations.map(d=><button key={d} aria-pressed={duration===d} onClick={()=>select(d)}>{title(d)}</button>)}
        </div>
        <span>雨强 <strong>{peak.intensity}</strong> 毫米/小时</span>
      </div>
      <div className="rain-flow">
        <div className="rain-legend">
          <span>出口流量（立方米/秒）</span>
          <span><i/>{title(duration)}</span><span><i/>{title(comparison)}</span>
        </div>
        <div className="rain-plot" role="img"
          aria-label={title(duration)+'的雨在'+peakText+'达到每秒 '+peak.discharge.toFixed(2)+' 立方米，虚线对比'+title(comparison)+'的雨。'}
          onPointerDown={event=>{
            if (!event.isPrimary || event.button!==0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            scrub(event)
          }} onPointerMove={event=>{
            if (event.currentTarget.hasPointerCapture(event.pointerId)) scrub(event)
          }}>
          <Hydrograph duration={duration}/>
          <div className="rain-cursor" style={{left:percent(minute/lastMinute)}}>
            <i style={{bottom:percent(reached.flow/6)}}/>
          </div>
        </div>
        <label className="rain-time">
          <input type="range" aria-label="降雨开始后的时间" min={0} max={lastMinute} step={5}
            value={minute} aria-valuetext={minute+' 分钟，出口每秒 '+reached.flow.toFixed(2)+' 立方米'}
            onChange={e=>setMinute(Number(e.target.value))}/>
          <span className="rain-clock">
            <span>开始后 <strong>{minute}</strong> 分钟</span>
            <span>每秒 <strong>{reached.flow.toFixed(2)}</strong> 立方米</span>
          </span>
        </label>
        <div className="rain-shortcuts" role="group" aria-label="跳到关键时刻">
          <button onClick={()=>setMinute(duration)}>雨停时</button>
          <button onClick={()=>setMinute(peak.start)}>看洪峰</button>
          <button onClick={()=>setMinute(duration+travelLimit)}>汇流结束</button>
        </div>
        <div className="rain-tally">直接径流中，已到出口 <b>{number(volume)}</b> 立方米，途中 <b>{number(moving)}</b> 立方米{waiting>0 && <>，还没形成 <b>{number(waiting)}</b> 立方米</>}。</div>
      </div>
    </div>
    <div className="rain-finding" aria-live="polite">
      <strong>{peakText}{delay>0?'，雨已停 '+delay+' 分钟':''}，峰值为每秒 {peak.discharge.toFixed(2)} 立方米。</strong>
      <p>{delay>0 ? copy.storm.late : delay===0 ? copy.storm.together : copy.storm.plateau}</p>
    </div>
    <Methods kind="storm-peak"/>
  </section>
}

const Parcel = memo(function Parcel({hard,variant}:{hard:boolean;variant:number}) {
  return <svg viewBox="0 0 40 50" preserveAspectRatio="none" aria-hidden="true">
    {hard ? <>
      <rect width="40" height="50" fill="#83959c"/>
      <path d="M0 44H40" stroke="#eae9dd" strokeDasharray="5 3" strokeWidth="1.6"/>
      <path d="M6 6h29v30H6z" fill="#465b62"/>
      <path d="M4 4h28v28H4z" fill="#d8dedb"/>
      <path d="M4 4h28L18 18 4 32z" fill="#aebdbc"/>
      <path d="M4 32l14-14 14 14z" fill="#bbc4bd"/>
      <path d="M4 4l14 14 14-14M18 18v14" fill="none" stroke="#849290" strokeWidth="1"/>
      <rect x="21" y="8" width="6" height="5" fill="#657f87"/>
    </> : <>
      <rect width="40" height="50" fill="#c1d499"/>
      <path d="M-3 20L20 0M2 50l39-41M24 50l16-16" stroke="#e1e8bb" strokeWidth="6" opacity=".65"/>
      <g transform={variant?'translate(40 0) scale(-1 1)':undefined}>
        <ellipse cx="23" cy="22" rx="14" ry="15" fill="#769361"/>
        <circle cx="19" cy="17" r="13.5" fill="#397b53"/>
        <circle cx="16" cy="13" r="9" fill="#619856"/>
        <circle cx="10" cy="35" r="7.5" fill="#49854e"/>
        <circle cx="9" cy="33" r="5" fill="#7fa75b"/>
      </g>
    </>}
  </svg>
})

const plots = (preset:number) => Array.from({length:parcelCount},(_,i)=>
  preset===16 ? ![2,5,13,16].includes(i) : preset===10 ? i%2===0 : preset===20)
const presetNames = ['全硬化','各一半','全透水']
function Urban() {
  const id = useId()
  const [parcels,setParcels] = useLabState<boolean[]>('urban-parcels',plots(16),v=>Array.isArray(v)&&v.length===parcelCount&&v.every(x=>typeof x==='boolean'))
  const [capacity,setCapacity] = useLabState<number>('urban-capacity',100,n=>Number.isInteger(n)&&n>=0&&n<=maxStorage&&n%10===0)
  const [active,setActive] = useState(0)
  const street = useRef<HTMLDivElement>(null)
  const balance = districtBalance(parcels.filter(Boolean).length,capacity)
  const where = [
    {key:'absorb',title:'入渗',amount:balance.absorbed},
    {key:'store',title:'暂存',amount:balance.stored},
    {key:'drain',title:'待排',amount:balance.demand},
  ]
  function focus(event:KeyboardEvent<HTMLButtonElement>,i:number) {
    const moves:Record<string,number> = {ArrowRight:1,ArrowLeft:-1,ArrowDown:5,ArrowUp:-5,Home:-i,End:parcelCount-1-i}
    if (!(event.key in moves)) return
    event.preventDefault()
    const next = Math.max(0,Math.min(parcelCount-1,i+moves[event.key]))
    street.current?.querySelectorAll('button')[next]?.focus({preventScroll:true})
  }
  function reset() {
    setParcels(plots(16))
    setCapacity(100)
    setActive(0)
  }
  return <section className="reading-experiment rain-lab rain-urban" aria-labelledby={id}>
    <div className="rain-urban-title">
      <h3 id={id}>{copy.urban.title}</h3>
      <button onClick={reset} aria-label="复原街区"><RotateCcw size={15}/><span>复原</span></button>
    </div>
    <p>{copy.urban.intro}</p>
    <div className="rain-district">
      <div className="rain-block">
        <div className="rain-land">
          <span>硬化面 <b>{balance.hard*5}%</b></span><span>透水地 <b>{100-balance.hard*5}%</b></span>
        </div>
        <div className="rain-plan">
          <div ref={street} className="rain-parcels" role="group" aria-label="改造街区，方向键换格，空格切换地面">
            {parcels.map((hard,i)=><button key={i} aria-pressed={hard}
              aria-label={'第 '+(i+1)+' 格，'+(hard?'硬化面，改成透水地':'透水地，改成硬化面')}
              tabIndex={active===i?0:-1} onKeyDown={e=>focus(e,i)} onFocus={()=>setActive(i)}
              onClick={()=>setParcels(prev=>prev.map((v,index)=>i===index?!v:v))}>
              <Parcel hard={hard} variant={i%2}/>
            </button>)}
          </div>
        </div>
        <div className="rain-options" role="group" aria-label="地面组合">
          {[20,10,0].map((n,i)=><button key={n} aria-pressed={balance.hard===n} onClick={()=>setParcels(plots(n))}>{presetNames[i]}</button>)}
        </div>
      </div>
      <div className="rain-budget" aria-live="polite" aria-label="五百立方米雨水的去向">
        <div aria-hidden="true">{where.map(({key,amount})=><i key={key} data-kind={key} style={{width:percent(amount/blockRain)}}/>)}</div>
        <dl>{where.map(({key,title,amount})=><div data-kind={key} key={key}>
          <dt>{title}</dt><dd><strong>{amount}</strong> 立方米</dd>
        </div>)}</dl>
      </div>
      <div className="rain-tank">
        <p><b>点一格，换一种地面。</b>{copy.urban.parcel}</p>
        <label htmlFor={id+'-capacity'}>可用蓄水空间 <strong>{capacity} 立方米</strong></label>
        <div className="rain-volume-controls">
          <button disabled={!capacity} aria-label="减少十立方米" onClick={()=>setCapacity(capacity-10)}><ChevronLeft size={18}/></button>
          <input id={id+'-capacity'} type="range" min={0} max={maxStorage} step={10} value={capacity}
            aria-label="可用蓄水空间" aria-valuetext={capacity+' 立方米'} onChange={e=>setCapacity(Number(e.target.value))}/>
          <button disabled={capacity===maxStorage} aria-label="增加十立方米" onClick={()=>setCapacity(capacity+10)}><ChevronRight size={18}/></button>
        </div>
        <div className="rain-reservoir" role="img" aria-label={'蓄水池可用 '+capacity+' 立方米，实际暂存 '+balance.stored+' 立方米'}>
          {capacity>0 && <><i/><b style={{width:percent(balance.stored/capacity)}}/></>}
        </div>
        <div className="rain-room">
          <span>已用 {balance.stored} 立方米</span><span>剩余 {balance.unused} 立方米</span>
        </div>
        <p>{capacity===0 ? copy.urban.zero : balance.demand===0 ? copy.urban.enough : copy.urban.full}</p>
      </div>
    </div>
    <Methods kind="urban-rain"/>
  </section>
}

export default function RainLab({kind}:{kind:Kind}) {
  return kind==='storm-peak' ? <Storm/> : <Urban/>
}
