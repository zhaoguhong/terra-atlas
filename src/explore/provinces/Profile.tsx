import {useMemo, useRef, type KeyboardEvent, type PointerEvent} from 'react'
import type {StoryProps} from '../types'
import {km, locate, pct, sample, type Profile as Data, type Region} from './model'

function paths({meters,heights}:Data,max:number) {
  const length=meters[meters.length-1]
  let group=''
  let start=0, end=0
  const paths:string[]=[]
  function close() {
    if (group) paths.push(group+' L'+end+',100 L'+start+',100Z')
    group=''
  }
  for(let i=0;i<heights.length;i++) {
    const h=heights[i]
    if(h===null) {close(); continue}
    end=Number((meters[i]*500/length).toFixed(2))
    if(!group) start=end
    group+=(group?' L':'M')+end+','+(100-h*100/max).toFixed(2)
  }
  close()
  return paths
}

export default function Profile({region,max,at,hint,update}:{
  region:Region; max:number; at:number; hint:number; update:StoryProps['update']
}) {
  const data=sample(region)
  const series=useMemo(()=>paths(data,max),[data,max])
  const cursor=locate(data,at)
  const text='距 A 约 '+km(cursor.meters)+' 千米，'+(cursor.height===null?'无可用高程':'海拔约 '+cursor.height+' 米')
  const drag=useRef<number|null>(null)
  function change(e:PointerEvent<HTMLDivElement>) {
    const rect=e.currentTarget.getBoundingClientRect()
    update({at:Math.max(0,Math.min(1000,Math.round((e.clientX-rect.left)*1000/rect.width)))})
  }
  function key(e:KeyboardEvent) {
    const d=e.key==='ArrowRight'||e.key==='ArrowUp'?1:e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:0
    if (e.key==='Home') update({at:0})
    else if(e.key==='End') update({at:1000})
    else if(d) {
      const next=Math.max(0,Math.min(data.meters.length-1,cursor.index+d*(e.shiftKey?10:1)))
      update({at:Math.round(data.meters[next]*1000/cursor.length)})
    } else return
    e.preventDefault()
  }
  const offset=pct(cursor.fraction)
  const name=(i:number) => hint===3||region.marks.slice(0,hint).includes(region.line[i]) ? region.line[i] : i?'终点':'起点'
  return <div className="pr-section">
    <div className="pr-section-ends"><strong>A {name(0)}</strong>
      <small>约 {km(cursor.length)} 千米</small><strong>B {name(1)}</strong>
    </div>
    <div className="pr-section-stage">
      <span>{max} 米</span><span>0</span>
      <div className="pr-chart" role="slider" tabIndex={0} aria-label={(hint===3?region.name:'省区')+'地形剖面'}
        aria-valuemin={0} aria-valuemax={1000} aria-valuenow={at} aria-valuetext={text} onKeyDown={key}
        onPointerDown={e=>{
          if(e.button!==0||!e.isPrimary) return
          drag.current=e.pointerId
          e.currentTarget.setPointerCapture(e.pointerId)
          change(e)
        }}
        onPointerMove={e=>{if(drag.current===e.pointerId)change(e)}}
        onLostPointerCapture={()=>{drag.current=null}}>
        <svg viewBox="0 0 500 100" preserveAspectRatio="none" aria-hidden="true">
          {series.map((d,i)=><path key={i} d={d} vectorEffect="non-scaling-stroke"/>)}
        </svg>
        <i style={{left:offset}}/>
        {cursor.height!==null && <b style={{left:offset,bottom:pct(cursor.height/max)}}/>}
      </div>
    </div>
    <output>{text}</output>
  </div>
}
