import {useId} from 'react'
import {formatRouteKm as number,type RouteSample} from '../lib/route-profile'

type Props = {samples:RouteSample[]; index:number; selectedIndex:number; peakIndices:number[]; onInspect:(index:number)=>void; onPreview:(index:number|null)=>void}
const elevationText=(sample:RouteSample)=>sample.elevation===null?'高程缺失':`${Math.round(sample.elevation).toLocaleString('zh-CN')} 米`

export default function RoutePlannerProfile({samples,index,selectedIndex,peakIndices,onInspect,onPreview}:Props){
  const gradient=useId()
  const current=samples[index], selected=samples[selectedIndex], length=samples.at(-1)!.km
  const elevations=samples.flatMap(sample=>sample.elevation===null?[]:[sample.elevation])
  const low=Math.min(...elevations), high=Math.max(...elevations)
  const unit=10**Math.floor(Math.log10(Math.max(15,high-low)/3))
  const interval=Math.max(5,Math.ceil((high-low)/unit/3)*unit)
  const floor=Math.floor(low/interval)*interval
  const ceiling=Math.max(floor+interval,Math.ceil(high/interval)*interval)
  const x=(km:number)=>km/length*1000
  const y=(elevation:number)=>96-(elevation-floor)/(ceiling-floor)*92
  const runs:RouteSample[][]=[]
  let run:RouteSample[]=[]
  for(const sample of samples){
    if(sample.elevation===null){run=[];continue}
    if(!run.length)runs.push(run)
    run.push(sample)
  }
  const ticks=Array.from({length:1+Math.round((ceiling-floor)/interval)},(_,i)=>floor+i*interval)
  return <figure className="planner-profile">
    <figcaption><strong>沿线地形剖面</strong><span>距起点 {number(current.km)} 公里 · {elevationText(current)}</span></figcaption>
    <div className="planner-profile-axis">
      <div className="planner-chart" onPointerLeave={()=>onPreview(null)}>
        {floor<0&&ceiling>0&&<div className="planner-chart-zero" style={{top:y(0)+'%'}}/>}
        {ticks.map(tick=><div key={tick} className="planner-chart-tick" style={{top:y(tick)+'%'}}><span>{tick.toLocaleString('zh-CN')}</span></div>)}
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={gradient} x2="0" y2="100%"><stop stopColor="var(--route-green)" stopOpacity=".5"/><stop offset="1" stopColor="var(--route-green)" stopOpacity=".08"/></linearGradient></defs>
          {runs.map(points=>{
            const component=points.map((point,i)=>`${i?'L':'M'}${x(point.km).toFixed(2)},${y(point.elevation!).toFixed(2)}`).join(' ')
            if(points.length===1) return <path key={points[0].km} d={component+' h.01'} stroke="var(--route-green)" strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
            return <g key={points[0].km}><path d={`${component} V96 H${x(points[0].km)} Z`} fill={`url(#${gradient})`}/>
              <path d={component} fill="none" stroke="var(--route-green)" strokeWidth="1.6" vectorEffect="non-scaling-stroke"/></g>
          })}
        </svg>
        {peakIndices.map(i=><i key={i} aria-hidden="true" className="planner-chart-extreme" style={{left:x(samples[i].km)/10+'%',top:y(samples[i].elevation!)+'%'}}/>)}
        <i className="planner-chart-cursor" style={{left:x(current.km)/10+'%'}}>
          {current.elevation!==null&&<i style={{top:y(current.elevation)+'%'}}/>}
        </i>
        <input type="range" min={0} max={1000} value={Math.round(x(selected.km))} aria-label="沿地形剖面移动" aria-valuetext={`距起点 ${number(selected.km)} 公里，${elevationText(selected)}`}
          onPointerDown={()=>onPreview(null)} onChange={event=>{
            const target=Number(event.currentTarget.value)/1000*length
            const nearest=samples.findIndex(sample=>sample.km>=target)
            const closest=nearest>0&&samples[nearest].km-target>target-samples[nearest-1].km?nearest-1:Math.max(0,nearest)
            // Native keyboard changes can land between samples.
            onInspect(closest===selectedIndex?Math.max(0,Math.min(samples.length-1,selectedIndex+Math.sign(target-selected.km))):closest)
          }} onPointerMove={event=>{
            if(event.pointerType!=='mouse'||event.buttons)return
            const rect=event.currentTarget.getBoundingClientRect()
            const target=(event.clientX-rect.left)/rect.width*length
            const nearest=samples.findIndex(sample=>sample.km>=target)
            onPreview(nearest===-1?samples.length-1:nearest)
          }}/>
      </div>
      <div className="planner-chart-distance"><span>0</span><span>{number(length)} 公里</span></div>
    </div>
  </figure>
}
