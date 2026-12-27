import {useLayoutEffect, useRef, useState, type PointerEvent} from 'react'
import {ChevronLeft, ChevronRight, CloudRain, ChevronDown, Thermometer} from 'lucide-react'
import type {ClimatePlace} from '../../types'
import {latitude, monthValue, name, plotScale, series, unit, type Metric} from './model'

type Props = {
  sites: ClimatePlace[]
  month: number; metric: Metric
  changeMonth: (month: number) => void
  changeMetric: (metric: Metric) => void
  selectSite: (index: number) => void
}
const months = Array.from({length:12},(_,i) => i+1)

export function MonthPlot({sites,month,metric,changeMonth,changeMetric,selectSite}: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [width,setWidth] = useState(418)
  useLayoutEffect(() => {
    const resize = () => setWidth(Math.max(240,box.current?.clientWidth || 0))
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(box.current!)
    return () => observer.disconnect()
  },[])
  const raining = metric === 'rain'
  const values = sites.map(site => series(site,metric))
  const {bottom,top,ticks} = plotScale(values,metric)
  const height = width < 380 ? 155 : 174
  const left = 35, margin = 14, plotH = height - margin - 30
  const stride = (width-left)/12
  const bar = Math.min(12,stride*.31)
  const x = (i:number) => left + stride*(i+.5)
  const y = (v:number) => margin + (top-v)/(top-bottom)*plotH
  const last = y(bottom)
  const status = month+' 月，'+sites.map((s,i) => name(s)+' '+monthValue(values[i][month-1])+' '+unit(metric)).join('，')
  function point(e: PointerEvent<HTMLDivElement>) {
    const bounds = e.currentTarget.getBoundingClientRect()
    const selected = Math.min(12,Math.max(1,Math.floor((e.clientX-bounds.left)/bounds.width*12)+1))
    if (month !== selected) changeMonth(selected)
  }
  return <section className="lt-plot" aria-label="逐月气候对比">
    <div className="lt-plot-top">
      <div role="group" aria-label="气候指标" className="lt-metrics">
        <button aria-pressed={raining} onClick={() => changeMetric('rain')}><CloudRain size={16}/>降水量</button>
        <button aria-pressed={!raining} onClick={() => changeMetric('temp')}><Thermometer size={16}/>月均温</button>
      </div>
      <div className="lt-month">
        <button aria-label="上个月" onClick={() => changeMonth(month===1 ? 12 : month-1)}><ChevronLeft size={17}/></button>
        <strong>{month} 月</strong>
        <button aria-label="下个月" onClick={() => changeMonth(month===12 ? 1 : month+1)}><ChevronRight size={17}/></button>
      </div>
    </div>
    <div className="lt-values">
      {sites.map((place,i) => <button className={'lt-site lt-site-'+i} key={place.id}
        aria-label={i ? '换一站，目前是'+name(place) : '更换出发点，目前是'+name(place)}
        onClick={() => selectSite(i)}>
        <span><i/>{name(place)}<ChevronDown size={13}/></span>
        <strong>{monthValue(values[i][month-1])}<small>{unit(metric)}</small></strong>
        <small>{latitude(place.coordinates[1])}{place.referenceCardId && ' · 参考点'}</small>
      </button>)}
    </div>
    <div className="lt-chart" ref={box}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <rect x={x(month-1)-stride/2} width={stride} y="2" height={height-2} rx={6} fill="var(--surface-raised)"/>
        {ticks.map(n => {
          return <g key={n}>
            <path d={'M'+left+' '+y(n)+'H'+width} className={n===0?'lt-zero':'lt-grid'}/>
            <text x={left-7} y={y(n)+4} textAnchor="end">{n}</text>
          </g>
        })}
        {values.map((data,index) => <g key={index} className={'lt-series lt-series-'+index}>
          {!raining && <polyline points={data.map((v,i)=>x(i)+','+y(v)).join(' ')} fill="none" stroke="currentColor" strokeWidth={2.3}
            strokeLinecap="round" strokeLinejoin="round" strokeDasharray={index ? '6 4' : undefined}/>}
          {data.map((v,i) => {
            const active = i+1===month, r = active ? 4.3 : 2.6
            if (raining) return <rect key={i} x={x(i)+(sites.length===1 ? -bar/2 : index ? 1 : -1-bar)} y={y(v)} width={bar}
              height={last-y(v)} rx={Math.min(2,(last-y(v))/2)} fill="currentColor" opacity={active ? 1 : .78}/>
            return index
              ? <rect key={i} x={x(i)-r} y={y(v)-r} width={2*r} height={2*r} fill="currentColor" transform={`rotate(45 ${x(i)} ${y(v)})`}/>
              : <circle key={i} cx={x(i)} cy={y(v)} r={r} fill="currentColor"/>
          })}
        </g>)}
        {months.map(n => <text key={n} x={x(n-1)} y={height-9} textAnchor="middle" className={n===month?'lt-current':''}>{n}</text>)}
      </svg>
      <div className="lt-seek" role="slider" aria-label="对照月份" tabIndex={0}
        aria-valuemin={1} aria-valuemax={12} aria-valuenow={month} aria-valuetext={status}
        onPointerDown={event => {
          if (event.button || !event.isPrimary) return
          event.currentTarget.setPointerCapture(event.pointerId)
          point(event)
        }}
        onPointerMove={event => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event)
        }}
        onKeyDown={event => {
          const actions:Record<string,number> = {ArrowRight:month+1,ArrowUp:month+1,ArrowLeft:month-1,ArrowDown:month-1,Home:1,End:12,PageUp:month+3,PageDown:month-3}
          if (!Object.prototype.hasOwnProperty.call(actions,event.key)) return
          event.preventDefault()
          changeMonth(Math.max(1,Math.min(12,actions[event.key])))
        }}/>
    </div>
    <div className="lt-gap">
      <span>横向拖动看月份</span>
      <strong aria-live="polite" aria-atomic="true">{sites.length>1 && month+' 月相差 '+monthValue(Math.abs(values[0][month-1]-values[1][month-1]))+' '+unit(metric)}</strong>
    </div>
  </section>
}
