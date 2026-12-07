import {useEffect,useMemo,useRef,useState} from 'react'
import {LngLatBounds,Marker} from 'maplibre-gl'
import type {Feature,FeatureCollection,LineString} from 'geojson'
import AtlasMap,{type AtlasHandle} from './AtlasMap'
import {defaultDisplay,defaultLayers} from '../lib/storage'
import {distanceKm,useLocalJson} from '../lib/learning'
import type {DiscoveryQuestion} from '../lib/discovery-questions'
import type {Camera,ResolvedAppearance} from '../types'

type Coordinate=Camera['center']
const names={danjiangkou:'丹江口',xiangyang:'襄阳',wuhan:'武汉',yichang:'宜昌',hukou:'湖口',nanjing:'南京',estuary:'长江口'}
type Station=keyof typeof names
type Reach=Feature<LineString,{river:string;from:Station;to:Station}>
type Trace=FeatureCollection<Reach['geometry'],Reach['properties']>
const junction:Camera={center:[114.29454,30.56782],zoom:7.2}
const layers={...defaultLayers,mountains:false}
const traceLayers={...layers,rivers:false}
const noop=()=>{}
const notes:Record<Station,string>={
  danjiangkou:'这里是汉江示范河段的上游端。从丹江口向下游走，汉江流经襄阳，再进入江汉平原。',
  xiangyang:'汉江穿过襄阳，水流继续向东南，流向武汉。',
  wuhan:'汉江在武汉汇入长江。往上游走，可以进入汉江，也可以沿长江干流往宜昌；顺流而下则通往长江下游。',
  yichang:'长江在宜昌一带出峡。沿干流向下游走，经过曲折的荆江河段，抵达武汉。',
  hukou:'长江从湖口北侧经过。鄱阳湖水可从南面汇入长江，继续随干流向东。',
  nanjing:'长江穿过南京后继续向东，接近河口时江面渐宽，河道分汊。',
  estuary:'水路已抵达长江口。崇明等岛洲把河口分成几条水道，图中追踪的是通向东海的一条主水道。',
}
function distanceAlong(line:Coordinate[]){
  const cumulative=[0]
  for(let i=1;i<line.length;i++)cumulative.push(cumulative[i-1]+distanceKm(line[i-1],line[i]))
  return cumulative
}
function cursorOnLine(line:Coordinate[],distances:number[],fraction:number):Coordinate{
  const km=fraction*distances.at(-1)!
  const next=distances.findIndex(value=>value>=km)
  if(next<=0)return next===0?line[0]:line.at(-1)!
  const t=(km-distances[next-1])/(distances[next]-distances[next-1])
  return [line[next-1][0]+t*(line[next][0]-line[next-1][0]),line[next-1][1]+t*(line[next][1]-line[next-1][1])]
}

export default function DiscoveryQuestionMap({question,appearance,onExplore,onTrace}:{
  question:DiscoveryQuestion|null;appearance:ResolvedAppearance;onExplore:(camera:Camera)=>void;onTrace:()=>void
}){
  const [atlas,setAtlas]=useState<AtlasHandle|null>(null)
  const [status,setStatus]=useState('loading'),[attempt,setAttempt]=useState(0)
  const [choice,choose]=useState<number|null>(null)
  const [station,setStation]=useState<Station>('wuhan')
  const [leg,setLeg]=useState<{reach:Reach;up:boolean}|null>(null)
  const [progress,setProgress]=useState(100)
  const isRiver=!question||question.id==='wuhan'
  const reaches=useLocalJson<Trace>(isRiver?'data/river-trace/reaches.geojson':null)
  const initial=question?.camera??junction
  const position=useRef<Camera>(initial)
  const line=useMemo(()=>{
    if(!leg)return []
    const coordinates=leg.reach.geometry.coordinates as Coordinate[]
    return leg.up?[...coordinates].reverse():coordinates
  },[leg])
  const distances=useMemo(()=>distanceAlong(line),[line])
  const stations=useMemo(()=>{
    const result=new Map<Station,Coordinate>()
    for(const reach of reaches.data?.features??[]){
      const coords=reach.geometry.coordinates
      result.set(reach.properties.from,coords[0] as Coordinate)
      result.set(reach.properties.to,coords.at(-1)! as Coordinate)
    }
    return result
  },[reaches.data])
  const solved=question&&choice===question.answer

  useEffect(()=>{
    if(!atlas||!reaches.data)return
    const map=atlas.map
    map.addSource('guided-rivers',{type:'geojson',data:reaches.data})
    map.addLayer({id:'guided-rivers',type:'line',source:'guided-rivers',paint:{'line-color':'#277997','line-width':3.5}})
    map.addLayer({id:'guided-river-leg',type:'line',source:'guided-rivers',filter:['==',['get','from'],''],paint:{'line-color':'#ab4929','line-width':4.5}})
    return ()=>{
      if(!map.getStyle())return
      if(map.getLayer('guided-river-leg'))map.removeLayer('guided-river-leg')
      if(map.getLayer('guided-rivers'))map.removeLayer('guided-rivers')
      if(map.getSource('guided-rivers'))map.removeSource('guided-rivers')
    }
  },[atlas,reaches.data])
  useEffect(()=>{
    if(!atlas||!question)return
    const bounds=new LngLatBounds()
    for(const pin of question.pins)bounds.extend(pin.point)
    atlas.map.fitBounds(bounds,{padding:44,maxZoom:question.camera.zoom,duration:0})
  },[atlas,question])
  useEffect(()=>{
    if(!atlas||!question)return
    const markers=question.pins.map((pin,index)=>{
      const button=document.createElement('button')
      button.className='discovery-pin'
      button.textContent=solved?pin.name:String(index+1)
      button.setAttribute('aria-label',solved?pin.name:'选择地图上的 '+(index+1)+' 号位置')
      button.dataset.selected=String(choice===index)
      button.disabled=!!solved
      button.onclick=()=>choose(index)
      return new Marker({element:button}).setLngLat(pin.point).addTo(atlas.map)
    })
    return ()=>{for(const marker of markers)marker.remove()}
  },[atlas,question,choice,solved])
  useEffect(()=>{
    if(!atlas||question||!stations.size)return
    const markers=[...stations].map(([id,point])=>{
      const label=document.createElement('span')
      label.className='discovery-pin';label.textContent=names[id];label.dataset.selected=String(id===station)
      return new Marker({element:label,anchor:'bottom',offset:[0,-6]}).setLngLat(point).addTo(atlas.map)
    })
    return ()=>{for(const marker of markers)marker.remove()}
  },[atlas,stations,station,question])
  useEffect(()=>{
    if(!atlas||!leg||!line.length)return
    atlas.map.setFilter('guided-river-leg',['all',['==',['get','from'],leg.reach.properties.from],['==',['get','to'],leg.reach.properties.to]])
    const bounds=new LngLatBounds()
    for(const point of line)bounds.extend(point)
    atlas.map.fitBounds(bounds,{padding:45,duration:0})
  },[atlas,leg,line])
  useEffect(()=>{
    if(!atlas||!line.length)return
    const element=document.createElement('span')
    element.className='discovery-water-cursor'
    const marker=new Marker({element}).setLngLat(cursorOnLine(line,distances,progress/100)).addTo(atlas.map)
    return ()=>{marker.remove()}
  },[atlas,line,distances,progress])
  function travel(reach:Reach,up:boolean){
    setLeg({reach,up})
    setProgress(100)
    setStation(up?reach.properties.from:reach.properties.to)
  }
  const ready=!!atlas&&status==='ready'&&(!isRiver||!!reaches.data)
  function retry(){
    if(reaches.error)reaches.retry()
    if(!atlas){setStatus('loading');setAttempt(a=>a+1)}
    else void atlas.retry()
  }

  return <>
    <div className="discovery-map-stage" data-ready={ready} data-station={question?undefined:station}>
      <AtlasMap key={attempt} embedded appearance={appearance} camera={initial} display={defaultDisplay} layers={isRiver?traceLayers:layers} opacity={.48} selection={null}
        onReady={setAtlas} onStatus={setStatus} onCamera={camera=>{position.current=camera}} onCatalog={noop} onSelect={noop} onOnlineStatus={noop}/>
      <div className="discovery-map-zoom"><button aria-label="放大观察地图" disabled={!atlas} onClick={()=>atlas?.map.zoomIn()}>＋</button>
        <button aria-label="缩小观察地图" disabled={!atlas} onClick={()=>atlas?.map.zoomOut()}>−</button></div>
    </div>
    {(reaches.error||status!=='ready'&&status!=='loading')?<p role="alert">{reaches.error||status} <button onClick={retry}>重试观察地图</button></p>:
      !ready&&<p role="status">正在读取地图…</p>}
    {question?<><p>观察河湖、海岸和地形，选一个编号核对位置。</p>
      <div className="discovery-choices">{question.pins.map((pin,i)=><button key={pin.name} aria-pressed={choice===i} disabled={!ready||!!solved} onClick={()=>choose(i)}>{i+1}{solved?' · '+pin.name:' 号'}</button>)}</div>
      {choice!==null&&<p role="status">{solved?question.explanation:`这里是${question.pins[choice].name}。再看看其他位置。`}</p>}
      {solved&&question.id==='wuhan'&&<button className="secondary-button" onClick={onTrace}>从两江交汇处追踪水路</button>}</>:
      <><h3>{names[station]}</h3><p>{notes[station]}</p>
        {leg&&<><p className="discovery-distance">{names[leg.up?leg.reach.properties.to:leg.reach.properties.from]} → {names[station]} · 距本段起点约 {Math.round(distances.at(-1)!*progress/100)} / {Math.round(distances.at(-1)!)} 公里</p><label className="discovery-map-progress">{leg.up?'逆流':'顺流'}看这段水路
          <input type="range" min="0" max="100" aria-label="沿当前河段移动" aria-valuetext={'本段 '+progress+'%'} value={progress} onChange={event=>setProgress(Number(event.target.value))}/></label></>}
        <div className="discovery-choices" aria-label="选择水路">{reaches.data?.features.filter(reach=>reach.properties.from===station||reach.properties.to===station).map(reach=>{
          const up=reach.properties.to===station
          const to=up?reach.properties.from:reach.properties.to
          return <button key={to} disabled={!ready} onClick={()=>travel(reach,up)}>{up?'溯':'顺'}{reach.properties.river}至{names[to]}</button>
        })}</div>
      </>}
    <div className="discovery-dialog-footer">
      {question?<a href={question.source.url} target="_blank" rel="noreferrer">{question.source.title} ↗</a>:<a href={import.meta.env.BASE_URL+'data/river-trace/sources.json'} target="_blank" rel="noreferrer">水道数据与来源 ↗</a>}
      <button disabled={!ready} onClick={()=>onExplore(position.current)}>在主地图继续探索</button>
    </div>
    <small className="discovery-sources">地形与底图 © Natural Earth{isRiver&&<> · 河道 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>，2026-11-30</>}</small>
  </>
}
