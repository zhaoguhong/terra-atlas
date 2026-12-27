import {ArrowDownRight,ArrowUpRight,ChevronRight,Download} from 'lucide-react'
import {formatRouteKm,maxRouteLatitude,terrainCellMeters,type planRouteTerrain,type RouteSample,type routeStops,type terrainSummary} from '../lib/route-profile'

type Props = {
  stops:ReturnType<typeof routeStops>
  samples:RouteSample[]
  summary:ReturnType<typeof terrainSummary>
  plan:ReturnType<typeof planRouteTerrain>
  current:RouteSample
  reading:boolean
  onLocate:(index:number)=>void
  onExport?:()=>void
}

export function meters(height:number|null|undefined) {
  return height==null?'—':Math.round(height).toLocaleString('zh-CN')+' 米'
}

export default function RouteDetails({stops,samples,summary,plan,current,reading,onLocate,onExport}:Props){
  const latitude=current.coordinate[1]
  return <details className="planner-details">
    <summary><span>沿线数据</span><small>高程样点 {summary.valid} / {samples.length}</small><ChevronRight size={16}/></summary>
    <ol className="planner-segments">
      {stops.map(({point,leg,sampleIndex},i)=><li key={i}>
        <button onClick={()=>onLocate(sampleIndex)} disabled={sampleIndex<0} aria-current={samples[sampleIndex]===current?'location':undefined}>
          <span>{i===0?'起点':i===stops.length-1?'终点':`途经点 ${i}`}</span><strong>{point.name}</strong>
          <span className="planner-segment-height">
            <b>{samples[sampleIndex]?.elevation==null?(reading?'高程读取中':'高程缺失'):meters(samples[sampleIndex].elevation)}</b>
            <small>{i===0?'0 公里':`上一段 ${formatRouteKm(leg)} 公里`}</small>
          </span>
        </button>
      </li>)}
    </ol>
    {summary.valid===samples.length&&<dl className="planner-elevation-details">
      <div><dt><ArrowUpRight size={13}/>累计上升</dt><dd>约 {meters(summary.gain)}</dd></div>
      <div><dt><ArrowDownRight size={13}/>累计下降</dt><dd>约 {meters(summary.loss)}</dd></div>
    </dl>}
    <p>{summary.valid} / {samples.length} 个样点有数据，相邻有效样段共 {formatRouteKm(summary.coveredKm)} 公里。全线最大采样间隔 {formatRouteKm(summary.maxStepKm)} 公里。累计升降按相邻样点的高程差求和，间隔内的峰谷可能漏计。</p>
    <p className="planner-grid-scale">Terrarium 第 {plan.zoom} 级，沿线涉及 {plan.groups.size} 张瓦片。
      {Math.abs(latitude)>maxRouteLatitude?'游标已超出瓦片覆盖范围。':
        <>游标处一个像元宽约 {terrainCellMeters(plan.zoom,latitude)} 米。读数取自样点所在的像元，像元宽度表示地面尺度，不能用来判断测高误差。</>}</p>
    <button className="planner-add" onClick={onExport} disabled={!onExport}><Download size={15}/>导出样点 CSV</button>
  </details>
}
