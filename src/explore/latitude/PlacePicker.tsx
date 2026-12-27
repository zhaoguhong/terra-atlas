import {useLayoutEffect, useRef, useState} from 'react'
import {Check, Search, X} from 'lucide-react'
import type {ClimatePlace} from '../../types'
import {byLongitude, key, latitude, longitude, monthValue, name, nearby, series, spans, unit, type Metric} from './model'
import {useDialog} from './useDialog'

type Props = {
  places: ClimatePlace[]; anchor: ClimatePlace; other?: ClimatePlace; from: boolean
  span: number; metric: Metric; month: number
  choose: (place: ClimatePlace, span: number) => void
  close: () => void
}
const lines: [number,string][] = [[0,'赤道'],[23.44,'北回归线'],[30,'北纬 30°'],[40,'北纬 40°'],[66.56,'北极圈'],[-23.44,'南回归线']]
const norm = (value: string) => value.toLowerCase().replace(/[\s'’\-·]/g,'')

export function PlacePicker({places,anchor,other,from,span,month,metric,choose,close}: Props) {
  const panel = useDialog()
  const list = useRef<HTMLDivElement>(null)
  const [term,setTerm] = useState('')
  const [radius,setRadius] = useState(span)
  const [line,setLine] = useState<number|null>(null)
  const [sort,setSort] = useState(from?'default':'nearest')
  useLayoutEffect(() => { if(list.current) list.current.scrollTop = 0 },[term,line,radius,sort])
  const reference = line ?? anchor.coordinates[1]
  const options = from ? places : nearby(places,anchor,radius)
  const q = norm(term)
  const choices = options.filter(p => (line===null || Math.abs(p.coordinates[1]-line)<=radius)
    && (!q || norm(p.name).includes(q) || norm(key(p)).includes(q)))
  const gap = (p: ClimatePlace) => Math.abs(p.coordinates[1]-reference)
  const current = from ? anchor : other
  if (sort==='longitude') choices.sort(byLongitude)
  else if (sort==='value') choices.sort((a,b)=>series(b,metric)[month-1]-series(a,metric)[month-1])
  else if (sort==='nearest'||line!==null) choices.sort((a,b)=>gap(a)-gap(b))
  if (q) choices.sort((a,b) => Number(norm(name(b))===q)-Number(norm(name(a))===q) || Number(norm(name(b)).startsWith(q))-Number(norm(name(a)).startsWith(q)))

  return <dialog ref={panel} className="lt-picker" onCancel={e => { e.preventDefault(); close() }}
      onClick={e => { if(e.target===panel.current)close() }} aria-labelledby="lt-choice-title">
    <div className="lt-picker-content">
      <div className="lt-picker-title">
        <h2 id="lt-choice-title">{from ? '从哪里出发？' : '和'+name(anchor)+'比一比'}</h2>
        <button aria-label="关闭选站" onClick={close}><X size={20}/></button>
      </div>
      <label className="lt-search"><Search size={17}/>
        <input type="search" placeholder={from ? '输入家乡或其他地名' : '搜索这条纬度带上的地点'} aria-label="搜索气候参考点"
          value={term} onChange={e => setTerm(e.target.value)}/>
      </label>
      {from && <details className="lt-locations" open={line!==null||undefined}>
        <summary>按纬度找地点{line!==null && ' · '+latitude(line)}</summary>
        <div className="lt-band">
          <button aria-pressed={line===null} onClick={() => setLine(null)}>全部</button>
          {lines.map(([lat,label]) => <button key={label} aria-pressed={line===lat} onClick={() => setLine(lat)}>{label}</button>)}
        </div>
        <input aria-label="自定义纬度" type="range" min={-80} max={70} step={.5} value={Math.round(reference*2)/2}
          aria-valuetext={latitude(reference)} onChange={e => setLine(Number(e.target.value))}/>
      </details>}
      <div className="lt-options">
        {(!from||line!==null) && <label>纬度差
          <select value={radius} onChange={e => setRadius(Number(e.target.value))}>
            {spans.map(v => <option key={v} value={v}>≤ {v}°</option>)}
          </select>
        </label>}
        <select aria-label="排列地点" value={sort} onChange={e => setSort(e.target.value)}>
          {from ? <option value="default">{line===null ? '推荐顺序' : '纬度最接近'}</option> : <option value="nearest">纬度最接近</option>}
          <option value="longitude">自西向东</option>
          <option value="value">{month} 月{metric==='temp'?'气温':'降水'}从高到低</option>
        </select>
        <span role="status">{choices.length} 处</span>
      </div>
      <div className="lt-results" ref={list}>
        {choices.map(place => <button key={place.id} aria-pressed={place===current}
          onClick={() => choose(place,radius)}>
          <span>{name(place)}{place.referenceCardId && <small> 参考点</small>}
            <small>{latitude(place.coordinates[1])} · {longitude(place.coordinates[0])}</small>
          </span>
          <span>{month} 月 {monthValue(series(place,metric)[month-1])} {unit(metric)}{place===current && <Check size={16}/>}</span>
        </button>)}
        {!choices.length && <p>没有符合条件的参考点。{term ? '试试更短的地名，或清除搜索。' : '请更换纬度或放宽纬度差。'}</p>}
      </div>
    </div>
  </dialog>
}
