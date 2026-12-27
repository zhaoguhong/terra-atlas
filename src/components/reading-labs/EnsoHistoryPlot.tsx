import {memo,useRef,type PointerEvent} from 'react'
import {at,count,first,info,last,oni,type Pair} from './EnsoHistoryModel'

const pct=(f:number)=>f*100+'%'
const row=(i:number)=>(i%12+.5)/12
const column=(i:number)=>(Math.floor(i/12)+.5)/(last-first+1)
const monthX=(step:number)=>step/23
const valueY=(i:number)=>(300-oni[i])/600

type Props={state:Pair;select:(n:number)=>void}

function usePicker({state,select}:Props,calendar:boolean){
  const i=at(state.start,state.step)
  const current=calendar?i:state.step
  const touch=useRef<{x:number;y:number}|null>(null)
  const limit=calendar?count:24
  const step=(n:number)=>select(Math.max(0,Math.min(limit-1,n)))
  const byYear=(n:number)=>Math.max(0,Math.min(last-first,Math.floor(i/12)+n))*12+i%12
  const keys:Record<string,number>=calendar?
    {ArrowRight:byYear(1),ArrowLeft:byYear(-1),ArrowDown:i+1,ArrowUp:i-1,PageUp:byYear(10),PageDown:byYear(-10)}:
    {ArrowRight:current+1,ArrowLeft:current-1,ArrowDown:current-1,ArrowUp:current+1,PageUp:current+6,PageDown:current-6}
  function choose(e:PointerEvent<HTMLDivElement>){
    const {x,y,width,height}=e.currentTarget.getBoundingClientRect()
    const u=Math.max(0,Math.min(.99999,(e.clientX-x)/width))
    const v=Math.max(0,Math.min(.99999,(e.clientY-y)/height))
    const value=calendar?Math.floor(u*(last-first+1))*12+Math.floor(v*12):Math.round(u*23)
    if(value!==current)step(value)
  }
  return {
    role:'slider',tabIndex:0,
    'aria-label':calendar?'从历史海温图选择中间月':'对比两个年份的同期海温距平',
    'aria-valuemin':1,'aria-valuemax':limit,'aria-valuenow':current+1,
    'aria-valuetext':calendar?info(i):info(i)+'。对照为'+info(at(state.peer,state.step)),
    'aria-description':calendar?'左右键逐年、上下键逐月查看，Home 和 End 跳到首尾。':'左右键逐月对照，Home 和 End 跳到两端。',
    onKeyDown(e:React.KeyboardEvent){
      if(e.key==='Home')step(0)
      else if(e.key==='End')step(limit-1)
      else if(Object.prototype.hasOwnProperty.call(keys,e.key))step(keys[e.key])
      else return
      e.preventDefault()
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

// One path per colour, not 912 individual DOM elements. The fill encodes the
// numerical anomaly only; CPC's historical period flags are shown separately.
const cells=Array.from({length:9},()=>'')
for(const [i,value] of oni.entries()){
  const bin=Math.max(-4,Math.min(4,Math.round(value/50)))
  cells[bin+4]+='M'+Math.floor(i/12)+' '+i%12+'h1v1h-1Z'
}
const Background=memo(function Background(){
  return <>
    <svg viewBox={'0 0 '+(last-first+1)+' 12'} preserveAspectRatio="none" shapeRendering="crispEdges">
      {cells.map((d,i)=><path key={i} d={d} fill={'var(--eh-'+i+')'}/>)}
    </svg>
    {[1,4,7,10,12].map(m=>
      <i className="eh-axis" key={m} style={{top:pct(row(m-1))}}>{m}月</i>)}
    {[first,1970,1990,2010,last].map(y=>
      <i className="eh-x" key={y} style={{left:pct(column(at(y,0)))}}>{y}</i>)}
  </>
})

export function History(props:Props){
  const i=at(props.state.start,props.state.step)
  return <div className="eh-plot eh-history" {...usePicker(props,true)}>
    <div className="eh-layer" aria-hidden="true">
      <Background/>
      <i className="eh-pin" style={{left:pct(column(i)),top:pct(row(i))}}/>
    </div>
  </div>
}

const Paths=memo(function Paths({start,peer}:{start:number;peer:number}){
  return <>
    {[200,100,0,-100,-200].map(v=>
      <div className={'eh-grid'+(v?'':' eh-zero')} key={v} style={{top:pct((300-v)/600)}}>
        <i className="eh-axis">{v>0?'+':''}{v/100}</i>
      </div>)}
    {[0,6,12,18,23].map(x=>
      <i className="eh-x" key={x} style={{left:pct(monthX(x))}}>{x===12?'次年 ':''}{x%12+1}月</i>)}
    <svg viewBox="0 0 690 600" preserveAspectRatio="none">
      {[peer,start].map(year=><polyline key={year} className={year===peer?'eh-second':'eh-first'}
        points={Array.from({length:24},(_,k)=>k*30+','+(300-oni[at(year,k)])).join(' ')}/>)}
    </svg>
  </>
})

export function Overlay(props:Props){
  const {start,peer,step}=props.state
  const left=pct(monthX(step))
  return <div className="eh-plot eh-overlay" {...usePicker(props,false)}>
    <div className="eh-layer" aria-hidden="true">
      <Paths start={start} peer={peer}/>
      <i className="eh-guide" style={{left}}/>
      <i className="eh-mark eh-first" style={{left,top:pct(valueY(at(start,step)))}}/>
      <i className="eh-mark eh-second" style={{left,top:pct(valueY(at(peer,step)))}}/>
    </div>
  </div>
}
