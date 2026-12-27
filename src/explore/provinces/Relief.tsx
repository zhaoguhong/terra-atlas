import {memo, useEffect, useRef, useState, type PointerEvent} from 'react'
import {Expand, RotateCcw, X, ZoomIn, ZoomOut} from 'lucide-react'
import type {StoryProps} from '../types'
import {caption, locate, relief, sample, type Region} from './model'

// Only the text and its callout leaders change between clues. The entire
// original SVG, including the separate island inset, legend and scale bar,
// always remains inside a passive image. Never inject fetched markup into HTML.
function maskedMap(svg:string, region:Region, n:number) {
  const doc = new DOMParser().parseFromString(svg,'image/svg+xml')
  const root = doc.documentElement
  const labels = Array.from(root.querySelectorAll('text[font-size="21"]'))
  if (root.getAttribute('viewBox')!=='0 0 840 564' || !region.marks.every(name=>labels.some(el=>el.textContent===name))) {
    throw new Error('地形图的地名数据未能识别。')
  }
  root.querySelector('title')!.textContent='省区地形图'
  for (const label of labels) {
    if (region.marks.slice(0,n).includes(label.textContent||'')) continue
    const dot = label.previousElementSibling
    if (dot?.localName==='circle' && dot.getAttribute('fill')==='#435d53') {
      const leader=dot.previousElementSibling
      if (leader?.localName==='path' && leader.getAttribute('stroke')==='#435d53') leader.remove()
      dot.remove()
    }
    label.remove()
  }
  return new XMLSerializer().serializeToString(root)
}

type MapProps = {region:Region; hint:number; active:boolean; at:number; update:StoryProps['update']}
type ImageProps = Pick<MapProps,'region'|'hint'>
const base = import.meta.env.BASE_URL
const Raster = memo(function Raster({region,hint}:ImageProps) {
  const [source,setSource]=useState('')
  const [asset,setAsset]=useState<{src:string; hint:number}>()
  const [error,setError]=useState(false)
  const [request,setRequest]=useState(0)
  const path=base+relief(region)
  // A single source fetch feeds every incremental label state.
  useEffect(()=>{
    const abort=new AbortController()
    fetch(path,{signal:abort.signal}).then(response=>{
      if (!response.ok) throw new Error('地形图不可用')
      return response.text()
    }).then(data=>{if(!abort.signal.aborted) setSource(data)}).catch(()=>{
      if (!abort.signal.aborted) setError(true)
    })
    return ()=>abort.abort()
  },[path,request])
  useEffect(()=>{
    if (!source) return
    try {
      const content = hint===3 ? source : maskedMap(source,region,hint)
      const src=URL.createObjectURL(new Blob([content],{type:'image/svg+xml;charset=utf-8'}))
      setAsset({src,hint})
      return ()=>URL.revokeObjectURL(src)
    } catch { setError(true) }
  },[source,region,hint])
  const alt = hint===3 ? region.name+'地形图。'+caption(region) :
    '省级行政区地形图。'+region.question+(hint?' 已显示地名 '+region.marks.slice(0,hint).join('、'):'')
  return error ? <div className="pr-error" role="alert"><span>地形图暂时无法显示。</span>
    <button onClick={()=>{setSource('');setAsset(undefined);setError(false);setRequest(n=>n+1)}}><RotateCcw size={15}/>重新加载</button>
  </div> : asset?.hint===hint ? <img alt={alt} width={840} height={564} src={asset.src} draggable={false}
    onError={()=>setError(true)}/> : <span className="pr-wait" role="status">正在打开地形图…</span>
})

function Transect({region,at,update}:Pick<MapProps,'region'|'at'|'update'>) {
  const drag=useRef<number|null>(null)
  const profile=sample(region)
  const [a,b]=profile.points
  const cursor=locate(profile,at)
  const coords={x1:a[0],y1:a[1],x2:b[0],y2:b[1]}
  function change(e:PointerEvent<SVGLineElement>) {
    const box=e.currentTarget.ownerSVGElement!.getBoundingClientRect()
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const x=(e.clientX-box.left)*840/box.width-a[0],y=(e.clientY-box.top)*564/box.height-a[1]
    const t=Math.min(1,Math.max(0,(x*dx+y*dy)/(dx*dx+dy*dy)))
    const i=Math.round((profile.meters.length-1)*t)
    update({at:Math.round(profile.meters[i]*1000/cursor.length)})
  }
  return <svg className="pr-transect" viewBox="0 0 840 564" aria-hidden="true">
    <line {...coords} stroke="#fffef4" strokeWidth={6}/>
    <line {...coords} stroke="#1b4949" strokeWidth={3} strokeDasharray="9 5"/>
    {[a,b].map(([x,y],i)=><g key={i}>
      <circle cx={x} cy={y} r={4} fill="#173c3c" stroke="#fff" strokeWidth={1.5}/>
      <g transform={'translate('+x+' '+(y>445?y-41:y+24)+')'}>
        <circle r={16} fill="#143d3e" stroke="#fff" strokeWidth={2}/>
        <text fill="#fff" fontWeight={650} fontSize={20} y={7} textAnchor="middle">{i?'B':'A'}</text>
      </g>
    </g>)}
    <circle cx={cursor.x} cy={cursor.y} r={10} fill="#a73f15" stroke="#fff" strokeWidth={3}/>
    <line {...coords} stroke="transparent" strokeWidth={36} strokeLinecap="round" vectorEffect="non-scaling-stroke"
      style={{pointerEvents:'stroke',touchAction:'none',cursor:'crosshair'}}
      onPointerDown={e=>{
        if(e.button!==0||!e.isPrimary)return
        drag.current=e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        change(e)
      }}
      onPointerMove={e=>{if(e.pointerId===drag.current)change(e)}}
      onLostPointerCapture={()=>{drag.current=null}}/>
  </svg>
}
function Figure({region,hint,at,active,update}:MapProps) {
  return <div className="pr-map">
    <Raster key={region.id} region={region} hint={hint}/>
    {active && <Transect region={region} at={at} update={update}/>}
  </div>
}

export default function Relief(props:MapProps) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [open,setOpen]=useState(false)
  const [zoom,setZoom]=useState(false)
  const title=props.hint===3 ? props.region.name+'地形图' : '省区地形图'
  return <div className="pr-sheet">
    <Figure {...props}/>
    <button className="pr-expand" aria-label={'放大'+title} onClick={()=>{setOpen(true);dialog.current?.showModal()}}>
      <Expand size={15}/>放大
    </button>
    <dialog ref={dialog} aria-label={title} onClose={()=>{setOpen(false);setZoom(false)}}
      onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      <div className="pr-dialog-bar"><strong>{title}</strong>
        <button onClick={()=>setZoom(n=>!n)}>{zoom?<ZoomOut size={16}/>:<ZoomIn size={16}/>}{zoom?'完整图幅':'放大细看'}</button>
        <button aria-label="关闭地形大图" onClick={()=>dialog.current?.close()}><X size={20}/></button>
      </div>
      <div className="pr-scroll" data-zoom={zoom || undefined}>{open && <Figure {...props}/>}</div>
    </dialog>
  </div>
}
