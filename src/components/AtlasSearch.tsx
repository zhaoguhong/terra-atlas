import {useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type Ref} from 'react'
import {ArrowRight,ChevronLeft,Search,X} from 'lucide-react'
import {curatedSearchIndex,matchCard} from '../lib/catalog'
import {readingMatches,coordinateMatches,type ReadingHit,type CoordinateHit} from '../lib/exploration-search'
import {climateReference,useLocalJson} from '../lib/learning'
import {createSearchIndex,keepSearchChoice,searchCatalogGroups,normalize} from '../lib/search'
import {pageHistory} from '../lib/page-history'
import {topics} from '../lib/topics'
import {cityNames,cityPath,cityPlaces,type CityData} from '../lib/city-search'
import {transportIndexPath,transportSearchFeature} from '../lib/transport'
import type {ClimateSeries,GeoProperties,Knowledge,TransportRoute} from '../types'
import SearchResultLabel from './SearchResultLabel'

export interface SearchHandle {focus:()=>void;clear:()=>void;resume:()=>boolean}
export type SearchHit=Knowledge|GeoProperties|ReadingHit|CoordinateHit
type SearchReturn={entry:string;url:string;query:string;id:string;keyboard:boolean}
// Only a deliberate visit to a work or article creates a return point. The
// text stays on the originating history entry, never in a public link.
export function searchReturn(){
  if(typeof window==='undefined')return
  const state=pageHistory.state
  const saved=state?.terraAtlasSearchReturn as SearchReturn|undefined
  if(saved&&saved.entry===state.terraAtlasEntryId&&saved.url===location.href&&
      typeof saved.query==='string'&&saved.query.length<=256&&typeof saved.id==='string'){
    const item=readingMatches(topics,normalize(saved.query)).find(r=>r.id===saved.id)
    if(item)return {query:saved.query,choice:{item,index:0},keyboard:saved.keyboard===true}
  }
}
export function forgetSearchReturn(){
  if(pageHistory.state?.terraAtlasSearchReturn)pageHistory.remember({...pageHistory.state,terraAtlasSearchReturn:undefined})
}
interface Props {
  ref:Ref<SearchHandle>
  mobile:boolean
  open:boolean
  catalog:GeoProperties[]
  gazetteer:ReturnType<typeof useLocalJson<GeoProperties[]>>
  monthly:ReturnType<typeof useLocalJson<ClimateSeries>>
  languagePoints:boolean
  onOpen:()=>void
  onClose:(restoreFocus?:boolean)=>void
  onPick:(result:SearchHit,route?:TransportRoute)=>void
}

export default function AtlasSearch({ref,mobile,open,catalog,gazetteer,monthly,languagePoints,onOpen,onClose,onPick}:Props){
  const input=useRef<HTMLInputElement>(null)
  const box=useRef<HTMLDivElement>(null)
  const list=useRef<HTMLDivElement>(null)
  const [initial]=useState(searchReturn)
  const [query,setQuery]=useState(initial?.query||'')
  const [choice,setChoice]=useState<{item:SearchHit;index:number}|null>(initial?.choice||null)
  const focusOnReturn=useRef(initial?.keyboard)
  const [started,setStarted]=useState(open)
  const expanded=open&&!!query.trim()
  function clear(){setQuery('');setChoice(null)}
  useImperativeHandle(ref,()=>({focus:()=>input.current?.focus(),clear,resume(){
    const saved=searchReturn()
    if(!saved){clear();return false}
    focusOnReturn.current=saved.keyboard
    setQuery(saved.query)
    setChoice(saved.choice)
    return true
  }}),[])
  useLayoutEffect(()=>{
    if(expanded&&focusOnReturn.current){
      focusOnReturn.current=false
      input.current?.focus({preventScroll:true})
    }
  },[expanded])
  useEffect(()=>{
    if(!open){setChoice(null);return}
    setStarted(true)
    const close=(event:PointerEvent)=>{if(!box.current?.contains(event.target as Node))onClose()}
    document.addEventListener('pointerdown',close)
    return()=>document.removeEventListener('pointerdown',close)
  },[open,onClose])

  // The first search opts into the full index. Blurring never rebuilds the
  // thousands of normalized route aliases in the middle of another interaction.
  const routes=useLocalJson<TransportRoute[]>(started||open?transportIndexPath:null)
  const cities=useLocalJson<CityData>(started||open?cityPath:null)
  const cityIndex=useMemo(()=>createSearchIndex(cities.data?cityPlaces(cities.data).filter(city=>!matchCard(city)):[],cityNames),[cities.data])
  const routeIndex=useMemo(()=>createSearchIndex((routes.data||[]).filter(r=>!r.unnamed).map(transportSearchFeature),r=>[r.name,...r.aliases||[]]),[routes.data])
  const climateCities=useMemo(()=>new Set(monthly.data?.places.flatMap(p=>p.sourceCityId?[p.sourceCityId]:[])),[monthly.data])
  const references=useMemo(()=>createSearchIndex((monthly.data?.places||[]).map(climateReference),p=>[p.name]),[monthly.data])
  const places=useMemo(()=>createSearchIndex(catalog.filter(p=>!matchCard(p)&&(!cities.data||p.kind!=='city')&&(
    !p.id.startsWith('language-')||languagePoints!==p.id.startsWith('language-area-')
  )),p=>[p.name,p.nameEn,...(p.aliases||[])]),[catalog,languagePoints,cities.data])
  const searchable=useMemo(()=>[...places,...cityIndex,...routeIndex],[places,cityIndex,routeIndex])
  const hits=useMemo<SearchHit[]>(()=>{
    const term=normalize(query.trim())
    if(!term)return []
    const coordinates=coordinateMatches(query)
    if(coordinates.length)return coordinates
    const {named,partial}=searchCatalogGroups(query,curatedSearchIndex,references,searchable)
    const exact=routeIndex.filter(entry=>entry.terms.includes(term)).map(entry=>entry.value)
    const ids=new Set(exact.map(r=>r.id))
    const places=[...exact,...named.filter(r=>!ids.has(r.id))].slice(0,10)
    const more=partial.filter(r=>!ids.has(r.id)).slice(0,10-places.length)
    const reading=readingMatches(topics,term)
    // A named stop is a stronger destination than an incidental mention
    // in a road or train name. Keep exact place, alias and route order.
    const direct=term.length>=2&&reading.some(r=>r.stopLabel||r.activity||normalize(r.name)===term)
    return direct?[...places,...reading,...more]:[...places,...more,...reading]
  },[query,references,searchable,routeIndex])

  // Keep a keyboard choice attached to the object as late indexes join the list.
  const {results,index}=useMemo(()=>keepSearchChoice(hits,choice),[hits,choice])
  const browsing=useRef(false)
  const browse=()=>{browsing.current=true}
  // Only a new query, keyboard action or reopened list resumes following the
  // choice. Delayed data and rotation must not interrupt a hand-scrolled list.
  useLayoutEffect(()=>{browsing.current=false},[expanded,query,choice])
  useLayoutEffect(()=>{
    const menu=list.current
    const option=menu?.querySelector<HTMLElement>('[aria-selected=true]')
    if(!expanded||!menu||!option||browsing.current)return
    const reveal=()=>{
      if(browsing.current)return
      const row=option.getBoundingClientRect()
      const top=row.top-menu.getBoundingClientRect().top-menu.clientTop
      const height=menu.clientHeight
      // If a magnified result is taller than the menu, keep its name in view.
      const delta=top<0||row.height>=height?top:Math.max(0,top+row.height-height)
      if(Math.abs(delta)>.5)menu.scrollTop+=delta
    }
    reveal()
    if(!choice)return
    let frame=0
    const schedule=()=>{
      if(!frame&&!browsing.current)frame=requestAnimationFrame(()=>{frame=0;reveal()})
    }
    // A narrower line above the selection can wrap without resizing the
    // menu. Observe those rows too, then scroll outside the observer pass.
    const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule)
    if(resize){
      resize.observe(menu)
      for(let row:Element|null=option;row;row=row.previousElementSibling)resize.observe(row)
    }else window.addEventListener('resize',schedule)
    return()=>{
      if(resize)resize.disconnect()
      else window.removeEventListener('resize',schedule)
      cancelAnimationFrame(frame)
    }
  },[expanded,index,results,choice])
  function choose(result:SearchHit,keyboard=false){
    const route=result.id.startsWith('transport-')?routes.data?.find(r=>r.id===result.id):undefined
    if('topic' in result&&query.length<=256){
      const state=pageHistory.state
      if(state?.terraAtlasEntryId){
        const saved:SearchReturn={entry:state.terraAtlasEntryId,url:location.href,query,id:result.id,keyboard}
        pageHistory.replace({...state,terraAtlasSearchReturn:saved})
      }
    }else forgetSearchReturn()
    if(!('topic' in result&&result.storyId))clear()
    onPick(result,route)
  }
  function handleKey(event:KeyboardEvent<HTMLInputElement>){
    // Some keyboards report the final confirmation as a process key (229)
    // after compositionend. Escape should dismiss the candidate list first.
    if(event.nativeEvent.isComposing||event.nativeEvent.keyCode===229){
      if(event.key==='Escape')event.stopPropagation()
      return
    }
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault()
      if(!expanded){onOpen();return}
      const next=Math.max(0,Math.min(results.length-1,index+(event.key==='ArrowDown'?1:-1)))
      if(results[next])setChoice({item:results[next],index:next})
    }else if(expanded&&event.key==='Enter'&&results[index]){
      event.preventDefault()
      choose(results[index],true)
    }
  }
  useLayoutEffect(()=>{
    const viewport=window.visualViewport, container=box.current
    if(!mobile||!expanded||!viewport||!container)return
    const size=()=>{
      const top=list.current?.getBoundingClientRect().top ?? container.getBoundingClientRect().bottom
      const visible=viewport.offsetTop+viewport.height-top-12
      container.style.setProperty('--search-space',Math.max(44,Math.floor(visible))+'px')
    }
    size()
    viewport.addEventListener('resize',size)
    viewport.addEventListener('scroll',size)
    return()=>{
      viewport.removeEventListener('resize',size)
      viewport.removeEventListener('scroll',size)
      container.style.removeProperty('--search-space')
    }
  },[mobile,expanded])
  const loading=(!monthly.data&&!monthly.error)||(!cities.data&&!cities.error)||(!gazetteer.data&&!gazetteer.error)||(!routes.data&&!routes.error)
  return <div className={`search-box ${mobile&&open?'mobile-search-open':''}`} ref={box}
    onBlur={event=>{if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget))onClose()}}>
    <Search size={18}/>
    <input ref={input} role="combobox" aria-autocomplete="list" aria-expanded={expanded}
      aria-controls={expanded?'place-search-results':undefined}
      aria-activedescendant={expanded&&results[index]?`place-result-${index}`:undefined}
      aria-label="搜索地理对象" placeholder={mobile&&!open?'搜索':'搜索地点、线路、专题或坐标…'}
      value={query} onFocus={onOpen} onClick={onOpen} onKeyDown={handleKey}
      onChange={event=>{forgetSearchReturn();setQuery(event.target.value);setChoice(null);onOpen()}}/>
    {query?<button className="icon-button search-clear" aria-label="清空搜索" onClick={()=>{forgetSearchReturn();clear();input.current?.focus()}}><X size={16}/></button>:<kbd>⌘ K</kbd>}
    {mobile&&open&&<button className="icon-button search-close" aria-label="关闭搜索" onClick={()=>onClose(true)}><ChevronLeft size={20}/></button>}
    {expanded&&<div className="search-results" id="place-search-results" ref={list} role="listbox" aria-label="搜索结果"
      onWheel={browse} onPointerDown={browse} onTouchStart={browse}>
      {results.length?results.map((result,i)=><button key={result.id} id={`place-result-${i}`} role="option" aria-selected={index===i} tabIndex={-1}
        onMouseDown={event=>event.preventDefault()} className={index===i?'focused':''} onClick={()=>{setChoice({item:result,index:i});choose(result)}}>
        <SearchResultLabel result={result} climateCities={climateCities}/><ArrowRight size={15}/>
      </button>):loading?<div className="empty-result" role="status">正在读取搜索索引…</div>
        :<div className="empty-result" role="status"><Search size={22}/><strong>没有找到“{query}”</strong><span>试试中文、英文名称或主题，如“昆仑山”“人口”“Alps”。</span></div>}
      {gazetteer.error&&<button type="button" onClick={gazetteer.retry}>重试地名索引</button>}
      {monthly.error&&<button type="button" className="text-button" onClick={monthly.retry}>重试月气候资料</button>}
      {cities.error&&<button type="button" className="text-button" onClick={cities.retry}>重试城市索引</button>}
      {routes.error&&<button type="button" className="text-button" onClick={routes.retry}>重试线路索引</button>}
      <div className="search-foot">↑ ↓ 选择，Enter 打开 · 坐标可输入经度、纬度</div>
    </div>}
  </div>
}
