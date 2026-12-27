import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {ArrowLeft, ArrowRight, ArrowLeftRight, ArrowUpRight, ChevronDown, Download, List, MapPin, Pause, Play, Search} from 'lucide-react'
import type {StoryProps} from './types'
import {watchPlayback} from './playback'
import type {ClimatePlace, ClimateSeries} from '../types'
import {useLocalJson} from '../lib/local-json'
import story from '../../data/reading/explore/latitude.json'
import Globe from './latitude/Globe'
import {MonthPlot} from './latitude/MonthPlot'
import {PlacePicker} from './latitude/PlacePicker'
import {PostcardDialog} from './latitude/PostcardDialog'
import {amplitude, classify, key, latitude, longitude, mapUrl, monthValue, name, nearby, presets, readTrip, series, suggested, unit, yearRain, type Metric, type Trip} from './latitude/model'
import './latitude/latitude.css'

type Picker = 'origin' | 'destination' | 'postcard'
const destination = (place?: ClimatePlace) => place ? key(place) : null

function Chapters({active,visit}:{active?:Trip; visit:(trip: Trip)=>void}) {
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = bar.current, button = row?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (!row || !button) return
    const center = () => { row.scrollLeft = button.offsetLeft + (button.offsetWidth - row.clientWidth)/2 }
    center()
    const observer = new ResizeObserver(center)
    observer.observe(row)
    return () => observer.disconnect()
  },[active])
  return <nav aria-label="推荐的纬度旅行" className="lt-chapters">
    <div ref={bar}>
      {presets.map((trip,i) => <button key={trip.a} aria-pressed={active===trip} onClick={() => visit(trip)}>
        <small>0{i+1}</small><span>{trip.label}<b>{trip.subject}</b></span>
      </button>)}
    </div>
  </nav>
}

function characteristic(a: ClimatePlace,b: ClimatePlace,metric: Metric) {
  const first = series(a,metric), other = series(b,metric)
  const differences = first.map((v,i) => Math.abs(v-other[i]))
  const maximum = Math.max(...differences)
  const maxima = differences.map((v,i) => Math.abs(maximum-v)<1e-8 ? i+1 : 0).filter(Boolean)
  const month = maxima[0]
  const property = metric==='rain' ? '月降水量' : '月均温'
  const caption = name(a)+'与'+name(b)
  const latitudeDiff = Math.abs(a.coordinates[1]-b.coordinates[1]).toFixed(2)
  if (a.sampleCoordinates.join(',') === b.sampleCoordinates.join(',')) return {
    title:'两处地点，落在同一个格网',
    text:caption+'的参考位置不同，但取样用了同一个 0.5° 格网。两条曲线完全重合，这个尺度看不出两地之间更细微的差异。',
    month:null,
  }
  return {
    title: name(a)+'和'+name(b)+'，哪几个月最不一样？',
    text:caption+'的纬度相差 '+latitudeDiff+'°。十二个月中，两地'+property+'差距最大的是 '+maxima.join('、')+' 月，相差 '+monthValue(maximum)+' '+unit(metric)+'。',
    month,
  }
}

function DataNotes({sites,month,active,save}:{sites:ClimatePlace[];month:number;active?:Trip;save:()=>void}) {
  const sources: Record<string,{title:string; url:string}> = story.sources
  const details = [
    ['参考位置', (p: ClimatePlace) => latitude(p.coordinates[1])+'　'+longitude(p.coordinates[0])],
    [month+' 月均温', (p: ClimatePlace) => monthValue(p.temperature[month-1])+' °C'],
    [month+' 月降水量', (p: ClimatePlace) => monthValue(p.precipitation[month-1])+' 毫米'],
    ['气温年较差', (p: ClimatePlace) => monthValue(amplitude(p))+' °C'],
    ['年降水量', (p: ClimatePlace) => Math.round(yearRain(p))+' 毫米'],
    ['气候类型', classify],
  ] as const
  return <div className="lt-notes">
    <div className="lt-notes-grid">
      <div className="lt-note-text">
        <span className="lt-kicker">沿线观察</span>
        <h3>{active ? active.subject : '金线穿过哪里？'}</h3>
        <p>{active?.more || story.method}</p>
        <div className="lt-links">
          <button onClick={save}><Download size={15}/>保存气候图</button>
          {sites.map(p => <a key={p.id} href={mapUrl(p)}>
          <MapPin size={14}/>在地图上看{name(p)}<ArrowUpRight size={14}/></a>)}</div>
      </div>
      <div>
        <table aria-label="沿线气候数据">
          <thead><tr><th scope="col">观察点</th>{sites.map(p => <th key={p.id} scope="col">{name(p)}</th>)}</tr></thead>
          <tbody>{details.map(([label,format]) => <tr key={label}>
            <th scope="row">{label}</th>{sites.map(p => <td key={p.id}>{format(p)}</td>)}
          </tr>)}</tbody>
        </table>
        {sites.filter(p=>p.sampling !== 'containing grid cell').map(site =>
          <p key={site.id} className="lt-sample">{name(site)}所在格网缺测，改用附近陆地格网，格心距离约 {Math.round(site.sampleDistanceKm)} 千米。</p>)}
        {sites.some(p=>p.referenceCardId) && <p className="lt-sample">{story.sampling}</p>}
      </div>
    </div>
    <details className="lt-method">
      <summary>资料与方法 · Beck V3　1991–2020 年　0.5° 格网</summary>
      {active && <p>{story.method}</p>}<p>{story.climate}</p>
      {!sites.some(p=>p.referenceCardId) && <p>{story.sampling}</p>}
      <div>{['monthly','land','terrain',...(active?.references||[])].map(id =>
        <a key={id} href={sources[id].url} target="_blank" rel="noreferrer">{sources[id].title} ↗</a>)}</div>
    </details>
  </div>
}

function Journey({params,update,places}:StoryProps & {places:ClimatePlace[]}) {
  const {a,b,active,neighbors,month,metric,span,lon,climate} = useMemo(() => readTrip(places,params),[places,params])
  const [picker,setPicker] = useState<Picker>()
  const [playing,setPlaying] = useState(false)
  const stage = useRef<HTMLElement>(null)
  const pauseTravel = useCallback(()=>setPlaying(false),[])
  const index = b ? neighbors.indexOf(b) : -1
  const profile = b && !active ? characteristic(a,b,metric) : null
  const sites = useMemo(() => b ? [a,b] : [a],[a,b])
  const pin = useCallback((patch: Parameters<StoryProps['update']>[0]) => {
    setPlaying(false)
    update({a:key(a),b:destination(b),month,metric,...patch})
  },[a,b,month,metric,update])
  const visit = (trip:Trip) => pin({a:trip.a,b:trip.b,month:trip.month,metric:trip.metric,span:null,lon:null})
  const turn = useCallback((lon:number|null) => pin({lon}),[pin])
  const switchLayer = useCallback((v:boolean) => pin({layer:v?'climate':null}),[pin])
  const pick = useCallback((point:ClimatePlace) => pin({b:key(point),lon:null}),[pin])
  const select = (from:Picker) => { setPlaying(false); setPicker(from) }
  const choose = (place:ClimatePlace,radius:number) => {
    const start = picker==='origin'
    const end = start ? suggested(nearby(places,place,radius),place,metric,month) : place
    pin({a:key(start ? place : a),b:destination(end),span:radius,lon:null})
    setPicker(undefined)
  }
  const next = useCallback((delta:number) => {
    if(neighbors.length) update({a:key(a),b:key(neighbors[(index+delta+neighbors.length)%neighbors.length]),month,metric,lon:null})
  },[a,index,neighbors,month,metric,update])

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => next(1),4800)
    const unwatch = watchPlayback(stage.current,()=>{clearTimeout(timer);setPlaying(false)})
    return () => { clearTimeout(timer); unwatch() }
  },[playing,next])

  const pointerMonth = active ? (month===active.month ? active.otherMonth : active.month) :
    profile && profile.month!==month ? profile.month : null
  return <>
    <Chapters active={active} visit={visit}/>
    <div className="lt-main">
      <section className="lt-stage" aria-label="沿纬线探索" ref={stage}>
        <div className="lt-home">
          <button onClick={() => select('origin')} aria-label="搜索家乡或选择出发点">
            <Search size={16}/><span>{name(a)}出发</span><ChevronDown size={15}/>
          </button>
        </div>
        <Globe a={a} b={b} neighbors={neighbors} lon={lon} climate={climate} turn={turn} switchLayer={switchLayer} pick={pick}
          pauseTravel={pauseTravel} metric={metric} month={month}/>
        <div className="lt-travel">
          <div>
            <button disabled={neighbors.length<2} aria-label="向西一站" onClick={() => { setPlaying(false); next(-1) }}><ArrowLeft size={17}/><span>向西</span></button>
            <button className="lt-stop" onClick={() => select('destination')} aria-label="选择沿线地点">
              <List size={16}/><span>{b ? name(b) : '选站'}</span><ChevronDown size={15}/>
            </button>
            <button disabled={neighbors.length<2} aria-label="向东一站" onClick={() => { setPlaying(false); next(1) }}><span>向东</span><ArrowRight size={17}/></button>
          </div>
          <div>
            <span>纬度差 ≤ {span}° · {neighbors.length} 站</span>
            <button disabled={neighbors.length<2} onClick={() => setPlaying(!playing)} aria-pressed={playing}>
              {playing ? <Pause size={14}/> : <Play size={14}/>} {playing?'暂停旅行':'逐站东行'}
            </button>
            <button disabled={!b} onClick={() => b && pin({a:key(b),b:key(a),lon:null})}><ArrowLeftRight size={14}/>互换</button>
          </div>
        </div>
      </section>
      <div className="lt-panel">
        <span className="lt-kicker">{active ? active.subject+'　／　纬度相差 '+ Math.abs(a.coordinates[1]-b!.coordinates[1]).toFixed(2)+'°' : '自选纬度带　／　'+latitude(a.coordinates[1])}</span>
        <h2>{active?.title || profile?.title || name(a)+'附近，暂时只有这一站'}</h2>
        <p className="lt-lead">{active?.lead || profile?.text || '沿着这条纬线，本站还没有收录其他相近的气候参考点。可以放宽纬度差，或换个地方出发。'}</p>
        <MonthPlot sites={sites} month={month} metric={metric} changeMonth={n => pin({month:n})}
          changeMetric={m=>pin({metric:m})} selectSite={i=>select(i?'destination':'origin')}/>
        <div className="lt-prompt">
          <button className="lt-find" onClick={() => select('origin')}><Search size={16}/>找我的家乡</button>
          {pointerMonth && <button className="lt-other" onClick={() => pin({month:pointerMonth})}>
            {pointerMonth} 月{active && month===active.month ? ' · '+active.otherLabel : '对照'}<ArrowRight size={15}/>
          </button>}
        </div>
        <small className="lt-source">Beck V3 · 1991–2020 年 0.5° 格网平均　地形 Natural Earth</small>
      </div>
    </div>
    <DataNotes sites={sites} month={month} active={active} save={()=>select('postcard')}/>
    {picker==='postcard' ? <PostcardDialog sites={sites} month={month} metric={metric} close={()=>setPicker(undefined)}/> :
      picker && <PlacePicker places={places} anchor={a} other={b} from={picker==='origin'} span={span} month={month} metric={metric}
      choose={choose} close={() => setPicker(undefined)}/>}
  </>
}

export default function Latitude({params,update}: StoryProps) {
  const {data,error,retry} = useLocalJson<ClimateSeries>('data/learning-climate.json')
  return <div className="lt-explorer">
    {data?.places.length ? <Journey places={data.places} params={params} update={update}/> :
      <div className="lt-loading">
        <span className="lt-kicker">沿纬线旅行</span>
        <h2>{story.title}</h2>
        <p>{story.introduction}</p>
        {error || data ? <p role="alert">月气候资料未能加载。<button onClick={retry}>重新读取</button></p> :
          <p role="status">正在读取各地的月均温和降水量…</p>}
      </div>}
  </div>
}
