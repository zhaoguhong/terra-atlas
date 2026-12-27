import {pageHistory} from './lib/page-history'
import type {Map as LibreMap} from 'maplibre-gl'
import {lazy,Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState,useId} from 'react'
import {ArrowRight,ArrowUpDown,Bookmark,ChevronDown,ChevronUp,ChartNoAxesCombined,Download,Crosshair,Map,MapPin,Mountain,Pause,Play,Plus,Redo2,Share2,Trash2,Undo2,X} from 'lucide-react'

import {createSearchIndex,type SearchIndex,normalize,routeSuggestions} from './lib/search'
import {coordinateLabel,formatRouteKm,maxWaypoints,missingSections,nearestLegSample,nearestRouteSample,parseRouteCoordinate,pinnedRoute,planRouteTerrain,readRouteTerrain,routeStops,sampleRoute,terrainSummary,terrainCredit,terrainSource,validRoutePoint,type RoutePoint,type RouteSample} from './lib/route-profile'
import {byCityRank,cityNames,cityPath,type CityData} from './lib/city-search'
import {namedRiver} from './lib/river-names'
import {readLocalJson} from './lib/learning'
import {fitPlannerRoute} from './lib/route-camera'
import {parseRouteQuery,restorePins,routeQuery} from './lib/route-link'
import type {Coordinate} from './lib/measure'
import type {RouteData,SavedRoute} from './lib/route-data'
import type {PreferenceWriter} from './lib/storage'
import {useRouteHillshade} from './components/useRouteHillshade'
import {useRouteHistory} from './components/useRouteHistory'
import LoadBoundary from './components/LoadBoundary'
import RoutePlannerProfile from './components/RoutePlannerProfile'
import RouteDetails,{meters} from './components/RouteDetails'
import examples from './data/route-examples.json'
import riverPoints from './data/route-river-points.json'
import routeCities from './data/route-cities.json'
import {downloadRoute,routeGeoJson,routeSampleCsv} from './lib/route-export'

import './routes.css'
import './atlas-route.css'

const RoutePlannerMap=lazy(()=>import('./components/RoutePlannerMap'))
const RouteLibrary=lazy(()=>import('./components/RouteLibrary'))
const base=import.meta.env.BASE_URL
// Along-track kilometres on the audited, ordered coordinates only.
const routes=[
  {name:'西安至汉中',stops:examples.qinling,km:[43.171,55.163],label:'秦岭北坡的陡升',
    note:'从关中平原进山，剖面先在北坡陡升。往汉中方向还要翻过几道山脊，才到黄河与长江的分水岭附近。'},
  {name:'川藏线',stops:examples.chuanzang,km:[163.201,287.076],label:'理塘高原到金沙江河谷',
    note:'甲在理塘，乙在竹巴龙附近的金沙江河谷。两点之间还有高地，沿途的下降量比两端的高差大。'},
  {name:'河西走廊',stops:examples.hexi,km:[571.994,740.4],label:'山地到敦煌绿洲',
    note:'嘉峪关到敦煌的连线穿过山地，再降到绿洲。公路可以绕行，不能用这段剖面推算公路坡度。'},
]
type Suggestion = RoutePoint & {hint?:string}
type Place = Suggestion & {aliases:string[];primaryName?:string}
type GazetteerEntry = {id:string;name:string;nameEn?:string;aliases?:string[];center:Coordinate}
// The reach in parentheses disambiguates the labelled point. The card's
// canonical river name remains an exact match ahead of other locators.
const riverStops=riverPoints.map(({name,center,aliases})=>({name,coordinate:center as Coordinate,aliases,primaryName:aliases[0]}))
const cityHints:Record<string,string>=routeCities.hints
const cityStops=routeCities.common.map(({id,name,center})=>({name,coordinate:center as Coordinate,aliases:[],hint:cityHints[id]}))
const namesFor=(place:Place)=>place.primaryName?[place.primaryName,place.name,...place.aliases]:[place.name,...place.aliases]
const basicIndex=createSearchIndex<Place>([...riverStops,...cityStops],namesFor)
const emptyPoints=(): (RoutePoint|null)[]=>[null,null]
function readRoute(embedded:boolean){
  try{
    return parseRouteQuery(embedded?sessionStorage.getItem('atlas-map-route')||'':location.hash.slice(1))
  }catch{return {points:emptyPoints(),pinned:[]}}
}
type RetainedRoute={points:RoutePoint[];samples:RouteSample[]}
function readRetained(embedded:boolean):RetainedRoute|null {
  try{
    const value=embedded?JSON.parse(sessionStorage.getItem('atlas-route-reference')||'null'):pageHistory.state?.routeReference
    if(!Array.isArray(value?.points)||value.points.length<2||value.points.length>maxWaypoints+2||!value.points.every(validRoutePoint))return null
    const expected=sampleRoute(value.points.map((point:RoutePoint)=>point.coordinate),value.sampling==='adaptive'?'adaptive':'legacy')
    if(!expected.length||!Array.isArray(value.elevations)||value.elevations.length!==expected.length||
      !value.elevations.every((v:unknown)=>v===null||Number.isFinite(v))||!value.elevations.some(Number.isFinite))return null
    return {points:value.points,samples:expected.map((sample,i)=>({...sample,elevation:value.elevations[i]}))}
  }catch{return null}
}
async function loadPlaces(active:()=>boolean){
  const [gazetteer,cities]=await Promise.allSettled([
    readLocalJson<GazetteerEntry[]>('data/gazetteer.json'),
    readLocalJson<CityData>(cityPath),
  ])
  if(!active())return
  const cityRows=cities.status==='fulfilled'?cities.value.features.map(f=>f.properties).sort(byCityRank):[]
  const otherRows=gazetteer.status==='fulfilled'?gazetteer.value:[]
  const initial=cities.status==='fulfilled'?riverStops:[...riverStops,...cityStops]
  const index=[...createSearchIndex<Place>(initial,namesFor)]
  const seen=new Set(initial.map(place=>place.name+coordinateLabel(place.coordinate)))
  const count=cityRows.length+otherRows.length
  // Yield during normalization, but publish only the finished order so
  // a keyboard selection cannot move as each batch becomes searchable.
  const batchSize=512
  let start=performance.now()
  for(let offset=0;offset<count;offset+=batchSize){
    const batch:Place[]=[]
    for(let i=offset;i<Math.min(count,offset+batchSize);i++){
      const city=cityRows[i]
      const {id,name,nameEn,aliases,center}=city??namedRiver(otherRows[i-cityRows.length])
      if(!center||!validRoutePoint({name,coordinate:center}))continue
      const key=name+coordinateLabel(center)
      if(seen.has(key))continue
      seen.add(key)
      batch.push({name,coordinate:center,aliases:city?cityNames(city):[nameEn||'',...(aliases||[])],hint:cityHints[id]})
    }
    index.push(...createSearchIndex(batch,namesFor))
    if(offset+batchSize<count&&performance.now()-start>=6){
      await new Promise<void>(resume=>setTimeout(resume,0))
      if(!active())return
      start=performance.now()
    }
  }
  return {index,failed:gazetteer.status==='rejected'||cities.status==='rejected'}
}
function PointEditor({label,point,index,active,loading,failed,onSelect,onMap,onRemove,ordinal}:{
  label:string;ordinal:string;point:RoutePoint|null;index:SearchIndex<Place>;active:boolean;loading:boolean;failed:boolean
  onSelect:(point:RoutePoint)=>void;onMap:()=>void;onRemove?:()=>void
}){
  const suggestionId=useId()
  const field=useRef<HTMLInputElement>(null)
  const [query,setQuery]=useState('')
  const [editing,setEditing]=useState(false)
  const [highlight,setHighlight]=useState(-1)
  const text=editing?query:point?.name||''
  const coordinate=useMemo(()=>editing?parseRouteCoordinate(query):null,[editing,query])
  const results=useMemo(()=>{
    if(!editing||coordinate)return []
    if(!loading)return routeSuggestions(index,query)
    // A partial match can move once the full index arrives. Only offer exact
    // matches while loading so the first keystroke cannot select a namesake.
    const key=normalize(query)
    return key?basicIndex.filter(entry=>entry.terms.includes(key)).slice(0,6).map(entry=>entry.value):[]
  },[editing,index,query,coordinate,loading])
  const options:Suggestion[]=coordinate?[{name:coordinateLabel(coordinate),coordinate}]:results
  const activeOption=options[highlight]
  useEffect(()=>{
    if(editing&&highlight>=0)document.getElementById(suggestionId)?.children[highlight]?.scrollIntoView({block:'nearest'})
  },[editing,highlight,suggestionId])
  function choose(place:RoutePoint){
    // Persist the place and its coordinates, independently of the place index.
    onSelect({name:place.name,coordinate:place.coordinate})
    setEditing(false)
    field.current?.blur()
  }
  return <div className="planner-point" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setEditing(false)}}>
    <label><i className="planner-node" data-active={active||undefined} aria-hidden="true">{ordinal}</i><span>{label}</span>
      <input ref={field} type="text" value={text} autoComplete="off" aria-controls={editing&&query.trim()?suggestionId:undefined} placeholder="地名或经度, 纬度"
        onFocus={()=>{setEditing(true);setQuery(point?.name||'');setHighlight(-1)}}
        onChange={event=>{setQuery(event.target.value);setHighlight(-1)}}
        onKeyDown={event=>{
          if(event.nativeEvent.isComposing)return
          if(event.key==='Escape'){setEditing(false);event.currentTarget.blur();return}
          if(!options.length)return
          if(event.key==='ArrowDown'){event.preventDefault();setHighlight(i=>Math.min(i+1,options.length-1))}
          if(event.key==='ArrowUp'){event.preventDefault();setHighlight(i=>Math.max(i-1,0))}
          if(event.key==='Enter'){event.preventDefault();choose(activeOption??options[0])}
        }}/>
    </label>
    <button className="planner-icon" aria-label={'在地图选'+label} aria-pressed={active} title={'在地图选'+label} onClick={onMap}><MapPin size={17}/></button>
    {onRemove&&<button className="planner-icon" aria-label={'删除'+label} onClick={onRemove}><X size={16}/></button>}
    <span className="planner-sr" role="status">{editing&&activeOption?[activeOption.name,activeOption.hint,coordinateLabel(activeOption.coordinate)].filter(Boolean).join('，'):''}</span>
    {editing&&query.trim()&&<div className="planner-results" id={suggestionId}>
      {/* WebKit can blur the field without focusing the pressed button.
          Keep the list until click, without intercepting touch scrolling. */}
      {options.length?options.map((option,i)=><button type="button" key={option.name+option.coordinate.join(',')} data-highlight={i===highlight}
        onMouseDown={event=>{if(event.button===0)event.preventDefault()}} onClick={()=>choose(option)}>
        <span>{coordinate?'使用此坐标':option.name}</span>
        <small>{coordinateLabel(option.coordinate)}{option.hint&&<strong>{option.hint}</strong>}</small>
      </button>):<p>{loading?'正在加载地名…':failed?'部分地名索引暂不可用，可输入坐标或在地图上选点。':'未找到地名。也可以用经度、纬度或地图选点。'}</p>}
    </div>}
  </div>
}

type Props={
  appearance:'dark'|'light';host?:LibreMap|null;open?:boolean;onCollapse?:()=>void
  shadeTerrain?:boolean;records?:PreferenceWriter;routeToOpen?:RouteData|null;onOpened?:()=>void
}
export default function RoutePlanner({appearance,host,open=true,onCollapse,shadeTerrain=true,records,routeToOpen,onOpened}:Props){
  const panel=useRef<HTMLElement>(null)
  const embedded=host!==undefined
  const [initial]=useState(()=>readRoute(embedded))
  const [points,setPoints]=useState(initial.points)
  const [savedId,setSavedId]=useState<string>()
  const [reference,setReference]=useState(()=>readRetained(embedded))
  function retain(value:RetainedRoute|null){
    setReference(value)
    const saved=value&&{sampling:'adaptive',points:value.points,elevations:value.samples.map(sample=>sample.elevation)}
    try{
      if(!embedded)pageHistory.replace({...pageHistory.state,routeReference:saved})
      else if(saved)sessionStorage.setItem('atlas-route-reference',JSON.stringify(saved))
      else sessionStorage.removeItem('atlas-route-reference')
    }catch{/* The comparison remains available in memory. */}
  }
  const [section,setSection]=useState<'points'|'profile'>(()=>points.every(Boolean)?'profile':'points')
  const [active,setActive]=useState<number|null>(()=>{const missing=points.indexOf(null);return missing===-1?null:missing})
  const [loaded,setLoaded]=useState<{index:SearchIndex<Place>;failed:boolean}>()
  // Example, shared and map-drawn routes can all be explored without a
  // gazetteer. Start full text search on the first visit to a place input.
  const [placesAttempt,reloadPlaces]=useState(0)
  function preparePlaces(){if(!placesAttempt)reloadPlaces(1)}
  const [profile,setProfile]=useState<{base:RouteSample[];samples:RouteSample[];pending?:boolean}>()
  const [position,inspect]=useState(initial.pinned.at(-1)??0)
  const [pinned,setPinned]=useState<number[]>(initial.pinned)
  const [frameInterval,setFrameInterval]=useState(false)
  // On a cold atlas visit the editor can be usable before its map exists.
  // Apply the latest explicit fit once, after the panel has laid out.
  const [requestedFit,setRequestedFit]=useState<RoutePoint[]|null>(null)
  useEffect(()=>{
    if(!requestedFit)return
    if(!open){setRequestedFit(null);return}
    if(!host)return
    const frame=requestAnimationFrame(()=>{
      fitPlannerRoute(host,requestedFit,panel.current)
      setRequestedFit(null)
    })
    return ()=>cancelAnimationFrame(frame)
  },[host,open,requestedFit])
  const [preview,setPreview]=useState<number|null>(null)
  const [playing,setPlaying]=useState(false)
  useLayoutEffect(()=>{
    // Move focus before the first paint. A passive effect can run after
    // typing has already started and dismiss the location suggestions.
    if(embedded&&open&&!panel.current?.contains(document.activeElement))panel.current?.focus({preventScroll:true})
    if(!open)setPlaying(false)
  },[embedded,open])
  const [showWaypoints,setShowWaypoints]=useState(true)
  const libraryDialog=useRef<HTMLDialogElement>(null)
  const [libraryOpen,setLibraryOpen]=useState<boolean>()
  useEffect(()=>{
    if(!open)libraryDialog.current?.close()
  },[open])
  const [copied,setCopied]=useState(false)
  const shareDialog=useRef<HTMLDialogElement>(null)
  const [shareUrl,setShareUrl]=useState('')
  useEffect(()=>{
    if(!copied)return
    const timer=window.setTimeout(()=>setCopied(false),2500)
    return ()=>window.clearTimeout(timer)
  },[copied])

  useEffect(()=>{
    if(!placesAttempt)return
    let live=true
    void loadPlaces(()=>live).then(value=>{if(live&&value)setLoaded(value)}).catch(()=>{
      if(live)setLoaded({index:basicIndex,failed:true})
    })
    return()=>{live=false}
  },[placesAttempt])
  const samples=useMemo(()=>points.every((point):point is RoutePoint=>point!==null)?sampleRoute(points.map(point=>point.coordinate)):[],[points])
  const plan=useMemo(()=>planRouteTerrain(samples),[samples])
  const query=useMemo(()=>routeQuery(points,samples,pinned),[points,samples,pinned])
  useEffect(()=>{
    setCopied(false)
    if(embedded){
      try{
        if(points.some(Boolean))sessionStorage.setItem('atlas-map-route',query)
        else sessionStorage.removeItem('atlas-map-route')
      }catch{/* The active route can still be edited without browser storage. */}
      return
    }
    const hash=points.some(Boolean)||points.length>2?'#'+query:''
    if(location.hash!==hash)pageHistory.replace(pageHistory.state,location.pathname+location.search+hash)
  },[points,query,embedded])
  const terrain=profile?.base===samples?profile.samples:null
  const reading=!terrain||!!profile?.pending
  // A collapsed map still draws the line. Only an open profile needs to
  // contact the elevation service. Resume from the last published samples.
  const needsTerrain=open&&!routeToOpen&&samples.length>0&&reading
  useEffect(()=>{
    if(!needsTerrain)return
    const abort=new AbortController()
    const input=terrain??samples
    void readRouteTerrain(input,abort.signal,plan,partial=>{
      if(!abort.signal.aborted)setProfile({base:samples,samples:partial,pending:true})
    }).then(data=>{
      if(!abort.signal.aborted)setProfile({base:samples,samples:data})
    }).catch(()=>{
      if(!abort.signal.aborted)setProfile({base:samples,samples:input})
    })
    return ()=>abort.abort()
  // A partial response changes terrain but must not restart the workers.
  },[samples,needsTerrain,plan])
  function retryMissing(){
    if(terrain&&!reading){
      setProfile({base:samples,samples:terrain,pending:true})
    }
  }
  const summary=useMemo(()=>terrainSummary(terrain||samples),[terrain,samples])
  const outsideCoverage=plan.outside
  const usable=summary.valid>0
  const incomplete=!reading&&usable&&summary.valid!==samples.length
  const gaps=useMemo(()=>terrain&&incomplete?missingSections(terrain):[],[terrain,incomplete])
  const nextGap=gaps.find(gap=>gap.start>position)??gaps[0]
  const distance=samples.at(-1)?.km
  const activePoint=active===null?null:nameFor(active)
  const currentIndex=preview??position
  const currentSample=(terrain||samples)[currentIndex]
  const peaks=summary.highest===summary.lowest?[summary.highest]:[summary.highest,summary.lowest]
  const placed=useMemo(()=>points.filter((point):point is RoutePoint=>!!point),[points])
  const stops=useMemo(()=>samples.length?routeStops(placed,samples):[],[placed,samples])
  const interval=useMemo(()=>pinnedRoute(placed,samples,pinned),[placed,samples,pinned])
  const [showShade,setShowShade]=useState(true)
  const shade=useRouteHillshade(open&&host!==null&&shadeTerrain&&usable&&!reading&&!incomplete,plan,pinned)
  const example=useMemo(()=>{
    if(!samples.length)return
    const match=routes.find(({stops})=>stops.length===placed.length&&stops.every(({coordinate:[x,y]},i)=>
      x===placed[i].coordinate[0]&&y===placed[i].coordinate[1]))
    if(match)return {...match,indices:match.km.map(km=>nearestRouteSample(samples,km))}
  },[placed,samples])
  const waypoints=points.length-2
  const smallScreen=()=>matchMedia('(max-width: 760px)').matches
  const currentRoute=useMemo(()=>samples.length?{points:placed,km:pinned.map(i=>samples[i].km)}:undefined,[placed,samples,pinned])
  const {remember,undo,redo}=useRouteHistory(open,{points,pinned,position,active,reference,savedId},saved=>{
    setPoints(saved.points)
    setSavedId(saved.savedId)
    setPinned(saved.pinned)
    setActive(saved.active)
    if(reference!==saved.reference)retain(saved.reference)
    seek(saved.position)
    if(!saved.points.every(Boolean))setSection('points')
    setShowWaypoints(true)
    setFrameInterval(false)
    setRequestedFit(embedded&&saved.points!==points?saved.points.filter((p):p is RoutePoint=>!!p):null)
  })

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
  function switchSection(next:'points'|'profile'){
    const scroller=panel.current?.querySelector('.planner-main')
    if(scroller)scroller.scrollTop=0
    setSection(next)
  }
  function scrollTo(id:string){
    document.getElementById(id)?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
  function seek(index:number){setPlaying(false);setPreview(null);inspect(index)}
  function inspectMap(index:number,at?:Coordinate){
    const end=stops[index],start=stops[index-1]
    if(!end)return
    seek(at&&start?nearestLegSample(samples,start.sampleIndex,end.sampleIndex,at):end.sampleIndex)
    if(embedded){
      setSection('profile')
      requestAnimationFrame(()=>panel.current?.querySelector('.planner-profile-axis')?.scrollIntoView({block:'nearest'}))
    }
  }
  function pinSample(){
    if(pinned.length>=2||pinned.includes(position))return
    remember()
    seek(position)
    setPinned([...pinned,position])
  }
  function clearPins(){
    remember()
    setPinned([])
    setRequestedFit(pending=>pending?placed:null)
    setFrameInterval(false)
    panel.current?.querySelector<HTMLInputElement>('.planner-chart input')?.focus({preventScroll:true})
  }
  function choose(index:number,point:RoutePoint){
    const next=points.map((previous,i)=>i===index?point:previous)
    changePoints(next)
    if(embedded&&next.every(Boolean))setSection('profile')
  }
  function loadRoute(value:RouteData|SavedRoute){
    const {points:route,km}=value
    const base=km.length?sampleRoute(route.map(point=>point.coordinate)):[]
    const indices=restorePins(base,km)
    changePoints(route)
    setSavedId('id' in value?value.id:undefined)
    if(indices.length){
      setPinned(indices)
      seek(indices.at(-1)!)
    }
    if(embedded)setRequestedFit(indices.length===2?pinnedRoute(route,base,indices):route)
    else setFrameInterval(indices.length===2)
    setSection('profile')
    setShowWaypoints(true)
    requestAnimationFrame(()=>{
      if(!embedded&&smallScreen())scrollTo('planner-map')
      panel.current?.querySelector<HTMLElement>('.planner-result')?.focus({preventScroll:true})
    })
  }
  useEffect(()=>{
    if(!routeToOpen||!open)return
    loadRoute(routeToOpen)
    onOpened?.()
  },[routeToOpen,open])
  function changePoints(updated:(RoutePoint|null)[]){
    remember()
    if(!updated.some(Boolean))setSavedId(undefined)
    setPoints(updated);seek(0);setPinned([]);setFrameInterval(false)
    setRequestedFit(null)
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
    if(currentRoute)downloadRoute('terra-atlas-route.geojson',routeGeoJson(currentRoute),'application/geo+json')
  }
  async function share(){
    const link=new URL(base+'routes/',location.origin)
    link.hash=query
    const url=embedded?link.href:location.href
    try{await navigator.clipboard.writeText(url);setCopied(true)}
    catch {setShareUrl(url);shareDialog.current?.showModal()}
  }
  function pointEditor(index:number){
    const point=points[index],waypoint=index>0&&index<points.length-1
    return <PointEditor label={nameFor(index)} ordinal={index===0?'A':index===points.length-1?'B':String(index)}
      point={point} index={loaded?.index??basicIndex} active={active===index} loading={!loaded} failed={!!loaded?.failed}
      onSelect={value=>{
        choose(index,value)
        if(embedded)setRequestedFit(points.map((old,i)=>i===index?value:old).filter((p):p is RoutePoint=>!!p))
      }} onMap={()=>selectOnMap(index)}
      onRemove={waypoint?()=>changePoints(points.filter((_,i)=>i!==index)):undefined}/>
  }

  const Wrapper=embedded?'aside':'div'
  const Body=embedded?'div':'main'
  const hasEdits=!!(undo||redo||placed.length)
  const exampleLink=<a className="planner-example" href={base+'routes/qinling/'}>示例 · 翻过秦岭 <ArrowRight size={13}/></a>
  const libraryButton=<button className="planner-library-trigger" title="保存或打开路线" aria-haspopup="dialog"
    onClick={()=>{
      setPlaying(false)
      // Take focus before the list chunk arrives, even on a slow connection.
      libraryDialog.current?.showModal()
      setLibraryOpen(true)
    }}><Bookmark size={15}/>我的路线</button>
  return <Wrapper ref={element=>{panel.current=element}} tabIndex={embedded?-1:undefined} className={embedded?'atlas-route-panel planner panel':'route-page planner'} hidden={embedded&&!open} aria-label={embedded?'地图路线编辑器':undefined} data-section={distance===undefined?'points':section}>
    {embedded&&<div className="atlas-route-heading">
      <div><Mountain size={19}/><h2>画路线</h2></div>
      <button aria-label="收起路线，继续探索地图" onClick={onCollapse}><ChevronDown size={16}/> 收起</button>
    </div>}
    {embedded&&<div className="atlas-route-tabs">
      <button aria-pressed={section==='points'||distance===undefined} onClick={()=>switchSection('points')}><MapPin size={15}/>路线选点</button>
      <button disabled={distance===undefined} aria-pressed={section==='profile'&&distance!==undefined} onClick={()=>switchSection('profile')}><ChartNoAxesCombined size={15}/>地形剖面</button>
      {libraryButton}
    </div>}
    {!embedded&&<>
    <header className="route-header"><div className="route-header-in">
      <a className="route-brand" href={base} aria-label="山河图首页"><span><Mountain size={24}/></span><b>山河图<small>TERRA ATLAS</small></b></a>
      <nav aria-label="浏览方式"><a href={base}>看地图</a><a href={base+'topics/'}>学主题</a></nav>
    </div></header></>}
    <Body className="planner-main" onKeyDown={event=>{
      if(event.key==='Escape'&&pinned.length&&!(event.target instanceof Element&&event.target.closest('.planner-controls'))){
        event.preventDefault()
        clearPins()
      }
    }}>
      {!embedded&&<h1 className="planner-sr">走路线</h1>}
      <div className="planner-layout">
        <section className="planner-controls" id="planner-points" aria-label="路线选点">
          <div className="planner-panel-title"><h2 data-editing={hasEdits||undefined}>路线选点</h2>
            <div>
              {!placed.length&&exampleLink}
              {libraryButton}
              {hasEdits&&<>
                <button className="planner-icon" aria-label="撤销路线编辑" title="撤销路线编辑" aria-keyshortcuts="Control+z Meta+z" disabled={!undo} onClick={undo}><Undo2 size={17}/></button>
                <button className="planner-icon" aria-label="重做路线编辑" title="重做路线编辑" aria-keyshortcuts="Control+Shift+z Meta+Shift+z" disabled={!redo} onClick={redo}><Redo2 size={17}/></button>
              </>}
              {!!placed.length&&<>
                <button className="planner-icon" aria-label="反向路线" title="反向路线" disabled={!points.every(Boolean)} onClick={()=>changePoints([...points].reverse())}><ArrowUpDown size={17}/></button>
                <button className="planner-icon" aria-label="清空路线" title="清空路线" onClick={()=>{retain(null);changePoints(emptyPoints())}}><Trash2 size={16}/></button>
              </>}
            </div>
          </div>
          {!placed.length&&<div className="planner-examples" role="group" aria-label="载入示例路线">
            <span>试画</span>
            {routes.map(({name,stops})=><button className="planner-add" key={name} onClick={()=>loadRoute({points:stops as RoutePoint[],km:[]})}>{name}</button>)}
          </div>}
          {loaded?.failed&&<p className="planner-prompt" role="status">部分地名未加载，可用坐标或地图选点。<button onClick={()=>{setLoaded(undefined);reloadPlaces(n=>n+1)}}>重试地名</button></p>}
          <div className="planner-points" onFocusCapture={event=>{if(event.target instanceof HTMLInputElement)preparePlaces()}}>
            {pointEditor(0)}
            {waypoints>0&&<div className="planner-waypoints">
              <button className="planner-waypoint-toggle" aria-expanded={showWaypoints} onClick={()=>setShowWaypoints(value=>!value)}>
                {showWaypoints?<ChevronUp size={14}/>:<ChevronDown size={14}/>} {waypoints} 个途经点
              </button>
              {showWaypoints&&<div className="planner-waypoint-list">{points.slice(1,-1).map((_,i)=><div className="planner-waypoint-row" data-sortable={waypoints>1||undefined} key={i}>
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
            <button className="planner-add" onClick={share} disabled={distance===undefined}><Share2 size={15}/> {copied?'链接已复制':pinned.length?'分享路线和选点':'分享路线'}</button>
          </div>
          {points.every(Boolean)&&distance===undefined&&<p className="planner-prompt" role="status">请至少选择两个不同的位置。</p>}
          <span className="planner-sr" role="status">{copied?'路线链接已复制。':''}</span>
        </section>
        <section className="planner-map-panel" id="planner-map" aria-label="沿线地图">
          <LoadBoundary label="路线地图"><Suspense fallback={<div className="planner-map-status" role="status">正在打开地图…</div>}>
            <RoutePlannerMap host={host} shade={showShade?shade:undefined} editing={open} reference={reference?.points} points={points} inspected={open?currentSample?.coordinate||null:null}
              interval={open?interval:undefined} frameInterval={frameInterval} onInspect={samples.length?inspectMap:undefined}
              choosing={activePoint} dark={appearance==='dark'} onPick={mapPick} onEdit={updated=>{setShowWaypoints(true);changePoints(updated)}} onCancel={()=>setActive(null)}/>
          </Suspense></LoadBoundary>
          {(!embedded||distance!==undefined)&&<div className="planner-map-footer">
            <div>
              <span><Crosshair size={15}/> {currentSample?coordinateLabel(currentSample.coordinate):'拖动地图查看其他地区'}</span>
              {!embedded&&currentSample&&<small>距起点 {formatRouteKm(currentSample.km)} 公里 · {currentSample.elevation===null?(reading?'读取中':'高程缺失'):meters(currentSample.elevation)}</small>}
            </div>
            {distance!==undefined&&<button onClick={togglePlay}>
              {playing?<Pause size={15}/>:<Play size={15}/>} {playing?'暂停行进':position===samples.length-1?'重播路线':'沿线播放'}
            </button>}
          </div>}
        </section>
        <section className="planner-result" id="planner-profile" aria-label="路线地形结果" tabIndex={-1}>
          {distance!==undefined&&<dl className="planner-stats">
            <div><dt>球面路线长度</dt><dd>{formatRouteKm(distance)} <small>公里</small></dd></div>
            <div><dt>{reading&&usable?'已读最高':'最高样点'}</dt><dd><button disabled={!usable} title="定位最高样点" onClick={()=>seek(summary.highest)}>{meters(terrain?.[summary.highest]?.elevation)}</button></dd></div>
            <div><dt>{reading&&usable?'已读最低':'最低样点'}</dt><dd><button disabled={!usable} title="定位最低样点" onClick={()=>seek(summary.lowest)}>{meters(terrain?.[summary.lowest]?.elevation)}</button></dd></div>
          </dl>}
          {/* Keep the disclosure above the chart that appears as tiles arrive. */}
          {distance!==undefined&&<RouteDetails stops={stops} samples={terrain||samples} summary={summary} plan={plan} current={currentSample} reading={reading} onLocate={seek}
            onExport={reading||!terrain?undefined:()=>downloadRoute('terra-atlas-profile.csv',routeSampleCsv(terrain,stops,pinned,plan.zoom),'text/csv;charset=utf-8')}/>}
          {(usable||reference&&samples.length>0)&&<RoutePlannerProfile reference={reference?.samples} samples={terrain??samples} index={currentIndex} selectedIndex={position} peakIndices={usable?peaks:[]}
            reading={reading} example={usable&&!incomplete&&!reading?example:undefined} onCompare={indices=>{
              remember()
              seek(indices[1])
              setPinned(indices)
              if(embedded)setRequestedFit(pinnedRoute(placed,samples,indices))
              else setFrameInterval(true)
            }}
            stops={stops} pinned={pinned} onPin={pinSample} onClear={clearPins} onInspect={seek} onPreview={setPreview}/>}
          {shade&&<label className="planner-shade">
            <input type="checkbox" checked={showShade} onChange={e=>setShowShade(e.target.checked)}/>
            <span>显示区间山影<small>模拟西北方向的光照，只用剖面已读取的高程。放大地图可看清山脊和沟谷。</small></span>
          </label>}
          {reading&&usable&&<p className="planner-source" role="status">已读取 {summary.valid} / {samples.length} 个样点，空白处仍在核对。</p>}
          {(usable&&!reading||reference)&&<div className="planner-reference">
            {reference?<><p><b>实线</b> 当前路线　<b>虚线</b> 已保留路线 · {formatRouteKm(reference.samples.at(-1)!.km)} 公里</p>
              <button className="planner-add" onClick={()=>{remember();retain(null)}}>移除对照</button></>:
              <button className="planner-add" onClick={()=>{remember();retain({points:placed,samples:terrain!})}}><Plus size={15}/>保留剖面，再改线对照</button>}
          </div>}
          {!usable&&<div className="planner-placeholder">
            <h2>沿线地形剖面</h2>
            <p role="status">{distance===undefined?'选好路线后，这里会显示沿途的高程。':reading?'正在读取沿线高程…':'沿线高程暂不可用。地图上的路线和距离仍可查看。'}</p>
            {!reading&&<button onClick={retryMissing}>重新读取高程</button>}
          </div>}
          {nextGap&&<div className="planner-missing">
            <p>图中空白表示高程缺失。{outsideCoverage>0&&'高纬路段超出地图和高程瓦片覆盖范围。'}</p>
            <button onClick={()=>{
              seek(nextGap.start)
              panel.current?.querySelector<HTMLInputElement>('.planner-chart input')?.focus()
            }}>
              定位缺口{gaps.length>1?' '+(gaps.indexOf(nextGap)+1)+'/'+gaps.length:''} · {formatRouteKm(samples[nextGap.start].km)}
              {nextGap.end!==nextGap.start&&'–'+formatRouteKm(samples[nextGap.end].km)} 公里
            </button>
            {summary.valid+outsideCoverage<samples.length&&<button onClick={retryMissing}>重新读取</button>}
          </div>}
          <div className="planner-source">选点之间沿球面最短弧取样。高程取自沿线栅格，可能与城镇公布的海拔不同。公路会绕行、穿隧道或过桥，里程和起伏也会不同。海域可能显示海床高程。 <a href={terrainSource} target="_blank" rel="noreferrer">{terrainCredit}</a></div>
          {!!placed.length&&exampleLink}
        </section>
      </div>
    </Body>
    {!embedded&&<nav className="planner-mobile-nav" aria-label="路线快捷操作">
      <button onClick={()=>scrollTo('planner-points')}><MapPin size={17}/> 选点</button>
      <button onClick={()=>scrollTo('planner-map')}><Map size={17}/> 地图</button>
      <button onClick={()=>scrollTo('planner-profile')}><ChartNoAxesCombined size={17}/> 剖面</button>
    </nav>}
    <dialog className="planner-library" ref={libraryDialog} aria-labelledby="planner-library-title" onClose={()=>setLibraryOpen(false)}>
      <header>
        <h2 id="planner-library-title">我的路线</h2>
        <button aria-label="关闭我的路线" onClick={()=>libraryDialog.current?.close()}><X size={18}/></button>
      </header>
      {libraryOpen!==undefined&&<LoadBoundary label="路线列表"><Suspense fallback={<p role="status">正在打开路线列表…</p>}>
        <RouteLibrary open={libraryOpen} records={records} current={currentRoute} savedId={savedId} onSave={setSavedId}
          defaultName={example?.name??(currentRoute?placed[0].name.slice(0,36)+' → '+placed.at(-1)!.name.slice(0,36):'')}
          onOpen={route=>{libraryDialog.current?.close();loadRoute(route)}}/>
      </Suspense></LoadBoundary>}
    </dialog>
    <dialog className="route-dialog planner-share" ref={shareDialog} aria-labelledby="planner-share-title">
      <article><div><h2 id="planner-share-title">分享路线</h2><button aria-label="关闭分享" onClick={()=>shareDialog.current?.close()}><X size={18}/></button></div>
        <label>{pinned.length?'链接包含路线和剖面选点，高程会重新读取。':'复制这个链接，就能打开相同的路线。'}
          <input aria-label="路线链接" value={shareUrl} readOnly autoFocus onFocus={event=>event.currentTarget.select()}/>
        </label>
      </article>
    </dialog>
  </Wrapper>
}
