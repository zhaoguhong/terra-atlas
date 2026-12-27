import {useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react'
import {ArrowUpRight, ChevronLeft, ChevronRight, Download, Maximize2, Minimize2} from 'lucide-react'
import content from '../../../data/reading/explore/city-shape.json'
import {useLabState} from '../../lib/lab-state'
import {
  band, coverage, decodePair, densest, end, interval, intervals, middle, offsetText, renderMap, side, thickness,
  type Direction, type Layer, type Rivers, type Slice, type Surface
} from './cityShapeModel'
import './CityShape.css'

const base = import.meta.env.BASE_URL
const root = base+'explore-data/city-shape/'
const layers = {both:'叠加看', terrain:'只看地形', built:'只看建筑'}
const directions = {north:'南北向', east:'东西向'}
const clamp = (n:number) => Math.max(0, Math.min(end, n))

type PickPoint<E> = {currentTarget:E; clientX:number; clientY:number}
// Permit the ordinary vertical scroll gesture through the plots. A tap
// commits on click, while an intentional sideways drag previews immediately.
function useDrag<E extends HTMLElement>(locate:(e:PickPoint<E>) => void, vertical = false) {
  const drag = useRef<{id:number; x:number; y:number; active:boolean}|null>(null)
  return {
    onPointerDown(e:PointerEvent<E>) {
      if (e.button !== 0 || !e.isPrimary) return
      const touch = e.pointerType === 'touch'
      if (touch && vertical && !(e.target as HTMLElement).closest('.city-strip')) return
      drag.current = {id:e.pointerId, x:e.clientX, y:e.clientY, active:!touch}
      e.currentTarget.setPointerCapture(e.pointerId)
      if (!touch) locate(e)
    },
    onPointerMove(e:PointerEvent<E>) {
      const start = drag.current
      if (!start || start.id !== e.pointerId) return
      if (!start.active) {
        const dx = Math.abs(e.clientX-start.x), dy = Math.abs(e.clientY-start.y)
        if ((vertical ? dy : dx) < 4 || (!vertical && dy > dx)) return
        start.active = true
      }
      locate(e)
    },
    onLostPointerCapture() {drag.current = null}
  }
}

async function readCities(pair:number, signal:AbortSignal) {
  const res = await fetch(root+content.pairs[pair].id+'.bin', {signal})
  if (!res.ok) throw new Error('城市数据未载入')
  return decodePair(await res.arrayBuffer(), pair)
}
async function readWater(_:number, signal:AbortSignal):Promise<Rivers> {
  const res = await fetch(root+'rivers.json', {signal})
  if (!res.ok) throw new Error('河道未载入')
  const {rivers} = await res.json()
  for (const name of Object.keys(content.centres)) {
    const selected = rivers[name]
    if (!Array.isArray(selected) || !selected.length) throw new Error('河道缺失')
    for (const river of selected) {
      for (const path of river.paths) {
        if (!Array.isArray(path) || path.length%2 || path.some(n => !Number.isInteger(n) || n < 0 || n > 4000))
          throw new Error('河道坐标错误')
      }
    }
  }
  return rivers
}

// Keep the two independent data requests local to this chapter. Abort obsolete
// work when changing pairs and reuse a finished pair on the return trip.
function useData<T>(id:number, load:(id:number, signal:AbortSignal) => Promise<T>) {
  const [cache, setCache] = useState<Partial<Record<number,T>>>({})
  const [failed, setFailed] = useState<number|null>(null)
  const [attempt, setAttempt] = useState(0)
  const data = cache[id]
  useEffect(() => {
    if (data) return
    const request = new AbortController()
    setFailed(null)
    load(id, request.signal).then(result => {
      if (!request.signal.aborted) setCache(prev => ({...prev, [id]:result}))
    }).catch(() => {if (!request.signal.aborted) setFailed(id)})
    return () => request.abort()
  }, [data, id, attempt, load])
  return {data, error:failed === id, retry:() => setAttempt(n => n+1)}
}

type Probe = {segment:number|null; inspect:(k:number|null) => void}
type PlotProps = Probe & {slice:Slice; floor:number; ceiling:number; direction:Direction; name:string}
const marker = (at:number, vertical:boolean) => {
  const point = at*100/intervals+'%', size = 100/intervals+'%'
  return vertical ? {top:point, height:size} : {left:point, width:size}
}

function StripPlot({slice, floor, ceiling, direction, name, segment, inspect}:PlotProps) {
  // Each step has exactly one 250 m bin. No smoothing between the samples.
  function path(values:number[], at:(value:number) => number) {
    return 'M0 0'+values.map(n => 'V'+at(n).toFixed(2)+'h1').join('')+'V0Z'
  }
  const vertical = direction === 'north'
  const within = (n:number) => inspect(Math.max(0, Math.min(n,intervals-1)))
  function locate(event:PickPoint<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    within(Math.floor((event.clientX-box.left)*intervals/box.width))
  }
  const touch = useDrag(locate)
  return <div className="city-profile">
    <div aria-hidden="true"><span>{vertical?'北':'西'}</span>
      <span>{segment === null ? '点剖面看一段' : segment+'–'+(segment+1)+' 千米'}</span><span>{vertical?'南':'东'}</span></div>
    <button className="city-profile-pick" aria-label={'沿'+name+'剖面选取一千米，左右键移动，按退出键取消'}
      onKeyDown={e => {
        if (e.key === 'Escape' && segment !== null) {e.stopPropagation(); inspect(null)}
        else if (e.key === 'ArrowRight') within((segment ?? -1)+1)
        else if (e.key === 'ArrowLeft') within((segment ?? intervals)-1)
        else if (e.key === 'Home') within(0)
        else if (e.key === 'End') within(intervals-1)
        else return
        e.preventDefault()
      }}
      {...touch} onClick={e => e.detail ? locate(e) : inspect(segment === null ? 20 : null)}>
      <svg aria-hidden="true" viewBox="0 -51 160 91" preserveAspectRatio="none">
        <path d={path(slice.elevation, m => -49*(m-floor)/ceiling)} fill="var(--city-land)"/>
        <path d={path(slice.fraction, f => 40*f)} fill="var(--city-built)"/>
        <path d="M0 0H160" stroke="var(--ink-muted)" strokeWidth=".9" vectorEffect="non-scaling-stroke"/>
      </svg>
      {segment !== null && <i style={marker(segment,false)}/>}
    </button>
  </div>
}

type Controls = {direction:Direction; start:number; select:(n:number) => void}
type MapProps = Controls & Probe & {surface:Surface; slice:Slice; name:string; layer:Layer; rivers?:Rivers; ceiling:number}

function CityWindow({direction, start, select, surface, slice, name, layer, rivers, ceiling, segment, inspect}:MapProps) {
  const vertical = direction === 'north'
  const canvas = useRef<HTMLCanvasElement>(null)
  const best = useMemo(() => densest(surface, direction), [surface, direction])
  const delta = Math.round(Math.max(...slice.elevation)-Math.min(...slice.elevation))
  const paths = useMemo(() => rivers?.[name].flatMap(way => way.paths)
    .map(line => 'M'+line.join(' ')).join(''), [name, rivers])
  const [lon,lat] = content.centres[name as keyof typeof content.centres]
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (ctx) renderMap(ctx, surface, layer)
  }, [surface, layer])
  function locate(event:PickPoint<HTMLDivElement>) {
    const b = event.currentTarget.getBoundingClientRect()
    const position = vertical ? (event.clientX-b.left)/b.width : (event.clientY-b.top)/b.height
    select(clamp(Math.round(position*side-thickness/2)))
  }
  const touch = useDrag(locate,!vertical)
  function key(event:KeyboardEvent) {
    const step = event.shiftKey ? 4 : 1
    const keys:Record<string,number> = {ArrowLeft:start-step,ArrowRight:start+step,ArrowUp:start-step,
      ArrowDown:start+step,Home:0,End:end,PageUp:start-8,PageDown:start+8}
    if (Object.prototype.hasOwnProperty.call(keys,event.key)) {
      event.preventDefault()
      select(clamp(keys[event.key]))
    }
  }
  const axis = {left:start/side*100+'%',width:thickness/side*100+'%'}
  const pos = offsetText(start, direction)
  return <div className="city-window">
    <a className="city-pin" aria-label={'在地图上看'+name+'附近'} href={base+'#layers=terrain,rivers,cities&lng='+lon+'&lat='+lat+'&z=11'}>
      {name}<ArrowUpRight size={15}/>
    </a>
    <div className="city-field" role="slider" tabIndex={0} data-north={vertical}
      aria-label={name+'图上的观察带'} aria-valuemin={0} aria-valuemax={end} aria-valuenow={start}
      aria-valuetext={pos+'，建筑覆盖率 '+coverage(slice.cover)+'，剖面高差约 '+delta+' 米'}
      aria-orientation={vertical?'horizontal':'vertical'} onKeyDown={key}
      {...touch} onClick={e => {if (e.detail) locate(e)}}>
      <canvas ref={canvas} width={side} height={side} aria-hidden="true"/>
      {paths && <svg viewBox="0 0 4000 4000" className="city-water" aria-hidden="true">
        <path d={paths} vectorEffect="non-scaling-stroke"/>
        <path d={paths} vectorEffect="non-scaling-stroke"/>
      </svg>}
      <span className="city-strip" style={vertical?axis:{top:axis.left, height:axis.width}}>
        {segment !== null && <i style={marker(segment,vertical)}/>}
      </span>
    </div>
    <StripPlot slice={slice} direction={direction} floor={surface.min} ceiling={ceiling}
      name={name} segment={segment} inspect={inspect}/>
    <div className="city-metric">
      <span>整带覆盖率</span><strong>{coverage(slice.cover)}</strong>
      <span>剖面高差约 {delta} 米</span>
    </div>
    <button aria-label={'找'+name+directions[direction]+'建筑覆盖率最高的一带'} onClick={() => select(best)}>
      {start === best ? '已是该方向最高' : '找覆盖率最高处'}
    </button>
  </div>
}

function Reference() {
  return <details className="city-method">
    <summary>地图怎样绘制，覆盖率怎样算？</summary>
    {content.method.map(line => <p key={line}>{line}</p>)}
    <ul>{content.sources.map(ref => <li key={ref.url}>
      <a target="_blank" rel="noreferrer" href={ref.url}>{ref.title}</a>
      {ref.license && <> · {ref.licenseUrl ? <a href={ref.licenseUrl} target="_blank" rel="noreferrer">{ref.license}</a> : ref.license}</>}
      {ref.attribution && <div lang="en">{ref.attribution}</div>}
    </li>)}</ul>
    <a download href={root+'rivers.json'}><Download size={15}/> 下载河道数据 · ODbL 1.0</a>
  </details>
}

type Settings = {
  which:number; layer:Layer; direction:Direction; start:number; segment:number|null; enlarged:boolean
}
const initial:Settings = {which:0, layer:'both', direction:'north', start:middle, segment:null, enlarged:false}
const valid = (v:Settings) => !!v && (v.which === 0 || v.which === 1) &&
  (v.layer === 'terrain' || v.layer === 'built' || v.layer === 'both') &&
  (v.direction === 'north' || v.direction === 'east') &&
  Number.isInteger(v.start) && v.start >= 0 && v.start <= end &&
  (v.segment === null || Number.isInteger(v.segment) && v.segment >= 0 && v.segment < intervals) &&
  typeof v.enlarged === 'boolean'

export default function CityShape() {
  const [values,setValues] = useLabState<Settings>('city-shape',initial,valid)
  const {which,layer,direction,start,segment,enlarged} = values
  const apply = (patch:Partial<Settings>) => setValues(previous =>
    (Object.keys(patch) as (keyof Settings)[]).some(k => patch[k] !== previous[k])
      ? {...previous, ...patch} : previous)
  const select = (start:number) => apply({start})
  const inspect = (segment:number|null) => apply({segment})
  const windows = useRef<HTMLDivElement>(null)
  const bringBack = useRef(false)
  const {data, error, retry} = useData(which, readCities)
  const water = useData(0, readWater)
  const pair = content.pairs[which]
  const slices = useMemo(() => data?.map(city => band(city,direction,start)), [data,direction,start])
  const ceiling = data ? Math.ceil(Math.max(...data.map(s => s.max-s.min))/100)*100 : 0
  const vertical = direction === 'north'
  useLayoutEffect(() => {
    if (bringBack.current) {
      windows.current?.scrollIntoView({block:'start'})
      bringBack.current = false
    }
  }, [enlarged])
  function switchPair(index:number) {
    if (index !== which) apply({...initial, which:index, enlarged})
  }
  function visit(alternate:boolean) {
    apply({layer:'both', segment:which === 0 && !alternate ? 13 : 19, enlarged:false,
      direction:which === 1 && alternate ? 'east' : 'north', start:which === 0 ? middle+12 : middle})
    windows.current?.scrollIntoView({block:'start'})
  }
  return <section className="reading-experiment city-shape" aria-label={content.title}>
    <h3>{content.title}</h3>
    <p>{content.intro}</p>
    <div className="city-controls">
      <div role="group" aria-label="选择两座城市">
        {content.pairs.map((p,i) => <button key={p.id} aria-pressed={i === which}
          onClick={() => switchPair(i)}>{p.names.join('与')}</button>)}
      </div>
      <div role="group" aria-label="地图底色">
        {(Object.keys(layers) as Layer[]).map(id => <button key={id} aria-pressed={layer === id}
          onClick={() => apply({layer:id})}>{layers[id]}</button>)}
      </div>
    </div>
    {data && slices ? <>
      <div className="city-key">
        {layer !== 'built' && <span><i className="city-land-key"/>地势低到高</span>}
        {layer !== 'terrain' && <span><i className="city-built-key"/>建筑疏到密</span>}
        {water.data && <span><i className="city-river-key"/>主要河道</span>}
      </div>
      {water.error && <div className="city-error" role="alert">河道暂未显示 <button onClick={water.retry}>重试河道</button></div>}
      <div className="city-pair" data-large={enlarged} ref={windows}>
        {pair.names.map((name,i) => <CityWindow key={name} name={name} surface={data[i]} slice={slices[i]} rivers={water.data}
          start={start} direction={direction} select={select} layer={layer} ceiling={ceiling}
          segment={segment} inspect={inspect}/>)}
      </div>
      {segment !== null && <div className="city-probe">
        <div>
          <button disabled={!segment} aria-label="上一千米" onClick={() => inspect(segment-1)}><ChevronLeft size={16}/></button>
          <b>距{vertical?'北':'西'}端 {segment}–{segment+1} 千米</b>
          <button disabled={segment === intervals-1} aria-label="下一千米" onClick={() => inspect(segment+1)}><ChevronRight size={16}/></button>
          <button onClick={() => inspect(null)}>收起</button>
        </div>
        <div role="status">
          {slices.map((slice,i) => {
            const part = interval(slice,segment)
            return <span key={pair.names[i]}><b>{pair.names[i]}</b> {part.altitude} 米 · {coverage(part.cover)}</span>
          })}
        </div>
        <small>只看标出的 2 平方千米。依次为平均地表高程和建筑覆盖率。</small>
      </div>}
      <div className="city-controls city-position">
        <div role="group" aria-label="观察带方向">
          {(Object.keys(directions) as Direction[]).map(id => <button key={id} aria-pressed={direction === id}
            onClick={() => apply({direction:id,segment:null})}>{directions[id]}</button>)}
        </div>
        <button onClick={() => {bringBack.current = true; apply({enlarged:!enlarged})}} aria-pressed={enlarged}>{enlarged
          ? <><Minimize2 size={14}/>并排看</> : <><Maximize2 size={14}/>放大看</>}</button>
        <b role="status">{offsetText(start,direction)}
          <span className="city-announcement">{slices.map((s,i) => pair.names[i]+'建筑覆盖率 '+coverage(s.cover)).join('，')}</span>
        </b>
      </div>
      <label className="city-track">
        {vertical?'西':'北'}
        <input aria-label="同步移动两图观察带" type="range" min={0} max={end} step={1}
          value={start} aria-valuetext={offsetText(start,direction)} onChange={e => select(e.currentTarget.valueAsNumber)}/>
        {vertical?'东':'南'}
      </label>
      <div className="city-caption">
        <button onClick={() => select(middle)}>回到图心</button>
        <span>沿带从{vertical?'北向南':'西向东'}看。<b>上排</b>显示地表比各图最低格高多少，满高 {ceiling} 米。
        <b>下排</b>是建筑覆盖率，满高 100%。</span>
      </div>
      <div className="city-note">
        <strong>{pair.heading}</strong>
        <p>{pair.summary}</p>
        <p>{pair.tip}</p>
        <div>
          <button onClick={() => visit(false)}>{which === 0?'移到白云山一带':'沿图心看南北'}</button>
          <button onClick={() => visit(true)}>{which === 0?'再向南 6 千米':'沿图心看东西'}</button>
        </div>
      </div>
      <p>{content.caution}</p>
    </> : <div className="city-loading">
      {error ? <div role="alert">两城资料加载失败。 <button onClick={retry}>重试城市数据</button></div>
        : <span role="status">正在载入{pair.names.join('和')}的建筑与高程数据…</span>}
    </div>}
    <div className="city-byline">JRC 建筑占地估计（2020）· Copernicus 地表高程 · <a
      href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></div>
    <Reference/>
  </section>
}
