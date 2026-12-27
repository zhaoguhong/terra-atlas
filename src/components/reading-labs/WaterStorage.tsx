import {useMemo, useRef, type PointerEvent} from 'react'
import {RotateCcw} from 'lucide-react'
import {useLabState} from '../../lib/lab-state'
import copy from '../../../data/reading/explore/water-storage.json'
import {
  balance, durations, halves, initialVolume, isRain, lakeHistory, lastDay, lastYear, release, surfaces, type RainInput,
} from './waterModel'
import './WaterStorage.css'

const fmt=(n:number,digits=2)=>Number(n.toFixed(digits)).toLocaleString('zh-CN',{maximumFractionDigits:digits})
const volume=(n:number)=>n>0&&n<.01?'不足 0.01':fmt(n)
const percent=(part:number,total:number)=>(part/total*100)+'%'
const input=(n:number,low:number,high:number)=>Number.isInteger(n)&&n>=low&&n<=high

function Method({chapter,refs}:{chapter:'rain'|'baseflow'|'lake'; refs:(keyof typeof copy.sources)[]}){
  return <details className="ws-method">
    <summary>计算方法、假设与来源</summary>
    <p>{copy[chapter].method}</p>
    <p>{copy[chapter].limit}</p>
    {refs.map(key=>{
      const source=copy.sources[key]
      return <a key={key} href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
    })}
  </details>
}

type ScaleProps={label:string;text:string;value:number;min?:number;max:number;step?:number;onChange:(n:number)=>void}
function Scale({label,text,value,min=0,max,step=1,onChange}:ScaleProps){
  return <label className="ws-scale">
    <span>{label}<strong>{text}</strong></span>
    <input type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-valuetext={text}
      onChange={event=>onChange(Number(event.target.value))}/>
  </label>
}

function Reset({reset}:{reset:()=>void}){
  return <button type="button" className="ws-reset" onClick={reset}><RotateCcw size={14} aria-hidden="true"/>重置</button>
}

const firstRain={space:surfaces[0].space,limit:surfaces[0].limit,hours:2}
function Rain(){
  const [settings,set]=useLabState<RainInput>('rain-budget',firstRain,isRain)
  const {hours,space,limit}=settings
  const {stored,drainage,runoff,firstMinute,rate}=balance(settings)
  const amounts=[stored,drainage,runoff]
  const longer=balance({...settings,hours:6}).runoff
  const shorter=balance({...settings,hours:.5}).runoff
  return <section className="reading-experiment ws-lab" aria-label="降水落地去向模拟器">
    <h3>{copy.rain.title}</h3>
    <p>{copy.rain.lead}</p>
    <div className="ws-options ws-surfaces" role="group" aria-label="假设的地面条件">
      {surfaces.map(s=><button key={s.name} aria-pressed={space===s.space&&limit===s.limit}
        onClick={()=>set({hours,space:s.space,limit:s.limit})}>{s.name}</button>)}
    </div>
    <div className="ws-settings">
      <Scale label="土层还能存水" value={space} max={60} step={5} text={space+' 毫米'} onChange={space=>set({...settings,space})}/>
      <Scale label="蓄满后每小时最多下渗" value={limit} max={60} step={5} text={limit+' 毫米'} onChange={limit=>set({...settings,limit})}/>
    </div>
    <div className="ws-heading"><span>降雨持续多久</span><strong>每小时 {rate} 毫米</strong></div>
    <div className="ws-options ws-duration" role="group" aria-label="降雨时长">
      {durations.map(h=><button key={h} aria-pressed={hours===h} onClick={()=>set({...settings,hours:h})}>
        {h===.5?'半':h+' '}小时
      </button>)}
    </div>
    <div className="ws-card" aria-live="polite">
      <div className="ws-budget" aria-hidden="true">
        {amounts.map((n,i)=><i key={i} style={{width:percent(n,60)}}/>)}
      </div>
      <dl className="ws-amounts">
        {['留在土层','穿过土层','沿地面流走'].map((name,i)=><div key={name}>
          <dt><i/>{name}</dt><dd>{fmt(amounts[i])} 毫米</dd>
        </div>)}
      </dl>
      <p className="ws-observation">{firstMinute===null?
        stored===60?'土层刚好装下全部雨水，这场雨没有产生地表径流。':'土层蓄满后，余下的雨仍能及时下渗，地表没有径流。':
        (firstMinute===0?'从下雨开始':('下了 '+fmt(firstMinute)+' 分钟后'))+'，每小时有 '+(rate-limit)+' 毫米水沿地面流走。'}</p>
      <small>{shorter===longer?
        (stored===60?'缩短下雨时间，土层的余量依然够用。':'蓄满后无法继续下渗，改变雨的时长只会改变出流的快慢。'):
        '保持同样的土层条件，把半小时的雨分散到 6 小时，径流从 '+fmt(shorter)+' 毫米减到 '+fmt(longer)+' 毫米。'}</small>
    </div>
    <div className="ws-toolbar"><span>参数为假设值。穿过土层的水还可能沿坡流走。</span><Reset reset={()=>set(firstRain)}/></div>
    <Method chapter="rain" refs={['loss','soil']}/>
  </section>
}

type LinesProps={
  series:number[][]; labels:string[]; unit:string; top:number; tick:number
  index:number; onChange:(n:number)=>void; min:number; period:string
}
// Dots and tick labels are HTML so they stay circular and legible, even
// when the narrow article column stretches the two SVG paths differently.
function Lines({series,labels,unit,top,tick,index,onChange,min,period}:LinesProps){
  const last=series[0].length-1
  const active=useRef<number|null>(null)
  const move=(e:PointerEvent<HTMLDivElement>)=>{
    const box=e.currentTarget.getBoundingClientRect()
    const next=Math.max(min,Math.min(last,Math.round((e.clientX-box.left)*last/box.width)))
    if(next!==index)onChange(next)
  }
  return <div className="ws-card ws-lines">
    <div className="ws-legend">
      <span>{unit}</span>
      {labels.map(name=><span key={name}><i/>{name}</span>)}
    </div>
    <div className="ws-plot" aria-hidden="true" onPointerDown={event=>{
      if(event.button!==0||!event.isPrimary)return
      active.current=event.pointerId
      event.currentTarget.setPointerCapture(event.pointerId)
      if(event.pointerType!=='touch')move(event)
    }} onPointerMove={event=>{if(active.current===event.pointerId)move(event)}}
      onPointerUp={event=>{if(active.current===event.pointerId)move(event)}} onLostPointerCapture={()=>{active.current=null}}>
      {[0,.25,.5,.75,1].map(y=><div key={y} className="ws-grid" style={{bottom:percent(y,1)}}><span>{fmt(y*top)}</span></div>)}
      {Array.from({length:1+last/tick},(_,i)=><span className="ws-x" key={i} style={{left:percent(i*tick,last)}}>
        {i*tick}{i*tick===last&&period}
      </span>)}
      <svg viewBox={'0 0 '+last+' 100'} preserveAspectRatio="none">
        {series.map((line,i)=><polyline key={i} points={line.map((v,j)=>j+','+(100-v/top*100)).join(' ')}
          fill="none" vectorEffect="non-scaling-stroke"/>)}
      </svg>
      <div className="ws-cursor" style={{left:percent(index,last)}}/>
      {series.map((line,i)=><i key={i} style={{left:percent(index,last),bottom:percent(line[index],top)}}/>)}
    </div>
    <Scale label={period==='天'?'雨停后的天数':'经过的年数'} text={index===0?'起点':index+' '+period}
      value={index} min={min} max={last} onChange={onChange}/>
  </div>
}

const volumeSeries=halves.map(h=>Array.from({length:lastDay+1},(_,day)=>release(day,h).left))
const names=['甲河','乙河']
function Baseflow(){
  const [day,set]=useLabState('baseflow-day',1,n=>input(n,1,lastDay))
  const records=halves.map(h=>release(day,h))
  const more=records[0].today>records[1].today?0:1
  return <section className="reading-experiment ws-lab" aria-label="比较两条河的基流">
    <h3>{copy.baseflow.title}</h3>
    <p>{copy.baseflow.lead}</p>
    <Lines series={volumeSeries} labels={['甲 · 3 天减半','乙 · 12 天减半']} unit="剩余水量（立方米）" top={initialVolume}
      index={day} tick={10} onChange={set} min={1} period="天"/>
    <div className="ws-options ws-duration ws-days" role="group" aria-label="选择雨停后的日子">
      {[1,3,9,12,30].map(d=><button key={d} onClick={()=>set(d)} aria-pressed={day===d}>{d} 天</button>)}
    </div>
    <div className="ws-reading" aria-live="polite">
      <p>第 {day} 天，<strong>{names[more]}得到的水更多</strong>。{more===0?'甲处的地下水流出得快，剩下的水也少得快。':'甲处的储量已经较少，乙处当天流出的水反而更多。'}</p>
      <div className="ws-pair">
        {records.map((record,i)=><div key={i}>
          <strong>{names[i]}当天流入</strong><b>{volume(record.today)} 立方米</b>
          <small>累计流入 {fmt(record.total)} 立方米</small>
          <small>地下还剩 {volume(record.left)} 立方米</small>
        </div>)}
      </div>
    </div>
    <Method chapter="baseflow" refs={['base','flow']}/>
  </section>
}

const closed=lakeHistory(100).states.map(s=>s.concentration)
function Lake(){
  const [years,change]=useLabState('lake-years',10,n=>input(n,0,lastYear))
  const [evap,set]=useLabState('lake-evap',50,n=>input(n,0,100)&&n%5===0)
  const {states,evaporated,outlet}=useMemo(()=>lakeHistory(evap),[evap])
  const {mass,concentration,saltOut}=states[years]
  return <section className="reading-experiment ws-lab" aria-label="湖泊的水量与盐量">
    <h3>{copy.lake.title}</h3>
    <p>{copy.lake.lead}</p>
    <Scale label="每年离开的水中，蒸发占" text={evap+'%'} max={100} step={5} value={evap} onChange={set}/>
    <div className="ws-options" role="group" aria-label="湖水的去向">
      {['全部流出','各占一半','全部蒸发'].map((label,i)=>
        <button key={i} aria-pressed={evap===i*50} onClick={()=>set(i*50)}>{label}</button>)}
    </div>
    <div className="ws-toolbar">
      <span>蒸发 {fmt(evaporated*100)} 万立方米</span><span>河流带走 {fmt(outlet*100)} 万立方米</span>
    </div>
    <Lines series={[states.map(s=>s.concentration),closed]} labels={['所选条件','全部蒸发']} unit="含盐量（克／升）"
      index={years} min={0} onChange={change} period="年" tick={10} top={2.4}/>
    <div aria-live="polite" className="ws-reading">
      <div className="ws-pair">
        <div><strong>{years===0?'起初':years+' 年后'}</strong><b>{fmt(concentration,3)} 克／升</b><small>湖中共有 {fmt(mass,0)} 吨盐</small></div>
        <div><strong>如果全部蒸发</strong><b>{fmt(closed[years],3)} 克／升</b><small>湖中共有 {fmt(closed[years]*100000,0)} 吨盐</small></div>
      </div>
      <p>{years===0?'两条线从同一点出发。湖水的初始含盐量与来水相同。':
        '第 '+years+' 年，河水带进 4,000 吨盐，流出时带走 '+fmt(saltOut,0)+' 吨。'+
        (evap===0?'每年进出的盐量相等，浓度不变。':evap===100?'湖里没有水流出，两条线重合。每年留下的盐都一样多。':
          '随着湖水变咸，同样多的出流水能带走更多盐，浓度上升得越来越慢。')}</p>
    </div>
    <Method chapter="lake" refs={['lake']}/>
  </section>
}

export default function WaterStorage({kind}:{kind:'water-balance-lab'|'baseflow'|'lake-salt'}){
  return kind==='water-balance-lab'?<Rain/>:kind==='baseflow'?<Baseflow/>:<Lake/>
}
