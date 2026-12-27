import {useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react'
import text from '../../../data/reading/explore/world-globe.json'
import {clamp, coordinates, lonScale, parallel, poleView, radians, rows, unproject, wrap, type Point} from './WorldGlobeModel'

const sea='#12647b', land='#e0c582'
const width=2880
const colour=(r:number,g:number,b:number)=>new Uint32Array(new Uint8Array([r,g,b,255]).buffer)[0]
const wet=colour(18,100,123),dry=colour(224,197,130)
let mask:Uint32Array|undefined
function raster() {
  if(mask)return mask
  // One bit per sample. The full reusable globe mask stays below 510 KiB.
  const pixels=new Uint32Array(width*rows.length/32)
  const scale=width/(360*lonScale)
  for(let y=0;y<rows.length;y++){
    const cuts=rows[y]
    for(let j=0;j<cuts.length;j+=2){
      const end=y*width+Math.round(cuts[j+1]*scale)
      for(let p=y*width+Math.round(cuts[j]*scale);p<end;p++)pixels[p>>>5]|=1<<(p&31)
    }
  }
  mask=pixels
  return pixels
}

// Inverse orthographic projection. Horizontal drags reuse the full set of
// inverse coordinates. Only the source column offset changes with longitude.
function frame(lat:number,size:number) {
  const raw=raster()
  const image=new ImageData(size,size)
  const rgba=new Uint32Array(image.data.buffer)
  const left=new Uint16Array(size)
  const columns=new Uint16Array(size*size)
  const offsets=new Uint32Array(size*size)
  const north=Math.sin(lat*radians),equator=Math.cos(lat*radians)
  for(let j=0;j<size;j++){
    const y=1-(j+.5)*2/size
    left[j]=Math.round((1-Math.sqrt(1-y*y))*size/2)
    for(let i=left[j];i<size-left[j];i++){
      const x=(i+.5)*2/size-1
      const z=Math.sqrt(Math.max(0,1-y*y-x*x))
      const phi=Math.asin(clamp(equator*y+north*z,-1,1))/radians
      const delta=Math.atan2(x,equator*z-north*y)/radians
      const n=j*size+i
      columns[n]=Math.floor((delta+180)*width/360)%width
      offsets[n]=parallel(phi)*width
    }
  }
  return (ctx:CanvasRenderingContext2D,lon:number)=>{
    const shift=(width+Math.round(lon*width/360))%width
    for(let j=0;j<size;j++){
      const stop=(j+1)*size-left[j]
      for(let n=j*size+left[j];n<stop;n++){
        const x=columns[n]+shift
        const p=offsets[n]+(x<width?x:x-width)
        rgba[n]=(raw[p>>>5]&(1<<(p&31)))?dry:wet
      }
    }
    ctx.putImageData(image,0,0)
  }
}

// A real initial view for prerendering, slow devices and unavailable canvas.
// The compact path describes the same coast, shaded by the shared overlay.
function Still({view}:{view:Point}) {
  const path=useMemo(()=>{
    let d=''
    for(let j=0;j<160;j++){
      const y=1-(j+.5)/80
      let start=-1
      for(let i=0;i<=160;i++){
        const x=(i+.5)/80-1
        let solid=false
        if(x*x+y*y<=1){
          const p=unproject(view,x,y)
          const cuts=rows[parallel(p.lat)]
          const u=(p.lon+180)*lonScale
          for(let k=0;k<cuts.length && cuts[k]<=u;k+=2){
            if(u<cuts[k+1]){solid=true;break}
          }
        }
        if(solid && start<0)start=i
        if(!solid && start>=0){
          d+='M'+start+' '+j+'h'+(i-start)+'v1H'+start+'Z'
          start=-1
        }
      }
    }
    return d
  },[view.lat,view.lon])
  return <svg className="wg-earth" viewBox="0 0 160 160" aria-hidden="true">
    <circle cx="80" cy="80" r="80" fill={sea}/><path d={path} fill={land} shapeRendering="crispEdges"/>
  </svg>
}

function Surface({view,drag}:{view:Point;drag:boolean}) {
  const ref=useRef<HTMLCanvasElement>(null)
  const [ready,setReady]=useState(false)
  const [visible,setVisible]=useState(false)
  const render=useRef<{size:number;lat:number;draw:ReturnType<typeof frame>}|null>(null)
  useEffect(()=>{
    if(!window.IntersectionObserver){setVisible(true);return}
    const watcher=new IntersectionObserver(records=>{
      if(records.some(r=>r.isIntersecting)){setVisible(true);watcher.disconnect()}
    },{rootMargin:'280px'})
    watcher.observe(ref.current!)
    return ()=>watcher.disconnect()
  },[])
  useEffect(()=>{
    if(!visible)return
    const canvas=ref.current!
    const ctx=canvas.getContext('2d')
    if(!ctx)return
    const size=drag?228:500
    if(render.current?.size!==size || render.current.lat!==view.lat){
      if(canvas.width!==size){canvas.width=size;canvas.height=size}
      render.current={size,lat:view.lat,draw:frame(view.lat,size)}
    }
    render.current.draw(ctx,view.lon)
    setReady(true)
  },[visible,view.lat,view.lon,drag])
  return <>
    {!ready && <Still view={view}/>}
    <canvas ref={ref} width={160} height={160} className="wg-earth" aria-hidden="true" data-ready={ready}/>
  </>
}

function projection(view:Point) {
  const n=Math.sin(view.lat*radians),e=Math.cos(view.lat*radians)
  return (lon:number,lat:number)=>{
    const dx=(lon-view.lon)*radians
    const h=Math.sin(lat*radians),v=Math.cos(lat*radians),z=v*Math.cos(dx)
    return {x:50+50*v*Math.sin(dx),y:50-50*(e*h-n*z),depth:n*h+e*z}
  }
}

function Overlay({view,ringAt}:{view:Point;ringAt?:number}) {
  const project=projection(view)
  const grid=useMemo(()=>{
    let d=''
    function line(meridian:boolean,angle:number) {
      let pen=false
      for(let t=meridian?-90:-180;t<=(meridian?90:180);t+=5){
        const p=meridian?project(angle,t):project(t,angle)
        if(p.depth>=-1e-9)d+=(pen?'L':'M')+p.x.toFixed(1)+' '+p.y.toFixed(1)
        pen=p.depth>=-1e-9
      }
    }
    for(let lon=-180;lon<180;lon+=30)line(true,lon)
    for(let lat=-60;lat<=60;lat+=30)line(false,lat)
    return d
  },[view.lat,view.lon])
  const radius=ringAt===undefined?0:50*Math.cos(ringAt*radians)
  const tags:{name:string;x:number;y:number}[]=[]
  if(ringAt===undefined){
    for(const {name,lat,lon} of text.labels){
      const p=project(lon,lat)
      if(p.depth<.43 || p.x<10 || p.x>90 || p.y<6 || p.y>94)continue
      const y=Math.abs(p.x-50)<12&&Math.abs(p.y-50)<6?43:p.y
      if(tags.some(t=>Math.abs(t.x-p.x)<21 && Math.abs(t.y-y)<8))continue
      tags.push({x:p.x,y,name})
    }
  }
  return <>
    <div className="wg-shade"/>
    <svg className="wg-grid" viewBox="0 0 100 100" aria-hidden="true">
      <path d={grid} stroke="#fff" opacity=".31" strokeWidth=".23" fill="none"/>
      {ringAt===undefined?<g>
        <circle cx={50} cy={50} r={2.5} fill="none" stroke="#092e3c" strokeWidth=".8"/>
        <circle cx={50} cy={50} r={1.9} fill="#c5491d" stroke="#fff" strokeWidth=".8"/>
      </g>:<>
        <circle cx={50} cy={50} r={radius} fill="none" stroke="#0a2633" strokeWidth="1.3"/>
        <circle cx={50} cy={50} r={radius} fill="none" stroke="#fff0b2" strokeWidth=".72"/>
        <circle cx={50+radius} cy={50} r="2.1" fill="#c5491d" stroke="#fff" strokeWidth=".85"/>
      </>}
    </svg>
    {tags.map(p=><span key={p.name} aria-hidden="true" className="wg-tag" style={{left:p.x+'%',top:p.y+'%'}}>{p.name}</span>)}
    {ringAt!==undefined && Math.abs(ringAt)<78 && <span className="wg-pole" aria-hidden="true">{ringAt<0?'南极':'北极'}</span>}
  </>
}

type Drag = {x:number;y:number;width:number;id:number;origin:Point;moved:boolean;dx:number;dy:number;turning:boolean}
export default function WorldGlobeSurface({point,ocean,change,changing}:{
  point:Point;ocean:boolean;change:(p:Point)=>void;changing:boolean
}) {
  const view=ocean?poleView(point):point
  const grip=useRef<Drag|null>(null)
  const [drag,setDrag]=useState(false)
  function down(e:PointerEvent<HTMLDivElement>){
    if(!e.isPrimary || e.button!==0)return
    const rect=e.currentTarget.getBoundingClientRect()
    grip.current={x:e.clientX,y:e.clientY,width:rect.width,id:e.pointerId,origin:point,moved:false,
      dx:e.clientX-rect.left-rect.width/2,dy:e.clientY-rect.top-rect.height/2,turning:false}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const g=grip.current
    if(!g || g.id!==e.pointerId)return
    const dx=e.clientX-g.x,dy=e.clientY-g.y
    if(!g.moved){
      if(Math.hypot(dx,dy)<5 || (e.pointerType==='touch' && Math.abs(dy)>Math.abs(dx)))return
      g.moved=true
      // Only follow the angular gesture if it started across the radius.
      // A straight swipe through the pole would jump 180° at the centre.
      const r=Math.hypot(g.dx,g.dy)
      g.turning=ocean && r>.15*g.width && Math.abs(g.dx*dy-g.dy*dx)>.6*r*Math.hypot(dx,dy)
      setDrag(true)
    }
    let turn=-dx*155/g.width
    // Around a pole, the angular motion reverses across the equator.
    if(g.turning){
      if(Math.hypot(g.dx+dx,g.dy+dy)<.05*g.width)return
      turn=(Math.atan2(g.dy+dy,g.dx+dx)-Math.atan2(g.dy,g.dx))/radians*(point.lat<0?-1:1)
    }
    change({lon:wrap(g.origin.lon+turn),lat:ocean?g.origin.lat:g.origin.lat+dy*155/g.width})
  }
  function end(e:PointerEvent<HTMLDivElement>){
    const g=grip.current
    if(!g || g.id!==e.pointerId)return
    grip.current=null
    setDrag(false)
    if(e.type!=='pointerup' || g.moved || Math.abs(e.clientY-g.y)>7)return
    const rect=e.currentTarget.getBoundingClientRect()
    const x=(e.clientX-rect.left)*2/rect.width-1,y=1-(e.clientY-rect.top)*2/rect.height
    if(x*x+y*y<=1)change(unproject(view,x,y))
  }
  function key(e:KeyboardEvent<HTMLDivElement>) {
    const step=e.shiftKey?10:1
    const {lon,lat}=point
    switch(e.key){
      case 'ArrowLeft':change({lat,lon:wrap(lon-step)});break
      case 'ArrowRight':change({lat,lon:wrap(lon+step)});break
      case 'ArrowUp':change({lat:lat+step,lon});break
      case 'ArrowDown':change({lat:lat-step,lon});break
      case 'Home':change({lat,lon:-180});break
      case 'End':change({lat,lon:180});break
      default:return
    }
    e.preventDefault()
  }
  return <div className="wg-sphere" role="slider" tabIndex={0} aria-valuemin={-180} aria-valuemax={180}
    aria-label={ocean?'转动极地地球仪':'转动半球地球仪'} aria-valuenow={point.lon} aria-valuetext={coordinates(point)}
    aria-description="左右方向键调经度，上下方向键调纬度，按住 Shift 每次调 10°。"
    onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onKeyDown={key}>
    <Surface view={view} drag={drag||changing}/>
    <Overlay view={view} ringAt={ocean?point.lat:undefined}/>
  </div>
}
