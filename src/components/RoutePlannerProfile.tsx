import {useId,useLayoutEffect,useMemo,useRef,type PointerEvent} from 'react'
import {formatRouteKm as number,nearestRouteSample,routeInterval,type routeStops,type RouteSample} from '../lib/route-profile'

type Props = {
  reading:boolean; reference?:RouteSample[]; samples:RouteSample[]; index:number; selectedIndex:number; peakIndices:number[]
  stops:ReturnType<typeof routeStops>; pinned:number[]; onPin:()=>void; onClear:()=>void
  example?:{label:string;note:string;indices:number[]}; onCompare:(indices:number[])=>void
  onInspect:(index:number)=>void; onPreview:(index:number|null)=>void
}
const elevationText=(sample:RouteSample,reading=false)=>sample.elevation===null?(reading?'高程读取中':'高程缺失'):`${Math.round(sample.elevation).toLocaleString('zh-CN')} 米`

function continuousRuns(samples:RouteSample[]){
  const runs:RouteSample[][]=[]
  let run:RouteSample[]=[]
  for(const sample of samples){
    if(sample.elevation===null){run=[];continue}
    if(!run.length)runs.push(run)
    run.push(sample)
  }
  return runs
}

function profileDrawing(samples:RouteSample[],reference:RouteSample[]|undefined,gradient:string){
  const length=Math.max(samples.at(-1)!.km,reference?.at(-1)?.km??0)
  const elevations=[...samples,...(reference??[])].flatMap(sample=>sample.elevation===null?[]:[sample.elevation])
  const low=Math.min(...elevations), high=Math.max(...elevations)
  const unit=10**Math.floor(Math.log10(Math.max(15,high-low)/3))
  const interval=Math.max(5,Math.ceil((high-low)/unit/3)*unit)
  const floor=Math.floor(low/interval)*interval
  const ceiling=Math.max(floor+interval,Math.ceil(high/interval)*interval)
  const x=(km:number)=>km/length*1000
  const y=(elevation:number)=>96-(elevation-floor)/(ceiling-floor)*92
  const runs=continuousRuns(samples)
  const ticks=Array.from({length:1+Math.round((ceiling-floor)/interval)},(_,i)=>floor+i*interval)
  const background=<>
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
      {reference&&continuousRuns(reference).map(points=><polyline key={points[0].km} points={points.map(point=>x(point.km)+','+y(point.elevation!)).join(' ')} fill="none" stroke="var(--route-reference)" strokeDasharray="5 3" strokeWidth="2" vectorEffect="non-scaling-stroke"/>)}
    </svg>
  </>
  return {length,x,y,background}
}

export default function RoutePlannerProfile({reading,reference,samples,index,selectedIndex,peakIndices,stops,pinned,example,onCompare,onPin,onClear,onInspect,onPreview}:Props){
  const gradient=useId()
  const help=useId()
  const comparison=useRef<HTMLDivElement>(null)
  const slider=useRef<HTMLInputElement>(null)
  // Restored pins arrive asynchronously with the first terrain tile. Scrolling
  // then can move the controls between pointerdown and pointerup.
  const revealComparison=useRef(false)
  useLayoutEffect(()=>{
    if(revealComparison.current&&pinned.length)comparison.current?.scrollIntoView({block:'nearest'})
    revealComparison.current=false
  },[pinned])
  function pin(){
    revealComparison.current=true
    onPin()
  }
  const current=samples[index], selected=samples[selectedIndex]
  const currentLength=samples.at(-1)!.km
  // Cursor changes keep both the axes and the potentially 1,600-point drawing.
  const {length,x,y,background}=useMemo(
    ()=>profileDrawing(samples,reference,gradient),
    [samples,reference,gradient],
  )
  const retained=reference&&current.km<=reference.at(-1)!.km
    ?reference[nearestRouteSample(reference,current.km)]
    :undefined
  const [first,second]=pinned
  const next=stops.findIndex(stop=>stop.sampleIndex>index)
  const legEnd=next<0?stops.length-1:next
  const interval=useMemo(()=>second===undefined?null:routeInterval(samples,first,second),[samples,first,second])
  const relief=interval?.relief
  function inspectExtremum(i:number){
    onInspect(i)
    slider.current?.focus()
  }
  const canPin=pinned.length<2&&first!==selectedIndex
  function pointAt(event:PointerEvent<HTMLInputElement>){
    const rect=event.currentTarget.getBoundingClientRect()
    return nearestRouteSample(samples,(event.clientX-rect.left)/rect.width*currentLength)
  }
  return <figure className="planner-profile">
    <figcaption><strong>沿线地形剖面</strong><span>距起点 {number(current.km)} 公里 · {elevationText(current,reading)}{retained&&' · 对照邻近样点 '+elevationText(retained)}</span></figcaption>
    {stops.length>2&&<div className="planner-leg" role="group" aria-label="当前路段">
      {stops.slice(legEnd-1,legEnd+1).map(({point,sampleIndex},n)=>
        <button key={n} onClick={()=>onInspect(sampleIndex)} aria-current={index===sampleIndex?'location':undefined}
          title={point.name}>{point.name||'选点 '+(legEnd+n)}</button>)}
    </div>}
    <div className="planner-profile-axis">
      <div className="planner-chart" onPointerLeave={()=>onPreview(null)}>
        {background}
        {interval&&<div className="planner-chart-span" style={{left:x(Math.min(samples[first].km,samples[second].km))/10+'%',width:x(interval.km)/10+'%'}}/>}
        {peakIndices.map(i=><i key={i} aria-hidden="true" className="planner-chart-extreme" style={{left:x(samples[i].km)/10+'%',top:y(samples[i].elevation!)+'%'}}/>)}
        {pinned.map((i,n)=><span aria-hidden="true" className="planner-chart-pin" key={i} style={{left:x(samples[i].km)/10+'%'}}><b>{n?'乙':'甲'}</b></span>)}
        <i className="planner-chart-cursor" style={{left:x(current.km)/10+'%'}}>
          {current.elevation!==null&&<i style={{top:y(current.elevation)+'%'}}/>}
        </i>
        <input type="range" min={0} style={{width:x(currentLength)/10+'%'}} max={1000} value={Math.round(selected.km/currentLength*1000)} aria-label="沿地形剖面移动" aria-valuetext={`距起点 ${number(selected.km)} 公里，${elevationText(selected,reading)}`}
          ref={slider} aria-describedby={help}
          onKeyDown={event=>{
            const last=samples.length-1
            const destinations:Record<string,number>={
              ArrowLeft:selectedIndex-1,ArrowDown:selectedIndex-1,ArrowRight:selectedIndex+1,ArrowUp:selectedIndex+1,
              Home:0,End:last,PageUp:selectedIndex+10,PageDown:selectedIndex-10,
            }
            if(event.key==='Enter'&&canPin){event.preventDefault();pin()}
            if(Object.prototype.hasOwnProperty.call(destinations,event.key)){
              event.preventDefault()
              onInspect(Math.max(0,Math.min(last,destinations[event.key])))
            }
          }}
          onChange={event=>onInspect(nearestRouteSample(samples,Number(event.currentTarget.value)/1000*currentLength))}
          onPointerDown={event=>{
            if(!event.isPrimary||event.button!==0)return
            event.preventDefault()
            event.currentTarget.focus({preventScroll:true})
            event.currentTarget.setPointerCapture(event.pointerId)
            onInspect(pointAt(event))
          }}
          onPointerMove={event=>{
            if(event.currentTarget.hasPointerCapture(event.pointerId))onInspect(pointAt(event))
            else if(event.pointerType==='mouse'&&!event.buttons)onPreview(pointAt(event))
          }}/>
      </div>
      <div className="planner-chart-distance"><span>0</span><span>{number(length)} 公里</span></div>
    </div>
    <div className="planner-comparison" ref={comparison}>
      <div className="planner-interval">
        {!interval&&<button className="planner-add" disabled={!canPin} onClick={()=>{
          pin()
          slider.current?.focus({preventScroll:true})
        }}>{pinned.length?'固定乙点':'固定甲点'}</button>}
        <span id={help} className={interval||example&&!pinned.length?'planner-sr':undefined}>{interval?'按 Esc 清除选点':pinned.length?'移动游标，再固定乙点':'点按剖面或用方向键选点，回车固定'}</span>
        {example&&!pinned.length&&<button className="planner-add" onClick={()=>{
          revealComparison.current=true
          onCompare(example.indices)
          slider.current?.focus({preventScroll:true})
        }}>对照{example.label}</button>}
        {interval&&<p role="status"><span>甲 → 乙</span>　<span>沿线 {number(interval.km)} 公里</span>
          <i aria-hidden="true"> · </i><span>{interval.change===null?(reading?'高差待定':'高差未知'):
          '高差 '+(Math.round(interval.change)>0?'+':'')+Math.round(interval.change).toLocaleString('zh-CN')+' 米'}</span>
          {!reading&&interval.missing>0&&<small>含 {interval.missing} 个缺测样点</small>}</p>}
        {pinned.length>0&&<button className="planner-add" onClick={onClear}>清除选点</button>}
      </div>
      {pinned.map((i,n)=><button key={i} onClick={()=>onInspect(i)}><b>{n?'乙':'甲'}</b> <span>{number(samples[i].km)} 公里</span><i> · </i><span>{elevationText(samples[i],reading)}</span></button>)}
      {example?.indices.every((index,n)=>index===pinned[n])&&<small className="planner-example-note">{example.note}</small>}
    </div>
    {relief&&<details className="planner-relief" onToggle={event=>{
      if(event.currentTarget.open)event.currentTarget.scrollIntoView({block:'nearest'})
    }}>
      <summary>区间起伏 · {Math.abs(second-first)+1} 个样点</summary>
      <div>从甲到乙，累计上升约 {number(Math.round(relief.gain))} 米，下降约 {number(Math.round(relief.loss))} 米。</div>
      <div className="planner-relief-points">
        <button onClick={()=>inspectExtremum(relief.highest)}>区间最高样点<strong>{elevationText(samples[relief.highest])}</strong></button>
        <button onClick={()=>inspectExtremum(relief.lowest)}>区间最低样点<strong>{elevationText(samples[relief.lowest])}</strong></button>
      </div>
      <small>高差只比较两端。累计升降把相邻样点之间的上坡、下坡分开相加，受采样间隔和栅格精度影响。</small>
    </details>}
  </figure>
}
