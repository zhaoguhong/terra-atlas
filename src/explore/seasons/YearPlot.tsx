import {useMemo, type PointerEvent} from 'react'
import {degrees, duration, latitude, monthStarts, solarPosition, sunlight, year, type SolarDate} from './solar'

type Props = {
  lat:number;tilt:number;date:SolarDate;noon:boolean
  selectDate:(d:number)=>void
  metric:(noon:boolean)=>void
}
const x = (index:number) => index/364*100
const scale = (value:number,noon:boolean) => noon ? 50-value/1.8 : 100-value/24*100

function curve(data:(number|null)[],noon:boolean) {
  let path = '', pen = false
  data.forEach((n,i)=>{
    if (n!==null) path += (pen?'L':'M')+x(i).toFixed(3)+' '+scale(n,noon).toFixed(3)
    pen = n!==null
  })
  return path
}

export function YearPlot({lat,tilt,date,noon,selectDate,metric}: Props) {
  const series = useMemo(()=>{
    const values = year.map(d=>{
      const {declination} = solarPosition(d,tilt)
      return [sunlight(lat,declination),sunlight(-lat,declination)]
    })
    return [0,1].map(i=>{
      const data = values.map(day=>noon?day[i].noon:day[i].hours)
      return {data,path:curve(data,noon)}
    })
  },[lat,tilt,noon])
  const match = series[0].path===series[1].path
  const ticks = noon ? [-90,-45,0,45,90] : [0,6,12,18,24]
  const baseline = noon ? 90-Math.abs(lat) : Math.abs(lat)===90 ? null : 12
  const vertical = x(date.day-1)+'%'
  const value = (n:number|null) => noon ? degrees(n!) : duration(n)
  const display = (i:number) => value(series[i].data[date.day-1])
  const data = series[0].data.filter((v):v is number=>v!==null)
  const low = Math.min(...data), high = Math.max(...data)
  const title = noon ? '正午太阳高度' : '白昼长度'
  const polar = series[0].data.filter(v=>v===24).length
  const dark = series[0].data.filter(v=>v===0).length
  const summary = !data.length ? '太阳中心全年贴着地平线。' : low===high ? '全年保持在 '+value(low)+'。' :
    '一年中从 '+value(low)+' 到 '+value(high)+'。'
  function seek(e:PointerEvent<HTMLDivElement>) {
    const bounds = e.currentTarget.getBoundingClientRect()
    const day = Math.min(365,Math.max(1,1+Math.round((e.clientX-bounds.left)/bounds.width*364)))
    selectDate(day)
  }
  return <section className="se-year" aria-label="全年日照对比">
    <div className="se-year-top">
      <div><span className="se-overline">一年里的南北差异</span>
        <h2>{latitude(lat)}的{title}</h2>
      </div>
      <div className="se-tabs" role="group" aria-label="全年对比指标">
        <button aria-pressed={!noon} onClick={()=>metric(false)}>白昼长度</button>
        <button aria-pressed={noon} onClick={()=>metric(true)}>正午太阳高度</button>
      </div>
    </div>
    <p>{summary}{!noon && (polar>0 || dark>0) && '按参照年的太阳位置估算，约有 '+polar+' 天极昼、'+dark+' 天极夜。'}</p>
    <div className="se-chart">
      <div className="se-legend">
        <b>{date.name}</b>
        <span><i/>{latitude(lat)}　<strong>{display(0)}</strong></span>
        {lat!==0 && <span><i className="se-second"/>{latitude(-lat)}　<strong>{display(1)}</strong></span>}
      </div>
      <div className="se-chart-area">
        {ticks.map(t=><div className="se-tick" key={t} style={{top:scale(t,noon)+'%'}}><span>{t+(noon?'°':' h')}</span></div>)}
        {monthStarts.map((d,i)=><span className="se-month-label" key={d.day} style={{left:x(d.day-1)+'%'}}>{i+1}月</span>)}
        {baseline!==null && <div className="se-base" style={{top:scale(baseline,noon)+'%'}}/>}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {!match && <path className="se-secondary" d={series[1].path}/>}
          <path d={series[0].path}/>
        </svg>
        <div className="se-cross" style={{left:vertical}}>
          {series.map(({data},i)=>{
            const n = data[date.day-1]
            return n===null || (i && match) ? null :
              <i key={i} className={i?'se-second':''} style={{top:scale(n,noon)+'%'}}/>
          })}
        </div>
        <div className="se-scrub" role="slider" aria-label="全年图表日期" tabIndex={0} aria-valuenow={date.day}
            aria-valuemin={1} aria-valuemax={365} aria-valuetext={date.name+'，'+latitude(lat)+' '+display(0)+(lat?'，'+latitude(-lat)+' '+display(1):'')}
            onPointerDown={e=>{ if (e.button || !e.isPrimary)return; e.currentTarget.setPointerCapture(e.pointerId); seek(e) }}
            onPointerMove={e=>{ if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e) }}
            onKeyDown={e=>{
              const commands: Record<string,number> = {Home:1,End:365,ArrowLeft:date.day-1,ArrowDown:date.day-1,ArrowUp:date.day+1,ArrowRight:date.day+1,PageUp:date.day+30,PageDown:date.day-30}
              if(!Object.prototype.hasOwnProperty.call(commands,e.key))return
              e.preventDefault()
              selectDate(Math.min(365,Math.max(1,commands[e.key])))
            }}/>
      </div>
      <div className="se-chart-end">
        <span>{baseline!==null && <><i/>地轴直立时为 {value(baseline)}</>}</span>
        <span>{match && lat!==0 && data.length>0 && '两条线重合 · '}横向拖动换日期</span>
      </div>
    </div>
  </section>
}
