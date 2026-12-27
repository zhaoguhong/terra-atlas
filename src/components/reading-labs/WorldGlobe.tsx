import {useMemo, useState} from 'react'
import {ArrowLeftRight, ArrowRight, RotateCcw} from 'lucide-react'
import text from '../../../data/reading/explore/world-globe.json'
import {useLabState} from '../../lib/lab-state'
import WorldGlobeSurface from './WorldGlobeSurface'
import {
  best, clamp, hemispheres, kilometres, latitude, longitude, opposite, percent, position, ring,
  type Kind, type Point,
} from './WorldGlobeModel'
import './WorldGlobe.css'

type Editor={point:Point;change:(p:Point)=>void;setChanging:(active:boolean)=>void}
const fromLat=(lat:number)=>(lat>0?'北纬 ':lat<0?'南纬 ':'')+Math.abs(lat)+'°'
const fromLon=(lon:number)=>(lon<0?'西经 ':lon>0?'东经 ':'')+Math.abs(lon)+'°'
const x=(lon:number)=>(lon+180)/3.6+'%'

function Range({point,change,setChanging,axis,limit,label}:Editor&{axis:keyof Point;limit:number;label:string}){
  const value=point[axis]
  return <label className="wg-range">
    <span>{label}</span>
    <input type="range" aria-label={label} aria-valuetext={axis==='lon'?fromLon(value):fromLat(value)}
      min={-limit} max={limit} step={1} value={value}
      onPointerDown={()=>setChanging(true)} onPointerUp={()=>setChanging(false)}
      onPointerCancel={()=>setChanging(false)} onLostPointerCapture={()=>setChanging(false)}
      onBlur={()=>setChanging(false)}
      onChange={e=>change({...point,[axis]:Number(e.target.value)})}/>
    <b>{axis==='lon'?longitude(value):latitude(value)}</b>
  </label>
}

const landPresets=[
  {name:'北半球',lat:90,lon:0},{name:'南半球',lat:-90,lon:0},{name:'陆地最多',...best},
]
function LandExperiment(editor:Editor){
  const {point,change}=editor
  const {front,back}=useMemo(()=>hemispheres(point),[point])
  return <>
    <div className="wg-presets" role="group" aria-label="选择半球">
      {landPresets.map(p=><button key={p.name} aria-pressed={point.lat===p.lat && (Math.abs(p.lat)===90 || point.lon===p.lon)}
        onClick={()=>change(p)}>{p.name}</button>)}
    </div>
    <Range {...editor} axis="lat" label="中心纬度" limit={90}/>
    <Range {...editor} axis="lon" label="中央经线" limit={180}/>
    <div className="wg-comparison">
      <div className="wg-legend"><span>半球面积</span><b>陆地</b><b>海洋</b></div>
      {[front,back].map((value,index)=><div className="wg-portion" key={index}>
        <div><span>{index?'背面半球':'眼前半球'}</span><strong>{percent(value)}</strong><span>{percent(1-value)}</span></div>
        <div className="wg-fill" aria-hidden="true"><i style={{width:value*100+'%'}}/></div>
      </div>)}
      <small>白线标出一半的位置</small>
    </div>
  </>
}

function SeaExperiment({point,change,setChanging}:Editor){
  const line=useMemo(()=>ring(point.lat),[point.lat])
  const {land,distance,other}=position(line,point.lon)
  const {full,sea,span}=line
  return <>
    <div className="wg-presets" role="group" aria-label="选择纬圈">
      {[-55,-60,-65,60].map(lat=><button key={lat} aria-label={fromLat(lat)} aria-pressed={point.lat===lat}
        onClick={()=>change({...point,lat})}>{latitude(lat)}</button>)}
    </div>
    <Range point={point} change={change} setChanging={setChanging} axis="lat" label="所选纬线" limit={85}/>
    <div className="wg-journey">
      <div className="wg-point">
        <span>沿线位置</span>
        <b>{longitude(point.lon)} · {land?'陆地':'海面'}</b>
      </div>
      <label className="wg-track">
        <span className="wg-belt" aria-hidden="true">
          {line.land.map(({from,to})=><i key={from} style={{left:x(from),width:(to-from)/3.6+'%'}}/>)}
          <b style={{left:x(point.lon)}}/>
        </span>
        <input type="range" aria-label="沿纬线选择经度" min={-180} max={180} step={.01} value={point.lon}
          aria-valuetext={fromLon(point.lon)+(land?'，陆地':'，海面')}
          onChange={e=>change({...point,lon:Number(e.target.value)})}/>
        <span className="wg-ticks" aria-hidden="true">
          <span>180°</span><span>90°W</span><span>0°</span><span>90°E</span><span>180°</span>
        </span>
      </label>
      <div className="wg-next">
        {distance===null ? <b>{land?'全圈都在陆地上':'沿线没有遇到陆地'}</b>:<>
          <span>向东约 {kilometres(distance)} 到海岸</span>
          <button onClick={()=>{if(other!==null)change({...point,lon:other})}}>下一段{land?'海面':'陆地'}<ArrowRight size={13}/></button>
        </>}
      </div>
    </div>
    <div className="wg-numbers">
      <div><span>纬圈全长</span><b>{kilometres(full)}</b></div>
      <div><span>海面合计</span><b>{kilometres(sea)}</b></div>
      <div><span>最长连续海面</span><b>{kilometres(span)}</b></div>
    </div>
  </>
}

function finding(ocean:boolean,point:Point) {
  const {lat,lon}=point
  if(ocean){
    const s=text.ocean,line=ring(lat)
    if(!line.land.length)return lat>0?s.arctic:s.circle
    if(!line.sea)return s.solid
    return lat===-55?s.north:lat===-65?s.south:lat===60?s.opposite:s.broken
  }
  const t=text.continent
  if(Math.abs(lat)===90)return t.polar
  if(Math.abs(lat-best.lat)<=3 && Math.abs(lon-best.lon)<=4)return t.best
  const sea=opposite(best)
  if(Math.abs(lat-sea.lat)<=5 && Math.abs(Math.abs(lon)-180)<12)return t.back
  if(lon>=30 && lon<=120 && lat>10)return t.start
  return t.hint
}

export default function WorldGlobe({kind}:{kind:Kind}) {
  return <Lab key={kind} ocean={kind==='ocean-globe'}/>
}

function Lab({ocean}:{ocean:boolean}){
  const copy=ocean?text.ocean:text.continent
  const initial=ocean?{lat:-60,lon:-67}:{lat:30,lon:100}
  const max=ocean?85:90
  const [point,setPoint]=useLabState(ocean?'ocean-globe':'continent-globe',initial,p=>
    p!=null&&Number.isInteger(p.lat)&&Math.abs(p.lat)<=max&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&
    (ocean?Math.round(p.lon*100)/100===p.lon:Number.isInteger(p.lon)))
  const [changing,setChanging]=useState(false)
  function change({lat,lon}:Point){
    const next={lat:clamp(Math.round(lat),-max,max),lon:clamp(ocean?Math.round(lon*100)/100:Math.round(lon),-180,180)}
    setPoint(prev=>prev.lat===next.lat && prev.lon===next.lon?prev:next)
  }
  const editor={point,change,setChanging}
  const flip=ocean?{...point,lat:-point.lat}:opposite(point)
  return <section className={'wg-lab '+(ocean?'wg-ocean':'wg-continent')} aria-label={copy.title}>
    <div className="wg-head">
      <h3>{copy.title}</h3>
      <button aria-label="还原地球仪" title="还原地球仪" onClick={()=>setPoint(initial)}><RotateCcw size={16}/></button>
    </div>
    <p>{copy.lead}</p>
    <div className="wg-lab-body">
      <div className="wg-view">
        <WorldGlobeSurface point={point} ocean={ocean} change={change} changing={changing}/>
        <div className="wg-caption">
          <span>{ocean?(point.lat<0?'南极上空':'北极上空'):'拖动或轻点地球'}</span>
          <button onClick={()=>change(flip)} disabled={!point.lat && ocean}><ArrowLeftRight size={14}/>
            {ocean?(point.lat<0?'换到北半球':'换到南半球'):'翻到背面'}
          </button>
        </div>
      </div>
      <div className="wg-actions">{ocean?<SeaExperiment {...editor}/>:<LandExperiment {...editor}/>}</div>
    </div>
    <p className="wg-finding">{finding(ocean,point)}</p>
    <details className="wg-notes">
      <summary>{ocean?'海环的长度怎样量？':'半球的海陆面积怎样算？'}</summary>
      <p>{copy.method}</p><p>{text.basis}</p>
      <ul>{text.sources.filter((_,i)=>i<2 || i===(ocean?3:2)).map(s=><li key={s.url}>
        <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>{s.license && ' · '+s.license}
      </li>)}</ul>
    </details>
  </section>
}
