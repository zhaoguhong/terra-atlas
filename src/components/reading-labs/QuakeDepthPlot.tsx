import {memo,useRef,useState,type PointerEvent} from 'react'
import {columns,km,label,peer, type Quake} from './QuakeDepthModel'
import relief from './QuakeDepthRelief.webp'

const percent=(x:number)=>100*x+'%'
const point=(x:number)=>Math.round(x*100)/100
const horizontal=616
const width=3.9
const mapRows=['21°S','22°S','23°S','24°S']
const depthRows=['0','100','200','300']

type Props={events:Quake[];index:number;select:(q:Quake)=>void}
type LayerProps={map:boolean;events:Quake[]}

// Group the points of each colour into one stroked path with round caps.
// The 0.01 km segments stay smaller than a pixel at every article width.
const Dots=memo(function Dots({map,events}:LayerProps){
  const h=map?334:300
  const paths=['','','']
  for(const e of events){
    paths[e.tone]+='M'+point(e.east*horizontal)+' '+point((map?e.south:e.down)*h)+'h.01'
  }
  return <svg viewBox={'0 0 '+horizontal+' '+h} preserveAspectRatio="none" aria-hidden="true">
    {paths.map((d,i)=>d&&<g key={i} className={'qd-tone-'+i} fill="none" strokeLinecap="round">
      <path d={d} stroke="var(--qd-halo)" strokeWidth={width*2+2.1}/>
      <path d={d} stroke="currentColor" strokeWidth={width*2}/>
    </g>)}
  </svg>
})

function Plot({events,index,select,map,fail}:Props & {map:boolean;fail?:()=>void}){
  const chosen=events[index]
  const other=map?null:peer(chosen)
  const touch=useRef<{x:number;y:number}|null>(null)
  function nearest(e:PointerEvent<HTMLDivElement>){
    const {x,y,width,height}=e.currentTarget.getBoundingClientRect()
    const px=e.clientX-x,py=e.clientY-y
    let best=Infinity,match=chosen
    for(const q of events){
      const dx=q.east*width-px,dy=(map?q.south:q.down)*height-py
      const squared=dx*dx+dy*dy
      if(squared<best){best=squared;match=q}
    }
    if(match!==chosen)select(match)
  }
  return <div className={'qd-plot '+(map?'qd-map':'qd-depth')} role="slider" tabIndex={0}
    aria-label={map?'从震中图选择地震':'从震源剖面选择地震'}
    aria-valuemin={1} aria-valuemax={events.length} aria-valuenow={index+1}
    aria-valuetext={label(chosen)}
    aria-description="左右方向键按经度选择相邻的地震，Home 和 End 跳到两端。"
    onKeyDown={e=>{
      const keys:Record<string,number>={Home:0,End:events.length-1,ArrowRight:index+1,ArrowUp:index+1,
        ArrowLeft:index-1,ArrowDown:index-1,PageUp:index+10,PageDown:index-10}
      if(!Object.prototype.hasOwnProperty.call(keys,e.key))return
      e.preventDefault()
      select(events[Math.min(events.length-1,Math.max(0,keys[e.key]))])
    }}
    onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0)return
      e.currentTarget.setPointerCapture(e.pointerId)
      if(e.pointerType==='touch')touch.current={x:e.clientX,y:e.clientY}
      else nearest(e)
    }}
    onPointerMove={e=>{
      if(!e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId))return
      if(touch.current){
        if(Math.abs(e.clientX-touch.current.x)<Math.max(5,Math.abs(e.clientY-touch.current.y)))return
        touch.current=null
      }
      nearest(e)
    }}
    onPointerCancel={()=>{touch.current=null}}
    onPointerUp={e=>{
      if(e.isPrimary && touch.current && Math.abs(e.clientY-touch.current.y)<8)nearest(e)
      touch.current=null
    }}>
    <div className="qd-layer" aria-hidden="true">
      {map&&fail&&<img className="qd-relief" width={360} height={180} src={relief} decoding="async" alt="" draggable={false} onError={fail}/>}
      {(map?mapRows:depthRows).map((text,i)=>
        <span key={text} className="qd-horizontal" style={{top:percent(i/3)}}><b>{text}</b></span>)}
      {[1,2].map(i=><i key={i} className="qd-grid" style={{left:percent(i/3)}}/>)}
      {map && fail && <><span className="qd-ocean">太平洋</span><span className="qd-land">安第斯山脉</span></>}
      <Dots map={map} events={events}/>
      <i className="qd-guide" style={{left:percent(chosen.east)}}/>
      {other&&<span className="qd-peer" style={{left:percent(other.east),top:percent(other.down)}}/>}
      <span className={'qd-target qd-tone-'+chosen.tone} style={{left:percent(chosen.east),top:percent(map?chosen.south:chosen.down)}}/>
    </div>
  </div>
}

function Longitudes(){
  return <div className="qd-ticks" aria-hidden="true">
    {columns.map((x,i)=><span key={x} style={{left:percent(i/3)}}>{x}°W</span>)}
  </div>
}

export function LinkedPlots(props:Props){
  const [terrain,setTerrain]=useState(true)
  const q=props.events[props.index]
  return <div className="qd-pair">
    <div className="qd-caption"><b>震中位置</b><strong>{q.mag.toFixed(1)} 级</strong><span>北 ↑</span></div>
    <Plot {...props} map fail={terrain?()=>setTerrain(false):undefined}/>
    <Longitudes/>
    <div className="qd-caption qd-side"><b>震源深度</b><strong>{km(q.depth)} 千米</strong><span>西 → 东</span></div>
    <Plot {...props} map={false}/>
    <Longitudes/>
    <div className="qd-key">
      <span><i className="qd-tone-0"/>不足 100</span>
      <span><i className="qd-tone-1"/>100 至不足 200</span>
      <span><i className="qd-tone-2"/>≥ 200 千米</span>
    </div>
    {!terrain&&<button className="qd-retry" onClick={()=>setTerrain(true)}>震中位置仍可查看，重载地形底图</button>}
  </div>
}
