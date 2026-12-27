import {ArrowRight,ArrowLeft,RotateCcw} from 'lucide-react'
import data from '../../../data/reading/explore/migration.json'
import {useLabState} from '../../lib/lab-state'
import {balance,initialFlows,limit,observed,validFlows,type Flows} from './MigrationModel'
import './Migration.css'

const number=(n:number)=>n.toLocaleString('zh-CN')
const sign=(n:number)=>(n>0?'+':n<0?'−':'')+number(Math.abs(n))
const tone=(n:number)=>n<0?'mg-minus':n>0?'mg-plus':''
const pct=(n:number)=>n/limit*100+'%'

function describe({place,natural,net,gross,growth,changed}:ReturnType<typeof balance>){
  if(!changed)return place.reading
  if(!gross)return '若没有人迁入或迁出，全年人口的增减只取决于出生和死亡。'
  if(net===place.net){
    const change=gross-place.arrivals-place.departures
    const word=change>0?'增加':'减少'
    return '两边各'+word+'了 '+number(Math.abs(change)/2)+' 人次，合计'+word+' '+number(Math.abs(change))+' 人次。净迁移和次年初人口都和原来一样。'
  }
  if(!net)return '迁入和迁出一样多，净迁移为零。全年人口的变化等于自然增减。'
  if(!growth)return natural>0?'净迁出恰好抵消自然增加。虽然有更多人搬走，次年初人口仍和年初相同。':
    '净迁入恰好补足自然减少。虽然有更多人搬来，次年初人口仍和年初相同。'
  if(!natural)return '出生和死亡人数相等。迁入比迁出多，人口就增加，反过来就减少。'
  if(net*natural>0)return net>0?'迁入比迁出多，出生也比死亡多，两项都在增加人口。':
    '迁出比迁入多，死亡也比出生多，两项都在减少人口。'
  const larger=Math.abs(net)>Math.abs(natural)
  return (larger?(net>0?'净迁入多于自然减少':'净迁出多于自然增加'):
    (natural>0?'自然增加多于净迁出':'自然减少多于净迁入'))+'，全年人口'+(growth>0?'增加':'减少')+number(Math.abs(growth))+' 人。'
}

function FlowSlider({enter,value,source,set}:{enter:boolean;value:number;source:number;set:(v:number)=>void}){
  const name=enter?'迁入':'迁出'
  const Icon=enter?ArrowRight:ArrowLeft
  return <label className={'mg-flow '+(enter?'mg-plus':'mg-minus')}>
    <span className="mg-name"><Icon size={17} aria-hidden="true"/>{name}</span>
    <span className="mg-track">
      <span aria-hidden="true"><i style={{width:pct(value)}}/><b style={{left:pct(source)}}/></span>
      <input type="range" min={0} max={limit} value={value} aria-label={name+'人次'}
        aria-valuetext={number(value)+' 人次，原数 '+number(source)+' 人次'} onChange={e=>set(Number(e.target.value))}/>
    </span>
    <span className="mg-count"><strong>{value}</strong> 人次</span>
  </label>
}

export default function Migration(){
  const [flows,choose]=useLabState<Flows>('migration',initialFlows,validFlows)
  const {id,arrivals,departures}=flows
  const result=balance(flows)
  const {place,gross,net,natural,growth,end,changed,steady}=result
  const sumText=number(gross)+' 人次'
  return <section className="reading-experiment mg-lab" aria-label={data.title}>
    <h3>{data.title}</h3>
    <p>{data.lead}</p>
    <div className="mg-presets" role="group" aria-label="挪威市镇">
      {data.places.map(p=><button key={p.id} type="button" aria-pressed={p.id===id}
        onClick={()=>{if(p.id!==id)choose(observed(p))}}>{p.name}</button>)}
    </div>
    <div className="mg-inputs">
      <div className="mg-mode">
        <b className={changed?'mg-changed':''}>{changed?'教学假设':'2024 年统计'}</b>
        <span>{place.original}</span>
        <button type="button" onClick={()=>choose(observed(place))} disabled={!changed}>
          <RotateCcw size={14} aria-hidden="true"/>恢复原数
        </button>
      </div>
      <FlowSlider enter value={arrivals} source={place.arrivals} set={v=>choose({...flows,arrivals:v})}/>
      <FlowSlider enter={false} value={departures} source={place.departures} set={v=>choose({...flows,departures:v})}/>
      <div className="mg-actions">
        <button type="button" disabled={!gross} onClick={()=>choose({id,arrivals:0,departures:0})}>无人迁移</button>
        <button type="button" disabled={Math.max(arrivals,departures)+50>limit}
          onClick={()=>choose({id,arrivals:arrivals+50,departures:departures+50})}>各加 50 人次</button>
        <button type="button" disabled={!growth} onClick={()=>choose(steady)}>让人口持平</button>
      </div>
    </div>
    <div className="mg-account" aria-live="polite" aria-atomic="true">
      <div className="mg-row">
        <span>迁移总量</span><span>{arrivals} ＋ {departures}</span><strong>{sumText}</strong>
      </div>
      <div className="mg-row">
        <span>净迁移</span><span>{arrivals} − {departures}</span><strong className={tone(net)}>{sign(net)} 人</strong>
      </div>
      <div className="mg-row">
        <span>自然增减</span><span>出生 {place.births} − 死亡 {place.deaths}</span>
        <strong className={tone(natural)}>{sign(natural)} 人</strong>
      </div>
      <div className="mg-equation">全年增减 ＝ 净迁移 ＋ 自然增减</div>
      <div className="mg-year">
        <span>2024 年初<span><b>{number(place.start)}</b> 人</span></span>
        <span>全年增减<span><b className={tone(growth)}>{sign(growth)}</b> 人</span></span>
        <span>{changed?'假设次年初':'2025 年初'}<span><b>{number(end)}</b> 人</span></span>
      </div>
    </div>
    <p className="mg-caption">{describe(result)}</p>
    <details className="mg-notes">
      <summary>迁移怎样计数，人口怎样核对？</summary>
      <p>{data.period}</p><p>{data.balance}</p><p>{data.exercise}</p>
      <p>{data.processing}</p>
      <ul>
        {data.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}
        <li><a href={data.input.url} target="_blank" rel="noreferrer">原表三地数据（JSON-stat）</a></li>
      </ul>
    </details>
  </section>
}
