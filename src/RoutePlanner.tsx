import type {Map as LibreMap} from 'maplibre-gl'
import {lazy,Suspense,useEffect,useMemo,useRef,useState,useId} from 'react'
import {ArrowRight,ArrowUpDown,ChevronDown,ChevronUp,ChartNoAxesCombined,Download,Crosshair,Map,MapPin,Mountain,Pause,Play,Plus,RotateCcw,Share2,X} from 'lucide-react'

import {createSearchIndex,type SearchIndex,normalize} from './lib/search'
import {coordinateLabel,formatRouteKm,maxRouteLatitude,maxWaypoints,parseRouteCoordinate,readRouteTerrain,sampleRoute,terrainSummary,terrainCredit,terrainSource,validRoutePoint,type RoutePoint,type RouteSample} from './lib/route-profile'
import {cityNames,cityPath,cityPlaces,type CityData} from './lib/city-search'
import {namedRiver} from './lib/river-names'
import {readLocalJson} from './lib/learning'
import {fitPlannerRoute} from './lib/route-camera'
import {greatCircleRoute,type Coordinate} from './lib/measure'
import LoadBoundary from './components/LoadBoundary'
import RoutePlannerProfile from './components/RoutePlannerProfile'
import RouteDetails,{meters} from './components/RouteDetails'

import './routes.css'
import './atlas-route.css'

const RoutePlannerMap=lazy(()=>import('./components/RoutePlannerMap'))
const base=import.meta.env.BASE_URL
type Place = RoutePoint & {aliases:string[]}
type GazetteerEntry = {id:string;name:string;nameEn?:string;aliases?:string[];center:Coordinate}
const emptyPoints=(): (RoutePoint|null)[]=>[null,null]
function readRoute(embedded:boolean): (RoutePoint|null)[] {
  try{
    const value=JSON.parse((embedded?sessionStorage.getItem('atlas-map-route'):new URLSearchParams(location.hash.slice(1)).get('points'))||'null')
    if(Array.isArray(value)&&value.length>=2&&value.length<=maxWaypoints+2&&value.every(item=>item===null||validRoutePoint(item)))
      return value.map((p:RoutePoint|null)=>p&&({name:p.name,coordinate:p.coordinate}))
  }catch{/* The empty editor is usable when a link has invalid coordinates. */}
  return emptyPoints()
}
type RetainedRoute={points:RoutePoint[];samples:RouteSample[]}
function readRetained(embedded:boolean):RetainedRoute|null {
  try{
    const value=embedded?JSON.parse(sessionStorage.getItem('atlas-route-reference')||'null'):history.state?.routeReference
    if(!Array.isArray(value?.points)||value.points.length<2||value.points.length>maxWaypoints+2||!value.points.every(validRoutePoint))return null
    const expected=sampleRoute(value.points.map((point:RoutePoint)=>point.coordinate),value.sampling==='adaptive'?'adaptive':'legacy')
    if(!expected.length||!Array.isArray(value.elevations)||value.elevations.length!==expected.length||
      !value.elevations.every((v:unknown)=>v===null||Number.isFinite(v))||!value.elevations.some(Number.isFinite))return null
    return {points:value.points,samples:expected.map((sample,i)=>({...sample,elevation:value.elevations[i]}))}
  }catch{return null}
}
function loadPlaces(){
  return Promise.allSettled([
    readLocalJson<GazetteerEntry[]>('data/gazetteer.json'),
    readLocalJson<CityData>(cityPath),
  ]).then(([gazetteer,cities])=>{
    const entries:GazetteerEntry[]=[
      ...(cities.status==='fulfilled'?cityPlaces(cities.value).flatMap(p=>p.center?[{id:p.id,name:p.name,aliases:cityNames(p),center:p.center}]:[]):[]),
      ...(gazetteer.status==='fulfilled'?gazetteer.value.map(namedRiver):[]),
    ]
    const seen=new Set<string>()
    const places:Place[]=[]
    for(const {name,nameEn,aliases,center} of entries){
      const point={name,coordinate:center}
      if(!validRoutePoint(point))continue
      const key=name+coordinateLabel(center)
      if(seen.has(key))continue
      seen.add(key)
      places.push({...point,aliases:[nameEn||'',...(aliases||[])]})
    }
    return {index:createSearchIndex(places,place=>[place.name,...place.aliases]),failed:gazetteer.status==='rejected'||cities.status==='rejected'}
  })
}
function suggestions(index:SearchIndex<Place>,query:string){
  const text=normalize(query.trim())
  if(!text)return []
  const matches=index.filter(place=>place.terms.some(term=>term.includes(text)))
  const rank=(item:typeof matches[number])=>item.terms.includes(text)?0:item.terms.some(term=>term.startsWith(text))?1:2
  return matches.sort((a,b)=>rank(a)-rank(b)).slice(0,6).map(place=>place.value)
}
function PointEditor({label,point,index,active,loading,failed,onSelect,onMap,onRemove,ordinal}:{
  label:string;ordinal:string;point:RoutePoint|null;index:SearchIndex<Place>;active:boolean;loading:boolean;failed:boolean
  onSelect:(point:RoutePoint)=>void;onMap:()=>void;onRemove?:()=>void
}){
  const suggestionId=useId()
  const [query,setQuery]=useState('')
  const [editing,setEditing]=useState(false)
  const [highlight,setHighlight]=useState(-1)
  const text=editing?query:point?.name||''
  const results=useMemo(()=>editing?suggestions(index,query):[],[editing,index,query])
  const coordinate=editing?parseRouteCoordinate(query):null
  const options:RoutePoint[]=coordinate?[{name:coordinateLabel(coordinate),coordinate}]:results
  useEffect(()=>{
    if(editing&&highlight>=0)document.getElementById(suggestionId)?.children[highlight]?.scrollIntoView({block:'nearest'})
  },[editing,highlight,suggestionId])
  function choose(place:RoutePoint){
    // Persist the place and its coordinates, independently of the place index.
    onSelect({name:place.name,coordinate:place.coordinate});setEditing(false)
  }
  return <div className="planner-point" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setEditing(false)}}>
    <label><i className="planner-node" aria-hidden="true">{ordinal}</i><span>{label}</span>
      <input type="text" value={text} autoComplete="off" aria-controls={editing&&query.trim()?suggestionId:undefined} placeholder="地名或经度, 纬度"
        onFocus={()=>{setEditing(true);setQuery(point?.name||'');setHighlight(-1)}}
        onChange={event=>{setQuery(event.target.value);setHighlight(-1)}}
        onKeyDown={event=>{
          if(event.nativeEvent.isComposing)return
          if(event.key==='Escape'){setEditing(false);event.currentTarget.blur();return}
          if(!options.length)return
          if(event.key==='ArrowDown'){event.preventDefault();setHighlight(i=>Math.min(i+1,options.length-1))}
          if(event.key==='ArrowUp'){event.preventDefault();setHighlight(i=>Math.max(i-1,0))}
          if(event.key==='Enter'){event.preventDefault();choose(options[Math.max(0,highlight)]);event.currentTarget.blur()}
        }}/>
    </label>
    <button className="planner-icon" aria-label={'在地图选'+label} aria-pressed={active} title={'在地图选'+label} onClick={onMap}><MapPin size={17}/></button>
    {onRemove&&<button className="planner-icon" aria-label={'删除'+label} onClick={onRemove}><X size={16}/></button>}
    <span className="planner-sr" role="status">{editing&&highlight>=0&&options[highlight]?options[highlight].name+'，'+coordinateLabel(options[highlight].coordinate):''}</span>
    {editing&&query.trim()&&<div className="planner-results" id={suggestionId}>
      {options.length?options.map((option,i)=><button type="button" key={option.name+option.coordinate.join(',')} data-highlight={i===highlight} onClick={()=>choose(option)}>
        <span>{coordinate?'使用此坐标':option.name}</span><small>{coordinateLabel(option.coordinate)}</small>
      </button>):<p>{loading?'正在加载地名…':failed?'部分地名索引暂不可用，可输入坐标或在地图上选点。':'未找到地名。也可以用经度、纬度或地图选点。'}</p>}
    </div>}
  </div>
}

type Props={appearance:'dark'|'light';host?:LibreMap|null;open?:boolean;onCollapse?:()=>void}
export default function RoutePlanner({appearance,host,open=true,onCollapse}:Props){
  const panel=useRef<HTMLElement>(null)
  const embedded=host!==undefined
  const [points,setPoints]=useState(()=>readRoute(embedded))
  const [reference,setReference]=useState(()=>readRetained(embedded))
  function retain(value:RetainedRoute|null){
    setReference(value)
    const saved=value&&{sampling:'adaptive',points:value.points,elevations:value.samples.map(sample=>sample.elevation)}
    try{
      if(!embedded)history.replaceState({...history.state,routeReference:saved},'')
      else if(saved)sessionStorage.setItem('atlas-route-reference',JSON.stringify(saved))
      else sessionStorage.removeItem('atlas-route-reference')
    }catch{/* The comparison remains available in memory. */}
  }
  const [section,setSection]=useState<'points'|'profile'>(()=>points.every(Boolean)?'profile':'points')
  const [active,setActive]=useState<number|null>(()=>{const missing=points.indexOf(null);return missing===-1?null:missing})
  const [loaded,setLoaded]=useState<{index:SearchIndex<Place>;failed:boolean}>()
  const [placesAttempt,reloadPlaces]=useState(0)
  const [profile,setProfile]=useState<{base:RouteSample[];samples:RouteSample[]}>()
  const [position,inspect]=useState(0)
  const [retry,setRetry]=useState<{base:RouteSample[];previous:RouteSample[]}>()
  const [preview,setPreview]=useState<number|null>(null)
  const [playing,setPlaying]=useState(false)
  useEffect(()=>{
    if(embedded&&open)panel.current?.focus({preventScroll:true})
    if(!open)setPlaying(false)
  },[embedded,open])
  const [showWaypoints,setShowWaypoints]=useState(true)
  const [copied,setCopied]=useState(false)
  const shareDialog=useRef<HTMLDialogElement>(null)
  const [shareUrl,setShareUrl]=useState('')
  useEffect(()=>{
    if(!copied)return
    const timer=window.setTimeout(()=>setCopied(false),2500)
    return ()=>window.clearTimeout(timer)
  },[copied])

  useEffect(()=>{
    let live=true
    void loadPlaces().then(value=>{if(live)setLoaded(value)}).catch(()=>{
      if(live)setLoaded({index:[],failed:true})
    })
    return()=>{live=false}
  },[placesAttempt])
  useEffect(()=>{
    if(embedded){
      try{
        if(points.some(Boolean))sessionStorage.setItem('atlas-map-route',JSON.stringify(points))
        else sessionStorage.removeItem('atlas-map-route')
      }catch{/* The active route can still be edited without browser storage. */}
      return
    }
    const hash=points.some(Boolean)||points.length>2
      ?'#'+new URLSearchParams({points:JSON.stringify(points)}).toString()
      :''
    if(location.hash!==hash)history.replaceState(history.state,'',location.pathname+location.search+hash)
  },[points,embedded])
  const samples=useMemo(()=>points.every((point):point is RoutePoint=>point!==null)?sampleRoute(points.map(point=>point.coordinate)):[],[points])
  useEffect(()=>{
    if(!samples.length)return
    const abort=new AbortController()
    const input=retry?.base===samples?retry.previous:samples
    void readRouteTerrain(input,abort.signal).then(data=>{
      if(!abort.signal.aborted)setProfile({base:samples,samples:data})
    }).catch(()=>{
      if(!abort.signal.aborted)setProfile({base:samples,samples:input})
    })
    return ()=>abort.abort()
  },[samples,retry])
  const terrain=profile?.base===samples?profile.samples:null
  function retryMissing(){
    if(terrain){setRetry({base:samples,previous:terrain});setProfile(undefined)}
  }
  const summary=useMemo(()=>terrainSummary(terrain||samples),[terrain,samples])
  const outsideCoverage=useMemo(()=>samples.filter(s=>Math.abs(s.coordinate[1])>maxRouteLatitude).length,[samples])
  const usable=summary.valid>0
  const incomplete=usable&&summary.valid!==terrain!.length
  const distance=samples.at(-1)?.km
  const activePoint=active===null?null:nameFor(active)
  const currentIndex=preview??position
  const currentSample=(terrain||samples)[currentIndex]
  const peaks=summary.highest===summary.lowest?[summary.highest]:[summary.highest,summary.lowest]
  const placed=useMemo(()=>points.filter((point):point is RoutePoint=>!!point),[points])
  const waypoints=points.length-2
  const smallScreen=()=>matchMedia('(max-width: 760px)').matches

  useEffect(()=>{
    if(!playing||!samples.length)return
    const start=position
    const origin=performance.now()
    const duration=Math.max(500,15000*(1-samples[start].km/samples.at(-1)!.km))
    let frame=0,index=start
    function tick(now:number){
      const fraction=Math.min(1,(now-origin)/duration)
      const target=samples[start].km+(samples.at(-1)!.km-samples[start].km)*fraction
      while(index<samples.length-1&&samples[index+1].km<=target)index++
      inspect(index)
      if(fraction<1)frame=requestAnimationFrame(tick)
      else setPlaying(false)
    }
    const pauseOnHide=()=>{if(document.hidden)setPlaying(false)}
    document.addEventListener('visibilitychange',pauseOnHide)
    frame=requestAnimationFrame(tick)
    return ()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',pauseOnHide)}
  // Playback starts from the position captured when the user presses Play.
  },[playing,samples])

  function nameFor(index:number){return index===0?'起点':index===points.length-1?'终点':`途经点 ${index}`}
  function scrollTo(id:string){
    document.getElementById(id)?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
  function seek(index:number){setPlaying(false);setPreview(null);inspect(index)}
  function choose(index:number,point:RoutePoint){
    const next=points.map((previous,i)=>i===index?point:previous)
    changePoints(next)
    if(embedded&&next.every(Boolean))setSection('profile')
  }
  function changePoints(updated:(RoutePoint|null)[]){
    setPoints(updated);seek(0);setCopied(false)
    const missing=updated.indexOf(null)
    setActive(missing===-1?null:missing)
    if(missing!==-1)setSection('points')
  }
  function selectOnMap(index:number){
    const chosen=active===index&&!smallScreen()?null:index
    setActive(chosen)
    if(!embedded&&chosen!==null&&smallScreen())scrollTo('planner-map')
  }
  function mapPick(coordinate:Coordinate){
    if(active!==null)choose(active,{coordinate,name:coordinateLabel(coordinate)})
  }
  function moveWaypoint(index:number,offset:number){
    const reordered=[...points];
    [reordered[index],reordered[index+offset]]=[reordered[index+offset],reordered[index]]
    changePoints(reordered)
  }
  function togglePlay(){
    if(playing){setPlaying(false);return}
    setPreview(null)
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){
      seek(position===samples.length-1?0:samples.length-1)
      return
    }
    if(position===samples.length-1)inspect(0)
    setPlaying(true)
  }
  function exportRoute(){
    if(distance===undefined)return
    const line={type:'Feature',properties:{name:placed.map(p=>p.name).join(' — '),distanceKm:distance},geometry:{type:'MultiLineString',coordinates:greatCircleRoute(placed.map(p=>p.coordinate))}}
    const stops=placed.map(({name,coordinate},i)=>({type:'Feature',properties:{name,order:i+1},geometry:{type:'Point',coordinates:coordinate}}))
    const url=URL.createObjectURL(new Blob([JSON.stringify({type:'FeatureCollection',features:[line,...stops]})],{type:'application/geo+json'}))
    const link=document.createElement('a')
    link.href=url;link.download='terra-atlas-route.geojson';link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  async function share(){
    const link=new URL(base+'routes/',location.origin)
    link.hash=new URLSearchParams({points:JSON.stringify(points)}).toString()
    const url=embedded?link.href:location.href
    try{await navigator.clipboard.writeText(url);setCopied(true)}
    catch {setShareUrl(url);shareDialog.current?.showModal()}
  }
  function pointEditor(index:number){
    const point=points[index],waypoint=index>0&&index<points.length-1
    return <PointEditor label={nameFor(index)} ordinal={index===0?'A':index===points.length-1?'B':String(index)}
      point={point} index={loaded?.index||[]} active={active===index} loading={!loaded} failed={!!loaded?.failed}
      onSelect={value=>{
        choose(index,value)
        if(host)requestAnimationFrame(()=>fitPlannerRoute(host,points.map((old,i)=>i===index?value:old).filter((p):p is RoutePoint=>!!p),panel.current))
      }} onMap={()=>selectOnMap(index)}
      onRemove={waypoint?()=>changePoints(points.filter((_,i)=>i!==index)):undefined}/>
  }

  const Wrapper=embedded?'aside':'div'
  const Body=embedded?'div':'main'
  return <Wrapper ref={element=>{panel.current=element}} tabIndex={embedded?-1:undefined} className={embedded?'atlas-route-panel planner panel':'route-page planner'} hidden={embedded&&!open} aria-label={embedded?'地图路线编辑器':undefined} data-section={distance===undefined?'points':section}>
    {embedded&&<div className="atlas-route-heading">
      <div><Mountain size={19}/><h2>画路线</h2></div>
      <button aria-label="收起路线，继续探索地图" onClick={onCollapse}><ChevronDown size={16}/> 收起</button>
    </div>}
    {embedded&&<div className="atlas-route-tabs">
      <button aria-pressed={section==='points'||distance===undefined} onClick={()=>setSection('points')}><MapPin size={15}/>路线选点</button>
      <button disabled={distance===undefined} aria-pressed={section==='profile'&&distance!==undefined} onClick={()=>setSection('profile')}><ChartNoAxesCombined size={15}/>地形剖面</button>
    </div>}
    {!embedded&&<>
    <header className="route-header"><div className="route-header-in">
      <a className="route-brand" href={base} aria-label="山河图首页"><span><Mountain size={24}/></span><b>山河图<small>TERRA ATLAS</small></b></a>
      <nav aria-label="浏览方式"><a href={base}>看地图</a><a href={base+'topics/'}>学主题</a></nav>
    </div></header></>}
    <Body className="planner-main">
      {!embedded&&<h1 className="planner-sr">走路线</h1>}
      <div className="planner-layout">
        <section className="planner-controls" id="planner-points" aria-label="路线选点">
          <div className="planner-panel-title"><h2>路线选点</h2>
            <div><a className="planner-example" href={base+'routes/qinling/'}>示例 · 翻过秦岭 <ArrowRight size={13}/></a>
              <button className="planner-icon" aria-label="反向路线" title="反向路线" disabled={!points.every(Boolean)} onClick={()=>changePoints([...points].reverse())}><ArrowUpDown size={17}/></button>
              <button className="planner-icon" aria-label="清空路线" title="清空路线" disabled={!points.some(Boolean)} onClick={()=>{retain(null);changePoints(emptyPoints())}}><RotateCcw size={17}/></button></div>
          </div>
          {loaded?.failed&&<p className="planner-prompt" role="status">部分地名未加载，可用坐标或地图选点。<button onClick={()=>{setLoaded(undefined);reloadPlaces(n=>n+1)}}>重试地名</button></p>}
          <div className="planner-points">
            {pointEditor(0)}
            {waypoints>0&&<div className="planner-waypoints">
              <button className="planner-waypoint-toggle" aria-expanded={showWaypoints} onClick={()=>setShowWaypoints(value=>!value)}>
                {showWaypoints?<ChevronUp size={14}/>:<ChevronDown size={14}/>} {waypoints} 个途经点
              </button>
              {showWaypoints&&<div className="planner-waypoint-list">{points.slice(1,-1).map((_,i)=><div className="planner-waypoint-row" key={i}>
                {pointEditor(i+1)}
                {waypoints>1&&<div className="planner-waypoint-order">
                  <button aria-label={`上移途经点 ${i+1}`} disabled={i===0} onClick={()=>moveWaypoint(i+1,-1)}><ChevronUp size={14}/></button>
                  <button aria-label={`下移途经点 ${i+1}`} disabled={i===waypoints-1} onClick={()=>moveWaypoint(i+1,1)}><ChevronDown size={14}/></button>
                </div>}
              </div>)}</div>}
            </div>}
            {pointEditor(points.length-1)}
          </div>
          <div className="planner-edit-actions">
            <button className="planner-add" disabled={!points.every(Boolean)||waypoints>=maxWaypoints} onClick={()=>{
              setShowWaypoints(true);changePoints([...points.slice(0,-1),null,points.at(-1)!])
            }}><Plus size={16}/> 添加途经点</button>
            <button className="planner-add" onClick={exportRoute} disabled={distance===undefined}><Download size={15}/> 导出 GeoJSON</button>
            <button className="planner-add" onClick={share} disabled={distance===undefined}><Share2 size={15}/> {copied?'链接已复制':'分享路线'}</button>
          </div>
          {points.every(Boolean)&&distance===undefined&&<p className="planner-prompt" role="status">请至少选择两个不同的位置。</p>}
          <span className="planner-sr" role="status">{copied?'路线链接已复制。':''}</span>
        </section>
        <section className="planner-map-panel" id="planner-map" aria-label="沿线地图">
          <LoadBoundary label="路线地图"><Suspense fallback={<div className="planner-map-status" role="status">正在打开地图…</div>}>
            <RoutePlannerMap host={host} editing={open} reference={reference?.points} points={points} inspected={open?currentSample?.coordinate||null:null} choosing={activePoint} dark={appearance==='dark'} onPick={mapPick} onEdit={updated=>{setShowWaypoints(true);changePoints(updated)}} onCancel={()=>setActive(null)}/>
          </Suspense></LoadBoundary>
          <div className="planner-map-footer">
            <span><Crosshair size={15}/> {currentSample?coordinateLabel(currentSample.coordinate):'拖动地图查看其他地区'}</span>
            {distance!==undefined&&<button onClick={togglePlay}>
              {playing?<Pause size={15}/>:<Play size={15}/>} {playing?'暂停行进':position===samples.length-1?'重播路线':'沿线播放'}
            </button>}
          </div>
        </section>
        <section className="planner-result" id="planner-profile" aria-label="路线地形结果">
          {distance!==undefined&&<dl className="planner-stats">
            <div><dt>球面路线长度</dt><dd>{formatRouteKm(distance)} <small>公里</small></dd></div>
            <div><dt>最高样点</dt><dd><button disabled={!usable} title="定位最高样点" onClick={()=>seek(summary.highest)}>{meters(terrain?.[summary.highest]?.elevation)}</button></dd></div>
            <div><dt>最低样点</dt><dd><button disabled={!usable} title="定位最低样点" onClick={()=>seek(summary.lowest)}>{meters(terrain?.[summary.lowest]?.elevation)}</button></dd></div>
          </dl>}
          {(usable||reference&&samples.length>0)&&<RoutePlannerProfile reference={reference?.samples} samples={terrain??samples} index={currentIndex} selectedIndex={position} peakIndices={usable?peaks:[]} onInspect={seek} onPreview={setPreview}/>}
          {(usable||reference)&&<div className="planner-reference">
            {reference?<><p><b>实线</b> 当前路线　<b>虚线</b> 已保留路线 · {formatRouteKm(reference.samples.at(-1)!.km)} 公里</p>
              <button className="planner-add" onClick={()=>retain(null)}>移除对照</button></>:
              <button className="planner-add" onClick={()=>retain({points:placed,samples:terrain!})}><Plus size={15}/>保留剖面，再改线对照</button>}
          </div>}
          {!usable&&<div className="planner-placeholder">
            <h2>沿线地形剖面</h2>
            <p role="status">{distance===undefined?'选好路线后，这里会显示沿途的高程。':!terrain?'正在读取沿线高程…':'沿线高程暂不可用。地图上的路线和距离仍可查看。'}</p>
            {terrain&&<button onClick={retryMissing}>重新读取高程</button>}
          </div>}
          {incomplete&&<p className="planner-source">图中空白表示高程缺失。{outsideCoverage>0&&'高纬路段超出地图和高程瓦片覆盖范围。'}{summary.valid+outsideCoverage<samples.length&&<button onClick={retryMissing}>重新读取</button>}</p>}
          {distance!==undefined&&<RouteDetails points={placed} samples={terrain||samples} summary={summary} onLocate={seek}/>}
          <div className="planner-source">选点之间沿球面最短弧取样。实际道路会绕行，也可能穿隧道或经过桥梁。剖面显示沿线地表，海域可能显示海床高程。 <a href={terrainSource} target="_blank" rel="noreferrer">{terrainCredit}</a></div>
        </section>
      </div>
    </Body>
    {!embedded&&<nav className="planner-mobile-nav" aria-label="路线快捷操作">
      <button onClick={()=>scrollTo('planner-points')}><MapPin size={17}/> 选点</button>
      <button onClick={()=>scrollTo('planner-map')}><Map size={17}/> 地图</button>
      <button onClick={()=>scrollTo('planner-profile')}><ChartNoAxesCombined size={17}/> 剖面</button>
    </nav>}
    <dialog className="route-dialog planner-share" ref={shareDialog} aria-labelledby="planner-share-title">
      <article><div><h2 id="planner-share-title">分享路线</h2><button aria-label="关闭分享" onClick={()=>shareDialog.current?.close()}><X size={18}/></button></div>
        <label>复制这个链接，就能打开相同的路线。
          <input aria-label="路线链接" value={shareUrl} readOnly autoFocus onFocus={event=>event.currentTarget.select()}/>
        </label>
      </article>
    </dialog>
  </Wrapper>
}
