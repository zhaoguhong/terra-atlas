import {memo,useRef,type PointerEvent} from 'react'
import {coast,land,last,photo,track,type RecordPoint} from './CycloneHistoryTrack'

type Props={q:RecordPoint;select:(i:number)=>void}
type Layer='wind'|'speed'|'pressure'
const pct=(n:number)=>n*100+'%'
const location=(q:RecordPoint)=>({left:pct(q.x),top:pct(q.y)})
const coordinate=(n:number)=>Math.round(n*100)/100
const motion=track.map(q=>coordinate(q.x*9000)+','+coordinate(q.y*5000))
const route=motion.join(' ')
const days=track.filter(q=>q.i===0 || track[q.i-1].day!==q.day)

// Snap to a recorded centre or time. A vertical swipe still scrolls the page.
function usePicker({q,select}:Props,map:boolean){
  const touch=useRef<{x:number;y:number}|null>(null)
  function choose(e:PointerEvent<HTMLDivElement>){
    const {x,y,width,height}=e.currentTarget.getBoundingClientRect()
    const px=e.clientX-x,py=e.clientY-y
    let min=Infinity,index=q.i
    for(const p of track){
      const dx=(map?p.x:p.t)*width-px,dy=map?p.y*height-py:0
      const d=dx*dx+dy*dy
      if(d<min){min=d;index=p.i}
    }
    if(index!==q.i)select(index)
  }
  return {
    role:'slider',tabIndex:0,
    'aria-label':map?'从伊莎贝尔路径选择记录':'按时间选择伊莎贝尔的记录',
    'aria-valuemin':1,'aria-valuemax':track.length,'aria-valuenow':q.i+1,'aria-valuetext':q.label,
    'aria-description':'方向键逐条查看，Home 和 End 跳到两端。',
    onKeyDown(e:React.KeyboardEvent){
      const keys:Record<string,number>={Home:0,End:last,ArrowRight:q.i+1,ArrowUp:q.i+1,
        ArrowLeft:q.i-1,ArrowDown:q.i-1,PageUp:q.i+4,PageDown:q.i-4}
      if(!Object.prototype.hasOwnProperty.call(keys,e.key))return
      e.preventDefault()
      select(Math.max(0,Math.min(keys[e.key],last)))
    },
    onPointerDown(e:PointerEvent<HTMLDivElement>){
      if(!e.isPrimary||e.button!==0)return
      e.currentTarget.setPointerCapture(e.pointerId)
      if(e.pointerType==='touch')touch.current={x:e.clientX,y:e.clientY}
      else choose(e)
    },
    onPointerMove(e:PointerEvent<HTMLDivElement>){
      if(!e.isPrimary||!e.currentTarget.hasPointerCapture(e.pointerId))return
      if(touch.current){
        if(Math.abs(e.clientX-touch.current.x)<Math.max(5,Math.abs(e.clientY-touch.current.y)))return
        touch.current=null
      }
      choose(e)
    },
    onPointerCancel(){touch.current=null},
    onPointerUp(e:PointerEvent<HTMLDivElement>){
      if(e.isPrimary&&touch.current&&Math.abs(e.clientY-touch.current.y)<8)choose(e)
      touch.current=null
    }
  }
}

const Base=memo(function Base(){
  return <>
    <svg viewBox="0 0 9000 5000" preserveAspectRatio="none">
      <path className="cy-coast" d={coast} fillRule="evenodd"/>
      <path className="cy-grid" d="M1000 0v5000M3000 0v5000M5000 0v5000M7000 0v5000M0 500h9000M0 2500h9000M0 4500h9000"/>
      <polyline points={route} className="cy-route cy-future"/>
    </svg>
    <span className="cy-land">北美洲</span>
    <span className="cy-atlantic">北大西洋</span>
    <span className="cy-start" style={location(track[0])}>6 日</span>
    <span className="cy-finish" style={location(track[last])}>20 日</span>
    <span className="cy-landfall" style={location(land)}>18 日登陆</span>
    <span className="cy-north">北 ↑</span>
    {days.map(q=><i key={q.day} className="cy-dot" style={location(q)}/>)}
  </>
})

export function MapPlot(props:Props){
  const {q}=props
  return <div className="cy-plot cy-map" {...usePicker(props,true)}>
    <div className="cy-layer" aria-hidden="true">
      <Base/>
      <svg viewBox="0 0 9000 5000" preserveAspectRatio="none">
        <polyline points={motion.slice(0,q.i+1).join(' ')} className="cy-route"/>
      </svg>
      {q.day===10&&photo.map(p=><i key={p.i} className="cy-photo-dot" style={location(p)}/>)}
      <i className="cy-here" style={location(q)}/>
    </div>
  </div>
}

function ordinate(q:RecordPoint,k:Layer){
  return k==='pressure'?(1020-q.pressure)/120:1-(q[k]??0)/300
}
const lines=(['wind','speed','pressure'] as const).map(k=>({
  k,points:track.filter(q=>q[k]!==null).map(q=>coordinate(840*q.t)+','+coordinate(100*ordinate(q,k))).join(' ')
}))
const Chart=memo(function Chart({pressure}:{pressure:boolean}){
  return <>
    {days.map(q=><i key={q.day} className="cy-day" style={{left:pct(q.t)}}/>)}
    {(pressure?[1020,960,900]:[300,150,0]).map((n,i)=>
      <span key={n} className="cy-axis" style={{top:pct(i/2)}}><span>{n}</span></span>)}
    <svg viewBox="0 0 840 100" preserveAspectRatio="none">
      {lines.filter(({k})=>pressure===(k==='pressure')).map(({k,points})=>
        <polyline key={k} className={'cy-'+k} points={points}/>)}
    </svg>
  </>
})

export function TimePlot(props:Props){
  const {q}=props
  return <div className="cy-plot cy-time" {...usePicker(props,false)}>
    <div aria-hidden="true">
      {q.day===10&&<div className="cy-band" style={{left:pct(photo[0].t),width:pct(1/14)}}/>}
      <div className="cy-cursor" style={{left:pct(q.t)}}/>
      {[false,true].map(pressure=>
        <div key={String(pressure)} className={'cy-chart'+(pressure?' cy-low':'')}>
          <Chart pressure={pressure}/>
          {lines.filter(({k})=>pressure===(k==='pressure')&&q[k]!==null).map(({k})=>
            <i key={k} className={'cy-point cy-'+k} style={{left:pct(q.t),top:pct(ordinate(q,k))}}/>)}
        </div>)}
      {days.filter(q=>q.day%2===0).map(q=><span key={q.day} className="cy-tick" style={{left:pct(q.t)}}>{q.day}日</span>)}
    </div>
  </div>
}
