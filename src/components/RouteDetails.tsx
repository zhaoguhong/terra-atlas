import {ArrowDownRight,ArrowUpRight,ChevronRight} from 'lucide-react'
import {greatCircleDistance} from '../lib/measure'
import {formatRouteKm,type RoutePoint,type RouteSample,terrainSummary} from '../lib/route-profile'

type Props = {
  points:RoutePoint[]
  samples:RouteSample[]
  summary:ReturnType<typeof terrainSummary>
  onLocate:(index:number)=>void
}

export function meters(height:number|null|undefined) {
  return height==null?'—':Math.round(height).toLocaleString('zh-CN')+' 米'
}

export default function RouteDetails({points,samples,summary,onLocate}:Props){
  let total=0
  const stops=points.map((point,index)=>{
    const leg=index===0?0:greatCircleDistance(points[index-1].coordinate,point.coordinate)
    total+=leg
    const sampleIndex=samples.findIndex(sample=>Math.abs(sample.km-total)<1e-6)
    return {point,leg,sampleIndex}
  })
  const end=samples.at(-1)
  return <details className="planner-details">
    <summary>沿线数据 <ChevronRight size={16}/></summary>
    <dl className="planner-elevation-details">
      <div><dt>起点高程</dt><dd>{meters(samples[0]?.elevation)}</dd></div>
      <div><dt>终点高程</dt><dd>{meters(end?.elevation)}</dd></div>
      {summary.valid===samples.length&&<><div><dt><ArrowUpRight size={13}/>累计上升</dt><dd>约 {meters(summary.gain)}</dd></div>
        <div><dt><ArrowDownRight size={13}/>累计下降</dt><dd>约 {meters(summary.loss)}</dd></div></>}
    </dl>
    <ol className="planner-segments">
      {stops.map(({point,leg,sampleIndex},i)=><li key={i}>
        <button onClick={()=>onLocate(sampleIndex)} disabled={sampleIndex<0}>
          <span>{i===0?'起点':i===stops.length-1?'终点':`途经点 ${i}`}</span><strong>{point.name}</strong>
          <small>{i===0?'0 公里':`上一段 ${formatRouteKm(leg)} 公里`}</small>
        </button>
      </li>)}
    </ol>
    <p>{summary.valid} / {samples.length} 个样点有数据，相邻有效样段共 {formatRouteKm(summary.coveredKm)} 公里。全线最大采样间隔 {formatRouteKm(summary.maxStepKm)} 公里。累计升降按相邻样点的高程差求和，间隔内的峰谷可能漏计。</p>
  </details>
}
