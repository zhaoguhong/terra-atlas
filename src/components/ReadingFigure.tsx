import {lazy,Suspense,useEffect,useMemo,useRef,useState} from 'react'
import {Expand,Map as MapIcon,X,ZoomIn,ZoomOut} from 'lucide-react'
import {mediaById} from '../lib/reading-figures'
import {useLabState} from '../lib/lab-state'
import {knowledge} from '../lib/catalog'
import inlinePreviews from '../../data/reading/explore/inline-previews.json'
const ReadingInlineMap=lazy(()=>import('./ReadingInlineMap'))
import LoadBoundary from './LoadBoundary'
import ReadingMapLinks from './ReadingMapLinks'
import './ReadingInlineMap.css'

// Each expanded figure owns a WebGL context. Opening another figure releases
// the previous one rather than accumulating live maps throughout a long essay.
const closeFigureMaps=new Set<()=>void>()
const mobileFigures=new Map(Object.entries(inlinePreviews).map(([id,value])=>[id,value.path]))

interface Props {id:string;compact?:boolean;onExplore?:(id:string)=>void}

export default function ReadingFigure(props:Props){
  const pair=!props.compact&&props.onExplore&&mediaById.get(props.id)?.comparison
  return pair?<PairedFigure key={props.id} {...props} other={pair.otherId}/>:<Figure {...props}/>
}

// Only paired figures need storage or page lifecycle listeners. The map and
// dialog close on navigation, but the reader's choice follows this entry.
function PairedFigure({other,...props}:Props&{other:string}){
  const [selected,choose]=useLabState('figure-'+props.id,props.id,id=>id===props.id||id===other)
  return <Figure {...props} selected={selected} choose={choose}/>
}

function Figure({id,compact=false,onExplore,selected,choose}:Props&{selected?:string;choose?:(value:string)=>void}){
  const primary=mediaById.get(id)
  const comparison=!compact&&onExplore&&primary?.comparison
  const alternate=comparison?mediaById.get(comparison.otherId):undefined
  const item=alternate&&selected===alternate.id?alternate:primary
  const dialog=useRef<HTMLDialogElement>(null)
  const frame=useRef<HTMLDivElement>(null)
  const [near,setNear]=useState(compact||!onExplore)
  useEffect(()=>{
    if(near)return
    const root=frame.current?.closest('.reading-body')
    if(!root||!frame.current||!('IntersectionObserver' in window)){setNear(true);return}
    // Native lazy loading can fetch several megabytes above a deep link.
    // Reserve the whole figure, then start its request one short scroll away.
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){
        observer.disconnect()
        setNear(true)
      }
    },{root,rootMargin:'480px 0px'})
    observer.observe(frame.current)
    return ()=>observer.disconnect()
  },[near])
  const [failed,setFailed]=useState(false)
  const [skipPreview,setSkipPreview]=useState<string>()
  const [enlarged,setEnlarged]=useState(false)
  const [zoomed,setZoomed]=useState(false)
  const [mapOpen,setMapOpen]=useState(false)
  const mapButton=useRef<HTMLButtonElement>(null)
  const places=useMemo(()=>(item?.placeIds||[]).flatMap(id=>{const card=knowledge.find(card=>card.id===id);return card&&card.mapRole!=='concept'?[card]:[]}),[item])
  useEffect(()=>{setFailed(false);setMapOpen(false)},[item?.id])
  useEffect(()=>{
    const close=()=>setMapOpen(false)
    closeFigureMaps.add(close)
    return()=>{closeFigureMaps.delete(close)}
  },[])
  if(!item)return null
  const src=import.meta.env.BASE_URL+item.path
  const preview=skipPreview===item.id?undefined:mobileFigures.get(item.id)
  const illustrated=item.kind==='illustration'
  function toggleMap(){if(!mapOpen)for(const close of closeFigureMaps)close();setMapOpen(!mapOpen)}
  function closeMap(){setMapOpen(false);mapButton.current?.focus({preventScroll:true})}
  function enlarge(event:React.MouseEvent<HTMLButtonElement>){
    // WebKit does not focus a clicked button. Give the native dialog the
    // correct return target, including the second button in the caption.
    event.currentTarget.focus({preventScroll:true})
    setEnlarged(true)
    dialog.current?.showModal()
  }
  return <figure className={`reading-figure${compact?' compact':''}${illustrated?' reading-illustration':''}`} data-media-id={id} data-reading-anchor={'figure-'+id}>
    {comparison&&alternate&&primary&&<div className="reading-time-pair">
      <h3>{comparison.title}</h3><p>{comparison.prompt}</p>
      <div className="reading-choice" role="group" aria-label={comparison.title}>
        {[primary,alternate].map((frame,index)=><button type="button" key={frame.id} aria-pressed={item.id===frame.id} onClick={()=>choose?.(frame.id)}>{comparison.labels[index]}</button>)}
      </div>
      <noscript><a href={import.meta.env.BASE_URL+alternate.path}>{alternate.title}</a></noscript>
    </div>}
    <div className="reading-image-frame" ref={frame}>{failed?<div className="reading-image-error"><p>{item.alt}</p><button onClick={()=>setFailed(false)}>重新加载图片</button></div>:<button className="reading-image-button" aria-label={`放大图片：${item.title}`} onClick={enlarge}>
      <picture>
        {preview&&<source media="(max-width: 559px)" srcSet={near?import.meta.env.BASE_URL+preview:undefined} data-preview={import.meta.env.SSR?import.meta.env.BASE_URL+preview:undefined}/>}
        <img src={near?src:undefined} data-figure={near?undefined:src} width={item.width} height={item.height} style={{aspectRatio:item.width+'/'+item.height}} alt={item.alt} loading="lazy" decoding="async"
          onError={event=>preview&&event.currentTarget.currentSrc.endsWith(preview)?setSkipPreview(item.id):setFailed(true)}/>
      </picture>
      {import.meta.env.SSR&&!near&&<noscript><picture>
        {preview&&<source media="(max-width: 559px)" srcSet={import.meta.env.BASE_URL+preview}/>}
        <img src={src} width={item.width} height={item.height} alt={item.alt} loading="lazy"/>
      </picture></noscript>}
      <span><Expand size={14}/>查看大图</span>
    </button>}
    <div className="reading-image-actions">{!failed&&<button aria-label={`查看大图：${item.title}`} onClick={enlarge}><Expand size={14}/>查看大图</button>}{!!places.length&&<button ref={mapButton} aria-label={'看地图：'+item.title} aria-expanded={mapOpen} aria-controls={'reading-map-'+id} onClick={toggleMap}><MapIcon size={15}/>{mapOpen?'收起地图':'看地图'}</button>}</div></div>
    {mapOpen&&!!places.length&&<LoadBoundary label="配图地图"><Suspense fallback={<p role="status">正在打开配图地图…</p>}><ReadingInlineMap id={id} title={item.title} places={places} onClose={closeMap} onExplore={onExplore}/></Suspense></LoadBoundary>}
    <figcaption><span aria-live={comparison?'polite':undefined}>{item.caption}</span><small>{item.author} · <a href={item.licenseUrl} target="_blank" rel="noopener noreferrer">{item.license}</a> · <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{item.kind==='photo'?'图片来源':'参考资料'}</a></small></figcaption>
    {illustrated&&onExplore&&!!places.length&&!mapOpen&&<ReadingMapLinks ids={places.map(place=>place.id)} title="图中地点" prefix="在山河图中探索：" onPick={onExplore}/>}
    <dialog ref={dialog} className="reading-image-dialog" aria-label={item.title} onClose={()=>{setEnlarged(false);setZoomed(false)}} onClick={event=>{if(event.target===dialog.current)dialog.current.close()}}><button className="icon-button" aria-label="关闭大图" onClick={()=>dialog.current?.close()}><X size={20}/></button>{enlarged&&<><div className="reading-image-controls"><button aria-pressed={zoomed} onClick={()=>setZoomed(value=>!value)}>{zoomed?<ZoomOut size={16}/>:<ZoomIn size={16}/>} {zoomed?'适应窗口':'放大细节'}</button><span>{zoomed?'滑动或滚动查看图片各处':'可放大阅读图中标注'}</span></div><div className={'reading-image-canvas'+(zoomed?' is-zoomed':'')} role="region" aria-label="图片细节" tabIndex={zoomed?0:undefined}><img src={src} alt={item.alt} style={zoomed?{width:Math.max(1600,item.width)}:undefined}/></div></>}<p>{item.caption}</p><small>{item.author} · <a href={item.licenseUrl} target="_blank" rel="noopener noreferrer">{item.license}</a> · <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">来源</a></small></dialog>
  </figure>
}
