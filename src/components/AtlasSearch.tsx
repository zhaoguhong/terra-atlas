import {useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type Ref} from 'react'
import {ArrowRight,ChevronLeft,Search,X} from 'lucide-react'
import {curatedSearchIndex,matchCard} from '../lib/catalog'
import {readingMatches,coordinateMatches,type ReadingHit,type CoordinateHit} from '../lib/exploration-search'
import {climateReference,useLocalJson} from '../lib/learning'
import {createSearchIndex,keepSearchChoice,searchCatalog,normalize} from '../lib/search'
import {topics} from '../lib/topics'
import {cityNames,cityPath,cityPlaces,type CityData} from '../lib/city-search'
import {transportIndexPath,transportSearchFeature} from '../lib/transport'
import type {ClimateSeries,GeoProperties,Knowledge,TransportRoute} from '../types'
import SearchResultLabel from './SearchResultLabel'

export interface SearchHandle {focus:()=>void;clear:()=>void}
export type SearchHit=Knowledge|GeoProperties|ReadingHit|CoordinateHit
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
  const [query,setQuery]=useState('')
  const [choice,setChoice]=useState<{item:SearchHit;index:number}|null>(null)
  const [started,setStarted]=useState(open)
  const expanded=open&&!!query.trim()
  function clear(){setQuery('');setChoice(null)}
  useImperativeHandle(ref,()=>({focus:()=>input.current?.focus(),clear}),[])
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
  const cityIndex=useMemo(()=>createSearchIndex(cities.data?cityPlaces(cities.data):[],cityNames),[cities.data])
  const routeIndex=useMemo(()=>createSearchIndex((routes.data||[]).filter(r=>!r.unnamed).map(transportSearchFeature),r=>[r.name,...r.aliases||[]]),[routes.data])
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
    const matches=searchCatalog(query,curatedSearchIndex,references,searchable)
    const exact=routeIndex.filter(entry=>entry.terms.includes(term)).map(entry=>entry.value)
    const ids=new Set(exact.map(r=>r.id))
    return [...[...exact,...matches.filter(r=>!ids.has(r.id))].slice(0,10),...readingMatches(topics,term)]
  },[query,references,searchable,routeIndex])

  // Keep a keyboard choice attached to the object as late indexes join the list.
  const {results,index}=useMemo(()=>keepSearchChoice(hits,choice),[hits,choice])
  useLayoutEffect(()=>{
    if(!expanded||!list.current)return
    const option=list.current.querySelector<HTMLElement>('[aria-selected=true]')
    if(!option)return
    const top=option.offsetTop,bottom=top+option.offsetHeight
    if(top<list.current.scrollTop)list.current.scrollTop=top
    else if(bottom>list.current.scrollTop+list.current.clientHeight)list.current.scrollTop=bottom-list.current.clientHeight
  },[expanded,index,results])
  function choose(result:SearchHit){
    const route=result.id.startsWith('transport-')?routes.data?.find(r=>r.id===result.id):undefined
    clear()
    onPick(result,route)
  }
  function handleKey(event:KeyboardEvent<HTMLInputElement>){
    if(event.nativeEvent.isComposing)return
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault()
      if(!expanded){onOpen();return}
      const next=Math.max(0,Math.min(results.length-1,index+(event.key==='ArrowDown'?1:-1)))
      if(results[next])setChoice({item:results[next],index:next})
    }else if(expanded&&event.key==='Enter'&&results[index]){
      event.preventDefault()
      choose(results[index])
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
      onChange={event=>{setQuery(event.target.value);setChoice(null);onOpen()}}/>
    {query?<button className="icon-button search-clear" aria-label="清空搜索" onClick={()=>{clear();input.current?.focus()}}><X size={16}/></button>:<kbd>⌘ K</kbd>}
    {mobile&&open&&<button className="icon-button search-close" aria-label="关闭搜索" onClick={()=>onClose(true)}><ChevronLeft size={20}/></button>}
    {expanded&&<div className="search-results" id="place-search-results" ref={list} role="listbox" aria-label="搜索结果">
      {results.length?results.map((result,i)=><button key={result.id} id={`place-result-${i}`} role="option" aria-selected={index===i} tabIndex={-1}
        onMouseDown={event=>event.preventDefault()} className={index===i?'focused':''} onClick={()=>choose(result)}>
        <SearchResultLabel result={result}/><ArrowRight size={15}/>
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
