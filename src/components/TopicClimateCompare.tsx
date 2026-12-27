import {useLabState} from '../lib/lab-state'
import {useEffect, useMemo, useRef, useState} from 'react'
import {Thermometer} from 'lucide-react'
import chapterViews from '../../data/reading/explore/climate-views.json'
import {ClimateSitePicker} from './ClimateSitePicker'
import {useLocalJson} from '../lib/learning'
import type {ClimatePlace, ClimateSeries} from '../types'
import climateLegend from '../../public/data/climate-legend.json'
import './ChinaRegionsActivities.css'

type DefaultView = 'china' | 'world' | 'drylands'
type Mode = DefaultView | keyof typeof chapterViews
type Preset = {
  title: string
  a: string
  b: string
  explain: (a: ClimatePlace, b: ClimatePlace) => string
}
const rainfall = (p: ClimatePlace, start = 1, end = 12) =>
  p.precipitation.slice(start - 1, end).reduce((n, v) => n + v, 0)
const rain = (p: ClimatePlace, start?: number, end?: number) => Math.round(rainfall(p, start, end))
const warmMonths = (p: ClimatePlace) => p.temperature.filter(t => t >= 10).length
const range = (p: ClimatePlace) => (Math.max(...p.temperature) - Math.min(...p.temperature)).toFixed(1)
const gap = (a: number, b: number) => Math.abs(a - b).toFixed(1)
const presets: Record<DefaultView, Preset[]> = {
  china: [
    {title:'武汉与拉萨 · 北纬 30° 看海拔',a:'wuhan',b:'lhasa',explain:(a,b)=>
      `两地纬度相差不到 1°。从长江中游到青藏高原，7 月均温相差 ${gap(a.temperature[6],b.temperature[6])} °C。月均温达到 10 °C 的月份，武汉有 ${warmMonths(a)} 个，拉萨附近的格网只有 ${warmMonths(b)} 个。`},
    {title:'北京与武汉',a:'beijing',b:'wuhan',explain:(a,b)=>
      `3 至 5 月，北京的降水量合计约 ${rain(a,3,5)} 毫米，武汉有 ${rain(b,3,5)} 毫米。北京到 7 月，单月降水就有 ${rain(a,7,7)} 毫米。`},
    {title:'哈尔滨与北京',a:'harbin',b:'beijing',explain:(a,b)=>
      `1 月，哈尔滨比北京冷 ${gap(a.temperature[0],b.temperature[0])} °C。到 7 月，两地的温差缩小到 ${gap(a.temperature[6],b.temperature[6])} °C。`},
    {title:'锡林郭勒与河套',a:'xilingol-pasture',b:'hetao-irrigation',explain:(a,b)=>
      `同在内蒙古，锡林郭勒草原这个点年降水约 ${rain(a)} 毫米，河套灌区这个点仅 ${rain(b)} 毫米。黄河水沿干渠和支渠流入田间，补足了灌区农田的用水。`},
    {title:'昆明与广州',a:'kunming',b:'guangzhou',explain:(a,b)=>
      `昆明和广州都在北回归线附近。地势较高的昆明，7 月比广州凉 ${gap(a.temperature[6],b.temperature[6])} °C。昆明最热月和最冷月的均温相差 ${range(a)} °C。`},
  ],
  world: [
    {title:'罗马与上海',a:'rome',b:'shanghai',explain:(a,b)=>
      `6 至 8 月，罗马和上海的气温曲线都在高处。此时罗马正值地中海气候的干季，三个月降水合计约 ${rain(a,6,8)} 毫米。上海受东亚夏季风影响，同期约有 ${rain(b,6,8)} 毫米。`},
    {title:'雷克雅未克与哈尔滨',a:'reykjavik',b:'harbin',explain:(a,b)=>
      `雷克雅未克比哈尔滨偏北约 ${gap(a.coordinates[1],b.coordinates[1])}°，1 月却暖 ${gap(a.temperature[0],b.temperature[0])} °C。北大西洋的海水储存热量，来自海上的气流让冰岛沿海冬季较为温和。`},
    {title:'开罗与武汉',a:'cairo',b:'wuhan',explain:(a,b)=>
      `北纬 30° 附近，开罗全年降水约 ${rain(a)} 毫米。武汉受东亚季风影响，仅 7 月就有约 ${rain(b,7,7)} 毫米。`},
    {title:'纽约与悉尼',a:'new-york',b:'sydney',explain:()=>
      '纽约和悉尼分居赤道南北两侧。纽约的盛夏正赶上悉尼的冬季，两条气温曲线的高点相隔约半年。'},
    {title:'新加坡与内罗毕',a:'singapore',b:'nairobi',explain:(a,b)=>
      `两地离赤道都很近。新加坡最冷月的均温也有 ${Math.min(...a.temperature).toFixed(1)} °C，东非高原上内罗毕最热月的均温只有 ${Math.max(...b.temperature).toFixed(1)} °C。`},
  ],
  drylands: [
    {title:'开罗与武汉',a:'cairo',b:'wuhan',explain:(a,b)=>
      `同在北纬 30° 附近，开罗常受下沉气流影响，年降水约 ${rain(a)} 毫米。武汉最干的月份也有 ${Math.round(Math.min(...b.precipitation))} 毫米。`},
    {title:'利马与东京',a:'lima',b:'tokyo',explain:(a,b)=>
      `两地都靠近太平洋。利马近海的冷水使下层空气降温，空气不易上升，年降水约 ${rain(a)} 毫米。东京的年降水约为 ${rain(b)} 毫米。`},
    {title:'乌鲁木齐与伦敦',a:'urumqi',b:'london',explain:(a,b)=>
      `乌鲁木齐深居大陆内部，最热月和最冷月的均温相差 ${range(a)} °C。伦敦常受大西洋气流影响，年温差只有 ${range(b)} °C。`},
    {title:'锡林郭勒与河套',a:'xilingol-pasture',b:'hetao-irrigation',explain:(a,b)=>
      `锡林郭勒草原这个点年降水约 ${rain(a)} 毫米，其中 6 至 8 月约 ${rain(a,6,8)} 毫米，超过河套灌区这个点全年的 ${rain(b)} 毫米。河套的农田靠引黄灌溉获得水源。`},
  ],
}

const sampleNames: Record<string,string> = {
  'xilingol-pasture':'锡林郭勒','hetao-irrigation':'河套灌区','serengeti-savanna':'塞伦盖蒂',
  'pampas':'潘帕斯','amazon-rainforest':'亚马孙雨林','canadian-boreal-forest':'加拿大北方森林',
  'guilin-karst':'桂林峰林','tarim-river':'塔里木河','yangtze':'长江三峡','qinghai-lake':'青海湖',
}
const localCases = new Set(['xilingol-pasture','hetao-irrigation'])
const label = (p:ClimatePlace) => (p.referenceCardId && sampleNames[p.referenceCardId]) || p.name
const placeId=(p:ClimatePlace)=>p.id.slice('climate-place-'.length)
const greatestGap = (a:number[],b:number[]) => a.reduce((best,value,i)=>
  Math.abs(value-b[i])>Math.abs(a[best]-b[best])?i:best,0)

const latitude = (p: ClimatePlace) => Math.abs(p.coordinates[1]).toFixed(1)+'°'+(p.coordinates[1]<0?'S':'N')
const metrics = (p: ClimatePlace, local: boolean, forest:boolean) => [
  p.temperature[0].toFixed(1)+' °C', p.temperature[6].toFixed(1)+' °C',
  local||forest ? warmMonths(p)+' 个月' : range(p)+' °C', rain(p)+' mm',
  ...(local?[rainfall(p) ? Math.round(rainfall(p,3,5)/rainfall(p)*100)+'%' : '—']:forest?[Math.min(...p.precipitation).toFixed(1)+' mm']:[]),
]

export default function TopicClimateCompare({mode}: {mode: Mode}) {
  const series = useLocalJson<ClimateSeries>('data/learning-climate.json')
  const view=mode==='china'||mode==='world'||mode==='drylands'?undefined:chapterViews[mode]
  const pairs:Preset[]=useMemo(()=>view
    ? view.pairs.map(pair=>({...pair,explain:()=>pair.note}))
    : presets[mode as DefaultView],[mode,view])
  const [selection,choose]=useLabState('climate-'+mode,{a:pairs[0].a,b:pairs[0].b,month:(view?.month??7)-1},
    v=>[v.a,v.b].every(id=>typeof id==='string'&&/^[a-z0-9-]{1,55}$/.test(id))&&Number.isInteger(v.month)&&v.month>=0&&v.month<12)
  const {month}=selection
  const setMonth=(n:number)=>choose(prev=>prev.month===n?prev:{...prev,month:n})
  const setCityA=(a:string)=>choose(prev=>({...prev,a}))
  const setCityB=(b:string)=>choose(prev=>({...prev,b}))
  const local = mode === 'china'||mode==='provinces'
  const showSeason=local||mode==='forests'
  const byId = useMemo(() => new Map((series.data?.places || []).map(p => [p.id, p])), [series.data])
  const {options,places,ids} = useMemo(() => {
    const groups = new Map<number,ClimatePlace[]>()
    const featured = new Set(pairs.flatMap(p=>[p.a,p.b]))
    for(const place of byId.values()){
      if(place.referenceCardId){
        if(!localCases.has(place.referenceCardId)&&!featured.has(placeId(place)))continue
      }else if(local&&!place.inChina)continue
      if(!place.climateValue)continue
      const group = groups.get(place.climateValue) ?? []
      group.push(place)
      groups.set(place.climateValue,group)
    }
    const byName = new Intl.Collator('zh-CN')
    const places=[...groups.values()].flat().sort((a,b)=>byName.compare(label(a),label(b)))
    const options=climateLegend.map(type=>{
      const sites = groups.get(type.value)
      if(!sites)return null
      return <optgroup key={type.code} label={type.code+' · '+type.name}>
        {sites.sort((a,b)=>byName.compare(label(a),label(b))).map(p=>
          <option key={p.id} value={placeId(p)}>{label(p)} · {latitude(p)}</option>)}
      </optgroup>
    })
    return {options,places,ids:new Set(places.map(placeId))}
  },[byId,local,pairs])
  const cityA=ids.has(selection.a)?selection.a:pairs[0].a
  const cityB=ids.has(selection.b)?selection.b:pairs[0].b
  const placeA = byId.get('climate-place-'+cityA)
  const placeB = byId.get('climate-place-'+cityB)
  const active = pairs.find(p => p.a === cityA && p.b === cityB)
  const heading = view?.heading??(local ? '高原和平原的气温怎样随季节变化？' : mode==='drylands' ? '一年有多少雨水，集中在哪几个月？' : '最热的月份也最多雨吗？')
  const measures = ['1 月均温','7 月均温',showSeason?'月均温 ≥10 °C':'气温年较差','年降水量',...(showSeason?[local?'3–5 月降水占比':'最干月降水量']:[])]

  const readingsA = placeA && metrics(placeA,local,mode==='forests')
  const readingsB = placeB && metrics(placeB,local,mode==='forests')

  return <section className="reading-experiment cr-widget cr-comparison" aria-label="两地月气候对比">
    <div className="cr-head">
      <span className="cr-kicker"><Thermometer size={14} aria-hidden="true"/>月气候对比 · 1991–2020</span>
      <h3>{heading}</h3>
    </div>
    <div className="cr-presets" role="group" aria-label="推荐气候对照">
      {pairs.map(p => <button key={p.a+'-'+p.b} type="button" aria-pressed={active===p} onClick={()=>choose({a:p.a,b:p.b,month})}>{p.title}</button>)}
    </div>
    {series.error||series.data&&(!placeA||!placeB) ?
      <div className="cr-status" role="alert">暂时无法读取这两处的月气候资料。<button type="button" onClick={series.retry}>重试</button></div>
      : !placeA||!placeB ? <p className="cr-status" role="status">正在加载月气候资料…</p> : <>
        <div className="cr-pickers">
          <label className="cr-picker"><span><i className="cr-dot cr-dot-a"/>地点 A · {climateLegend.find(c=>c.value===placeA.climateValue)?.code}</span><select aria-label="地点 A" value={cityA} onChange={e=>setCityA(e.target.value)}>{options}</select></label>
          <label className="cr-picker"><span><i className="cr-dot cr-dot-b"/>地点 B · {climateLegend.find(c=>c.value===placeB.climateValue)?.code}</span><select aria-label="地点 B" value={cityB} onChange={e=>setCityB(e.target.value)}>{options}</select></label>
        </div>
        <ClimateSitePicker places={places} name={label} choose={(place,slot)=>(slot==='A'?setCityA:setCityB)(placeId(place))}/>
        {placeA===placeB&&<p className="cr-insight" role="status">两边都选了{label(placeA)}，曲线会重合。换一个地点就能看出差别。</p>}
        <div className="cr-chart-wrap">
          <div className="cr-legend">
            <span><i className="cr-line-key cr-a"/>{label(placeA)}</span>
            <span><i className="cr-line-key cr-b"/>{label(placeB)}</span>
            <span>折线为气温，柱形为降水</span>
          </div>
          <ClimatePlot placeA={placeA} placeB={placeB} month={month} setMonth={setMonth}/>
          <label className="cr-month-control">
            <strong>{month+1} 月</strong>
            <input type="range" min="1" max="12" value={month+1} aria-label="对照月份" aria-valuetext={month+1+' 月'}
              onChange={e=>setMonth(Number(e.target.value)-1)}/>
          </label>
          <div className="cr-month-readout" aria-live="polite">
            {[placeA,placeB].map((p,i)=><span key={i}><i className={'cr-dot cr-dot-'+(i?'b':'a')}/>{label(p)}　{p.temperature[month].toFixed(1)} °C / {p.precipitation[month].toFixed(1)} mm</span>)}
            <span className="cr-delta">温差 {gap(placeA.temperature[month],placeB.temperature[month])} °C · 降水量相差 {gap(placeA.precipitation[month],placeB.precipitation[month])} mm</span>
          </div>
        </div>
        {placeA!==placeB&&<div className="cr-jumps" role="group" aria-label="比较差异最大的月份">
          {(['temperature','precipitation'] as const).map(key=>{
            const best=greatestGap(placeA[key],placeB[key])
            return <button type="button" key={key} aria-pressed={month===best} onClick={()=>setMonth(best)}>
              {key==='temperature'?'温差最大':'降水差最大'} · {best+1} 月
            </button>
          })}
        </div>}
        {active && <p className="cr-insight">{active.explain(placeA,placeB)}</p>}
        <table className="cr-comparison-table" aria-label="两地气温与降水统计">
          <thead><tr><th scope="col">气候指标</th><th scope="col">{label(placeA)}</th><th scope="col">{label(placeB)}</th></tr></thead>
          <tbody>{measures.map((name,i)=><tr key={name}><th scope="row">{name}</th><td>{readingsA?.[i]}</td><td>{readingsB?.[i]}</td></tr>)}</tbody>
        </table>
        <small className="cr-footnote"><a href={import.meta.env.BASE_URL+'data/learning-data-sources.json'} target="_blank" rel="noreferrer">Beck 等（2023）V3</a> · 1991–2020 年 0.5° 格网长期平均。地点按取样格网的气候类型分组。一个山地格网可能同时覆盖山谷和高地。
          {[...new Set([placeA,placeB])].filter(p=>p.sampling!=='containing grid cell').map(p=>
            <span key={p.id}>{label(p)}所在格网缺测，采用附近的陆地格网，格心相距约 {Math.round(p.sampleDistanceKm)} 千米。</span>)}
        </small>
      </>}
  </section>
}

function ClimatePlot({placeA,placeB,month,setMonth}:{
  placeA: ClimatePlace; placeB: ClimatePlace; month: number; setMonth: (month: number) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const [width,setWidth] = useState(620)
  useEffect(()=>{
    const observer = new ResizeObserver(([entry])=>{
      // The map hides the reader. Retain its last width so the SVG keeps
      // the same aspect ratio when the browser restores the scroll anchor.
      if(entry.contentRect.width>0)setWidth(Math.min(740,Math.max(248,Math.round(entry.contentRect.width))))
    })
    observer.observe(svg.current!)
    return ()=>observer.disconnect()
  },[])
  const chart = useMemo(() => {
    const temps = [...placeA.temperature, ...placeB.temperature]
    const rains = [...placeA.precipitation, ...placeB.precipitation]
    const lo = Math.floor((Math.min(...temps, -2) - 2) / 10) * 10
    const hi = Math.ceil((Math.max(...temps, 30) + 2) / 10) * 10
    const steps = Math.max(4, Math.round((hi - lo) / 10))
    const pStep = Math.ceil(Math.max(200, Math.max(...rains)) / (steps * 20)) * 20
    return {lo, hi, steps, maxP: pStep * steps}
  }, [placeA, placeB])

  const height = width<420 ? 210 : 248, left = 32, right = 32, top = 22, bottom = 32
  const plotW = width - left - right, plotH = height - top - bottom
  const x = (i: number) => left + (i + 0.5) * plotW / 12
  const yT = (v: number) => top + plotH - (v - chart.lo) / (chart.hi - chart.lo) * plotH
  const yP = (v: number) => top + plotH - v / chart.maxP * plotH

  function at(clientX:number){
    const box=svg.current!.getBoundingClientRect()
    const fraction=((clientX-box.left)*width/box.width-left)/plotW
    setMonth(Math.min(11,Math.max(0,Math.floor(fraction*12))))
  }
  return <svg ref={svg} className="cr-svg"
    onPointerDown={e=>{if(e.button===0&&e.isPrimary){e.currentTarget.setPointerCapture(e.pointerId);at(e.clientX)}}}
    onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))at(e.clientX)}} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label(placeA)}与${label(placeB)}十二个月气候对比图`}>
    {Array.from({length: chart.steps + 1}, (_, step) => {
      const yy = top + plotH * step / chart.steps
      const tVal = Math.round(chart.hi - (chart.hi - chart.lo) * step / chart.steps)
      const pVal = Math.round(chart.maxP * (1 - step / chart.steps))
      const isZero = tVal === 0
      return <g key={step}>
        <line x1={left} x2={width - right} y1={yy} y2={yy} className={isZero ? 'cr-zero-line' : 'cr-grid'}/>
        <text x={left - 7} y={yy + 4} textAnchor="end" className="cr-axis-text">{tVal}°</text>
        <text x={width - right + 7} y={yy + 4} textAnchor="start" className="cr-axis-text">{pVal}</text>

      </g>
    })}
    <text x={left - 7} y={13} textAnchor="end" className="cr-axis-unit">°C</text>
    <text x={width - right + 7} y={13} textAnchor="start" className="cr-axis-unit">mm</text>
    <rect x={x(month) - plotW / 24} y={top} width={plotW / 12} height={plotH} className="cr-month-focus"/>
    {placeA.precipitation.map((rA, i) => {
      const rB = placeB.precipitation[i], cx = x(i), barW = Math.min(9,plotW/32)
      return <g key={i}>
        <rect x={cx - barW - 1} y={yP(rA)} width={barW} height={Math.max(0, plotH - (yP(rA) - top))} rx={2} className="cr-bar-a"/>
        <rect x={cx + 1} y={yP(rB)} width={barW} height={Math.max(0, plotH - (yP(rB) - top))} rx={2} className="cr-bar-b"/>
      </g>
    })}
    <path d={placeA.temperature.map((t, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${yT(t).toFixed(1)}`).join(' ')} className="cr-curve-a"/>
    <path d={placeB.temperature.map((t, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${yT(t).toFixed(1)}`).join(' ')} className="cr-curve-b"/>
    {placeA.temperature.map((tA, i) => {
      const tB = placeB.temperature[i], active = i === month
      return <g key={i} className="cr-month-hit" onClick={() => setMonth(i)}>
        <rect x={x(i) - plotW / 24} y={top} width={plotW / 12} height={plotH + bottom} fill="transparent"/>
        <circle cx={x(i)} cy={yT(tA)} r={active ? 5 : 3} className="cr-point-a"/>
        <circle cx={x(i)} cy={yT(tB)} r={active ? 5 : 3} className="cr-point-b"/>
        <text x={x(i)} y={height - 10} textAnchor="middle" className={active ? 'cr-month-text is-active' : 'cr-month-text'}>{i + 1}</text>
      </g>
    })}
  </svg>
}
