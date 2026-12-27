import {useRef, useState, type KeyboardEvent, type PointerEvent} from 'react'
import {ArrowLeftRight, Columns2, GripVertical, Move, RotateCcw, ZoomIn, ZoomOut} from 'lucide-react'
import {centre, clamp, dateText, encode, label, pct, split, url, type Point, type Props} from './model'

const arrows: Record<string,[number,number]> = {
  ArrowRight:[1,0], ArrowLeft:[-1,0], ArrowUp:[0,-1], ArrowDown:[0,1],
}
type Drag = {id:number; kind:'cut'|'window'; offset:Point}
type Assets = Record<string, 'loaded'|'error'>
type ViewerProps = Props & {retry:()=>void}

function Images({view,update,retry}: ViewerProps) {
  const {site,before,after,target,side,cut,spot,moved} = view
  const area = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [assets,setAssets] = useState<Assets>({})
  const frames = [before,after]
  const failed = frames.filter(t=>assets[t.path] === 'error')
  const ready = frames.every(t=>assets[t.path] === 'loaded')

  function position(e:{clientX:number; clientY:number}) {
    const box = area.current!.getBoundingClientRect()
    return {x:(e.clientX-box.left)*site.width/box.width,y:(e.clientY-box.top)*site.height/box.height}
  }
  function show(amount:number) {
    const n = clamp(Math.round(amount),0,100)
    update({cut:n === split ? null : n})
  }
  function select(point:Point) {
    const p = centre(site,side,point)
    update({window:encode(p) === encode(centre(site,side,spot)) ? null : encode(p)})
  }
  function start(e:PointerEvent<HTMLElement>, kind:Drag['kind']) {
    if (e.button !== 0 || !e.isPrimary || drag.current) return
    const p = position(e)
    const origin = kind === 'cut' ? {x:cut*site.width/100,y:0} : target
    drag.current={id:e.pointerId,kind,offset:{x:origin.x-p.x,y:origin.y-p.y}}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e:PointerEvent<HTMLDivElement>) {
    const action = drag.current
    if (!action || e.pointerId !== action.id) return
    const p = position(e)
    if (action.kind === 'cut') show((p.x+action.offset.x)*100/site.width)
    else select({x:p.x+action.offset.x,y:p.y+action.offset.y})
  }
  function end(e:PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === e.pointerId) drag.current=null
  }
  function keyboard(e:KeyboardEvent, kind:Drag['kind']) {
    const delta = arrows[e.key]
    if (kind === 'cut') {
      if (e.key === 'Home') show(0)
      else if (e.key === 'End') show(100)
      else if (delta) show(cut+(delta[0]-delta[1])*(e.shiftKey ? 10 : 1))
      else return
    } else {
      if (!delta) return
      const d = e.shiftKey ? Math.round(side/3) : 4
      select({x:target.x+delta[0]*d, y:target.y+delta[1]*d})
    }
    e.preventDefault()
  }
  const splitView = cut > 0 && cut < 100
  const sliderText = !splitView ? '只看 '+dateText(cut ? before.date : after.date)
    : label(site,before)+' 占左侧 '+cut+'%，'+label(site,after)+' 占右侧 '+(100-cut)+'%'
  // Keep the handle away from the centre of the sampling square. Its
  // horizontal position remains the actual clipping coordinate at all times.
  const handleY = Math.abs(target.y/site.height-.5) > .24 ? .5 : target.y/site.height >= .5 ? .22 : .78
  const busyTop = (target.y-side/2)/site.height < .3
  const firstInset = busyTop && (target.x-side/2)/site.width < .2 ? (target.x+side/2)/site.width+.03 : 0
  const lastInset = busyTop && (target.x+side/2)/site.width > .8 ? 1-(target.x-side/2)/site.width+.03 : 0
  return <>
    <div className="sat-plane" style={{aspectRatio:site.width+' / '+site.height}} ref={area}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onClick={e=>{if(e.target===e.currentTarget) select(position(e))}}>
      {frames.map((frame,i)=><img className="sat-image" key={frame.path}
        src={url(frame)} alt={frame.date+'，'+frame.alt} draggable={false} width={site.width} height={site.height}
        style={{clipPath:i?'inset(0 0 0 '+cut+'%)':'inset(0 '+(100-cut)+'% 0 0)'}}
        onLoad={()=>setAssets(prev=>({...prev,[frame.path]:'loaded'}))}
        onError={()=>setAssets(prev=>({...prev,[frame.path]:'error'}))}/>)}
      {splitView && <div className="sat-seam" style={{left:cut+'%'}}/>}
      <button className="sat-reticle" type="button" aria-label="移动观察框" aria-describedby="sat-move"
        style={{left:pct(target.x/site.width),top:pct(target.y/site.height),
          width:pct(side/site.width),height:pct(side/site.height)}}
        onPointerDown={e=>start(e,'window')} onKeyDown={e=>keyboard(e,'window')}
        onClick={e=>{if (!e.detail) update({window:null})}}>
        <span/><span/><span/><span/>
      </button>
      <div className="sat-knob" tabIndex={0} role="slider" aria-label="两期影像分界线" aria-valuemin={0}
        aria-valuemax={100} aria-valuenow={cut} aria-valuetext={sliderText} aria-describedby="sat-move"
        data-edge={!splitView || undefined} style={{left:cut+'%',top:pct(handleY)}}
        onPointerDown={e=>start(e,'cut')} onKeyDown={e=>keyboard(e,'cut')}>
        <span><GripVertical size={19}/></span>
      </div>
      {cut > 23+firstInset*100 && <span className="sat-year sat-first" style={{left:firstInset?pct(firstInset):undefined}}>{label(site,before)}</span>}
      {cut < 77-lastInset*100 && <span className="sat-year sat-last" style={{right:lastInset?pct(lastInset):undefined}}>{label(site,after)}</span>}
      {!ready && <div className="sat-status" role="status">{failed.length ?
        <><span>{failed.map(frame=>dateText(frame.date)).join('、')} 的影像未能载入</span>
        <button onClick={retry}><RotateCcw size={15}/>重新加载</button></>
        : '正在载入两期影像…'}</div>}
    </div>
    <div className="sat-mode" role="group" aria-label="选择对照方式">
      <button aria-pressed={cut===100} onClick={()=>show(100)}>{dateText(before.date)}</button>
      <button aria-pressed={splitView} onClick={()=>show(split)}><Columns2 size={15}/>滑动对照</button>
      <button aria-pressed={cut===0} onClick={()=>show(0)}>{dateText(after.date)}</button>
      <button aria-label="切换前后两期整图" title="切换前后两期整图" onClick={()=>show(cut===0 ? 100 : 0)}><ArrowLeftRight size={17}/></button>
    </div>
    <div className="sat-hints" id="sat-move">
      <span><Move size={14}/>{splitView?'拖动分界线，点图移动黄框':'点图移动黄框，选择滑动对照可恢复分屏'}</span>
      <span>{site.cue}</span>
      <span className="sat-hidden">用方向键移动，按住 Shift 快移。观察框按回车复位。</span>
    </div>
    <span role="status" className="sat-hidden">{moved?'自选位置 '+target.x+'，'+target.y:'观察'+spot.name}</span>
  </>
}

export function Viewer(props:ViewerProps) {
  const {site,after,before} = props.view
  return <figure className="sat-view" aria-label={site.name+'两期卫星影像'}>
    <Images {...props}/>
    {site.frames.length>2 && <div className="sat-timeline" role="group" aria-label="选择与首期对照的年份">
      <span>{label(site,before)} 对照</span>
      {site.frames.slice(1).map(frame=><button key={frame.date} aria-pressed={frame===after}
        onClick={()=>props.update({date:frame.date,cut:props.view.cut===100?0:props.view.cut})}>{label(site,frame)}</button>)}
    </div>}
    <figcaption>{site.sensor}　·　{site.author}</figcaption>
  </figure>
}

export function Inspector({view,update}:Props) {
  const {site,spot,side,target,zoom,moved,before,after} = view
  const style = {width:pct(site.width/side),height:pct(site.height/side),
    left:pct(.5-target.x/side),top:pct(.5-target.y/side)}
  return <section className="sat-inspector" aria-label="放大同一位置对比">
    <div className="sat-spots" role="group" aria-label="推荐观察位置">
      {site.spots.map((p,i)=><button key={p.name} aria-pressed={!moved && p===spot}
        onClick={()=>update({spot:i+1,window:null})}>{p.name}</button>)}
    </div>
    <div className="sat-pair">
      {[before,after].map(frame=><figure key={frame.path}>
        <div><img style={style} src={url(frame)} alt="" draggable={false}/></div>
        <figcaption>{dateText(frame.date)}</figcaption>
      </figure>)}
    </div>
    <div className="sat-zoom">
      <span>{moved?'自选位置':spot.name} · 同范围</span>
      <button aria-label="缩小观察图" disabled={zoom===-1} onClick={()=>update({zoom:zoom-1})}><ZoomOut size={18}/></button>
      <button aria-label="放大观察图" disabled={zoom===1} onClick={()=>update({zoom:zoom+1})}><ZoomIn size={18}/></button>
      <button aria-label="复位观察框" disabled={!moved && zoom===0} onClick={()=>update({zoom:null,window:null})}><RotateCcw size={16}/></button>
    </div>
    <div className="sat-words" aria-live="polite">
      <p>{site.frames.length>2 ? after.alt : moved ? site.explanation : spot.text}</p>
      {site.frames.length>2 && !moved && <p>{spot.text}</p>}
    </div>
  </section>
}
