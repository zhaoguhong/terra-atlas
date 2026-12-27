import {memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent} from 'react'
import {LocateFixed, RotateCcw} from 'lucide-react'
import type {ClimatePlace} from '../../types'
import {climateGroups} from '../../lib/climate-groups'
import {latitude, longitude, monthValue, pinLabel, series, type Metric} from './model'
import {createFrame, midpoint, project, texture, wrap} from './projection'

type Surface = Awaited<ReturnType<typeof texture>>
type Coordinate = ReturnType<ReturnType<typeof project>>
type Props = {
  a: ClimatePlace; b?: ClimatePlace; neighbors: ClimatePlace[]
  metric: Metric; month: number
  climate: boolean; lon: number | null
  turn: (value: number | null) => void
  pick: (place: ClimatePlace) => void
  pauseTravel: () => void
  switchLayer: (climate: boolean) => void
}

function trace(points: Coordinate[]) {
  let path = '', pen = false
  for (const p of points) {
    if (p.front) path += (pen ? 'L' : 'M') + p.x.toFixed(2) + ' ' + p.y.toFixed(2)
    pen = p.front
  }
  return path
}

function globeLines(lat: number, displayLat: number) {
  const place = project(0,displayLat)
  const circle = (y: number) => trace(Array.from({length:181},(_,i) => place(i*2-180,y)))
  const parallels = [-75,-60,-45,-30,-15,0,15,30,45,60,75].map(circle).join('')
  return {parallels,course:circle(lat)}
}

function meridians(lon: number, displayLat: number) {
  const place = project(lon%30,displayLat)
  return Array.from({length:12},(_,k) => trace(Array.from({length:91},(_,i) => place(k*30,i*2-90)))).join('')
}

function SurfaceCanvas({lat,lon,climate}:{lat:number;lon:number;climate:boolean}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [loaded,setRaster] = useState<{climate:boolean; data:Surface}>()
  const raster = loaded?.climate===climate ? loaded.data : undefined
  const [error,setError] = useState(false)
  const [attempt,setAttempt] = useState(0)
  const [size,setSize] = useState(0)
  useLayoutEffect(() => {
    const element = canvas.current!
    const resize = () => {
      const d = element.clientWidth
      if (d) setSize(Math.min(740,Math.ceil(d*Math.min(window.devicePixelRatio,1.8))))
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    return () => observer.disconnect()
  },[])
  useEffect(() => {
    let active = true
    setError(false)
    setRaster(undefined)
    texture(climate).then(data => { if(active) setRaster({climate,data}) })
      .catch(() => { if(active) setError(true) })
    return () => { active = false }
  },[attempt,climate])
  const frame = useMemo(() => raster && size ? createFrame(size,lat,raster) : null,[size,lat,raster])
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) { setError(true); return }
    if (frame) frame(ctx,lon)
    else ctx.clearRect(0,0,size,size)
  },[lon,frame,size])
  return <>
    <canvas className="lt-globe-surface" aria-hidden="true" ref={canvas} width={size} height={size} data-layer={raster ? climate ? 'climate' : 'terrain' : 'pending'}/>
    {error ? <button type="button" className="lt-tile-error" onClick={() => setAttempt(n => n+1)}>
      <RotateCcw size={15}/>重试{climate ? '气候图' : '地形图'}
    </button> : !raster && <p className="lt-tile-wait" role="status">正在绘制地球…</p>}
  </>
}

type PinProps = {point:Coordinate;other?:Coordinate;place:ClimatePlace;code:'a'|'b';month:number;metric:Metric}
function Badge({point,other,place,code,month,metric}:PinProps) {
  if(!point.front) return null
  let underneath = point.y<24
  let x = Math.max(19,Math.min(81,point.x))
  if (other?.front && Math.abs(point.x-other.x)<50) {
    // Stack near neighbours above/below their pins. Near a pole, where
    // there is no vertical room, put both labels towards the equator.
    if (Math.min(point.y,other.y)<24 || Math.max(point.y,other.y)>76) {
      const left = point.x===other.x ? code==='a' : point.x<other.x
      x = left ? Math.min(x,22) : Math.max(x,78)
    } else underneath = point.y===other.y ? code==='b' : point.y>other.y
  }
  return <span className={'lt-badge lt-badge-'+code+(underneath?' lt-under':'')} style={{left:x+'%',top:point.y+'%'}}>
    {pinLabel(place)}
    <small>{month} 月 · {monthValue(series(place,metric)[month-1])} {metric==='rain'?'mm':'°C'}</small>
  </span>
}

function Globe({a,b,neighbors,metric,month,climate,lon,turn,pick,pauseTravel,switchLayer}: Props) {
  const home = b ? midpoint(a.coordinates[0],b.coordinates[0]) : a.coordinates[0]
  const target = lon ?? home
  const lat = a.coordinates[1]
  const displayLat = Math.abs(lat) < 5 ? 0 : lat * .88
  const [center,setCenter] = useState(target)
  const current = useRef(target)
  const animation = useRef(0)
  const drag = useRef<{id:number; start:number; x:number; y:number; moved:boolean} | undefined>(undefined)
  function rotate(value: number) {
    current.current = value
    setCenter(value)
  }
  function setView(value: number | null) {
    cancelAnimationFrame(animation.current)
    rotate(value ?? home)
    turn(value)
  }
  useLayoutEffect(() => {
    const start = current.current
    const delta = wrap(target-start)
    drag.current = undefined
    cancelAnimationFrame(animation.current)
    if (Math.abs(delta) < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      rotate(target)
      return
    }
    const begin = performance.now()
    function advance(now: number) {
      const t = Math.min(1,Math.max(0,(now-begin)/450))
      rotate(t < 1 ? wrap(start+delta*(1-(1-t)**3)) : target)
      if (t < 1) animation.current = requestAnimationFrame(advance)
    }
    animation.current = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(animation.current)
  },[target])
  const coords = project(center,displayLat)
  const origin = coords(...a.coordinates)
  const destination = b && coords(...b.coordinates)
  // An extra station on the limb can project to the very same pixel as a
  // selected point. Thin only the drawing, never the list or travel order.
  const occupied: Coordinate[] = [origin,...(destination ? [destination] : [])].filter(p=>p.front)
  const dots = neighbors.filter(p => p!==b).map(place => ({place,...coords(...place.coordinates)}))
    .filter(point => {
      if (!point.front || occupied.some(p => Math.hypot(p.x-point.x,p.y-point.y)<3.7)) return false
      occupied.push(point)
      return true
    })
  const lines = useMemo(() => globeLines(lat,displayLat),[lat,displayLat])
  const grid = useMemo(() => lines.parallels+meridians(center,displayLat),[lines,center,displayLat])
  function pointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return
    pauseTravel()
    cancelAnimationFrame(animation.current)
    drag.current = {id:e.pointerId,start:current.current,x:e.clientX,y:e.clientY,moved:false}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function pointerMove(e: PointerEvent<HTMLDivElement>) {
    const movement = drag.current
    if (!movement || movement.id !== e.pointerId) return
    const dx = e.clientX - movement.x
    if (Math.abs(dx) > 4) movement.moved = true
    if (movement.moved) rotate(wrap(movement.start - 160*dx/e.currentTarget.clientWidth))
  }
  function pointerEnd(e: PointerEvent<HTMLDivElement>) {
    const movement = drag.current
    if (!movement || movement.id !== e.pointerId) return
    drag.current = undefined
    if (movement.moved && e.type !== 'pointercancel') {
      turn(Number(current.current.toFixed(2)))
      return
    }
    rotate(target)
    if (e.type === 'pointercancel' || Math.abs(e.clientY - movement.y)>8) return
    const bounds = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - bounds.left, y = e.clientY - bounds.top
    let nearest: ClimatePlace | undefined
    let limit = 16
    for (const point of dots) {
      const distance = Math.hypot(x-point.x*bounds.width/100,y-point.y*bounds.height/100)
      if (distance < limit) { limit = distance; nearest = point.place }
    }
    if (nearest) pick(nearest)
  }

  return <>
    <div className="lt-globe-bar">
      <div role="group" aria-label="地球仪图层">
        <button type="button" aria-pressed={!climate} onClick={() => switchLayer(false)}>地形</button>
        <button type="button" aria-pressed={climate} onClick={() => switchLayer(true)}>气候</button>
      </div>
      <button type="button" className="lt-aim" aria-label="地球仪回正" onClick={() => setView(null)}><LocateFixed size={16}/><span>回正</span></button>
    </div>
    <div className="lt-globe-space">
      <div className="lt-globe"><div className="lt-disc">
        <SurfaceCanvas lat={displayLat} lon={center} climate={climate}/>
        <span className={'lt-haze'+(climate?' lt-haze-soft':'')}/>
        <div className="lt-drag" role="slider" tabIndex={0} aria-label="旋转地球" aria-description="左右方向键转动，Home 键回正。可以用选站按钮逐站浏览。"
          aria-valuemin={-180} aria-valuemax={180} aria-valuenow={Number(center.toFixed(2))} aria-valuetext={'正面经度 '+longitude(center)}
          onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd}
          onKeyDown={e => {
            if (!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Home','End'].includes(e.key)) return
            e.preventDefault()
            const value = e.key === 'Home' ? null : e.key === 'End' ? 180 :
              Number(wrap(current.current + (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 15 : -15)).toFixed(2))
            setView(value)
          }}>
          <svg aria-hidden="true" viewBox="0 0 100 100">
            <path className="lt-graticule" d={grid}/>
            <path className="lt-route-rim" d={lines.course}/>
            <path className="lt-route" d={lines.course}/>
            {dots.map(dot => <circle key={dot.place.id} cx={dot.x} cy={dot.y} r=".68" className="lt-station"/>)}
            {origin.front && <circle className="lt-dot-a" cx={origin.x} cy={origin.y} r="1.4"/>}
            {destination?.front && <rect className="lt-dot-b" x={destination.x-1.2} y={destination.y-1.2} width="2.4" height="2.4" rx=".28" transform={`rotate(45 ${destination.x} ${destination.y})`}/>}
          </svg>
        </div>
        </div>
        <Badge point={origin} place={a} code="a" other={destination} month={month} metric={metric}/>
        {destination && b && <Badge point={destination} place={b} code="b" other={origin} month={month} metric={metric}/>}
      </div>
    </div>
    <div className="lt-map-guide">
      {climate ? <div className="lt-legend" aria-label="气候分类图例">
        {climateGroups.map(g => <span key={g.id}><i style={{background:g.color}}/>{g.id} {g.name}</span>)}
      </div> : <>
        <span className="lt-gold">金线 · {latitude(lat)}</span><span>左右拖动地球{dots.length>0 && '，点白点换站'}</span>
      </>}
    </div>
  </>
}
export default memo(Globe)
