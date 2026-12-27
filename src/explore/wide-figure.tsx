import {useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {ArrowLeft,ArrowRight} from 'lucide-react'

// Keep the geographic labels anchored to the same coordinates as the image.
// Only enlarge the figure when text zoom would make its labels collide.
export function WideFigure({children,label,center=.5,enabled=true}:{
  children:ReactNode; label:string; center?:number; enabled?:boolean
}) {
  const box=useRef<HTMLDivElement>(null)
  const [edges,setEdges]=useState({west:false,east:false})
  const active=edges.west||edges.east
  function sync() {
    const el=box.current!
    const west=el.scrollLeft>1, east=el.scrollLeft+el.clientWidth<el.scrollWidth-1
    setEdges(old=>old.west===west&&old.east===east?old:{west,east})
  }
  useLayoutEffect(()=>{
    const el=box.current!
    const measure=()=>{
      if(el.scrollWidth>el.clientWidth)el.scrollLeft=el.scrollWidth*center-el.clientWidth/2
      sync()
    }
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure)
    observer?.observe(el)
    measure()
    return ()=>observer?.disconnect()
  },[center,enabled])
  function pan(direction:number) {
    const el=box.current!
    el.scrollBy({left:direction*el.clientWidth*.72})
  }
  return <div className="story-pan" data-enabled={enabled}>
    <div className="story-pan-tools" hidden={!active}>
      <button type="button" disabled={!edges.west} onClick={()=>pan(-1)}><ArrowLeft size={16}/>向西看</button>
      <button type="button" disabled={!edges.east} onClick={()=>pan(1)}>向东看<ArrowRight size={16}/></button>
    </div>
    <div className="story-pan-window" ref={box} role={active?'region':undefined}
      aria-label={active?label+'，可左右平移':undefined} tabIndex={active?0:undefined} onScroll={sync}>
      {children}
    </div>
  </div>
}
