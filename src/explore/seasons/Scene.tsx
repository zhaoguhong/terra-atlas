import {useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent} from 'react'
import {RotateCcw} from 'lucide-react'
import {createFrame, project, texture} from '../latitude/projection'
import {latitude, type solarPosition} from './solar'

type Light = ReturnType<typeof solarPosition>
type Terrain = Awaited<ReturnType<typeof texture>>
type Props = {lat:number;lon:number;light:Light;choose:(v:number)=>void}
const rad = Math.PI/180
const size = 480
const settleMs = 140
type Projection = {terrain: Terrain; lat: number; size: number; paint: ReturnType<typeof createFrame>}

function Relief({lat,lon,rotation}:{lat:number;lon:number;rotation:number}) {
  const surface = useRef<HTMLCanvasElement>(null)
  const projection = useRef<Projection | null>(null)
  const lastPaint = useRef(-Infinity)
  const [terrain,setTerrain] = useState<Terrain>()
  const [error,setError] = useState(false)
  const [attempt,setAttempt] = useState(0)
  useEffect(()=>{
    let active = true
    setError(false)
    texture(false).then(data=>{ if (active) setTerrain(data) })
      .catch(()=>{ if(active) setError(true) })
    return ()=>{ active = false }
  },[attempt])
  // At either solstice the viewing latitude is zero for every tilt.
  // Discard floating point residue here only. The axis rotates in CSS.
  const center = Math.abs(lat)<1e-12 ? 0 : lat
  useLayoutEffect(()=>{
    const canvas = surface.current
    if (!canvas || !terrain) return
    const ctx = canvas.getContext('2d')
    if (!ctx) { setError(true); return }
    const render = (width:number) => {
      const cached = projection.current
      const frame = cached && cached.lat===center && cached.terrain===terrain && cached.size===width
        ? cached : {terrain,lat:center,size:width,paint:createFrame(width,center,terrain)}
      if (canvas.width!==width) canvas.width = canvas.height = width
      frame.paint(ctx,lon)
      projection.current = frame
    }
    // Only the raster needs a quick preview while scrubbing. A new date
    // cancels the pending full render, so a stale view cannot overwrite it.
    const now = performance.now()
    const quick = now-lastPaint.current<settleMs && projection.current?.lat!==center
    lastPaint.current = now
    if (!quick) return render(size)
    render(size/2)
    const restore = window.setTimeout(()=>render(size),settleMs)
    return ()=>window.clearTimeout(restore)
  },[center,lon,terrain])
  return <>
    <canvas width={size} height={size} data-ready={!!terrain} ref={surface} aria-hidden="true" style={{transform:'rotate('+rotation+'deg)'}}/>
    {error && <button className="se-reload" onClick={()=>setAttempt(n=>n+1)}><RotateCcw size={15}/>重试地形图</button>}
  </>
}

function ring(lat: number,viewLat: number) {
  const position = project(0,viewLat)
  let front = '', rear = ''
  let last = position(-180,lat)
  for(let lon=-178;lon<=180;lon+=2) {
    const p = position(lon,lat)
    const segment = 'L'+p.x.toFixed(2)+' '+p.y.toFixed(2)
    const begin = last.front!==p.front || lon===-178 ? 'M'+last.x.toFixed(2)+' '+last.y.toFixed(2) : ''
    if (p.front) front += begin+segment
    else rear += begin+segment
    last = p
  }
  return {front,rear}
}
function LatitudeCircle({lat,viewLat,second=false}:{lat:number;viewLat:number;second?:boolean}) {
  const path = useMemo(()=>ring(lat,viewLat),[lat,viewLat])
  const point = project(0,viewLat)(0,lat)
  return <g className={second?'se-opposite':'se-chosen'}>
    <path d={path.rear} fill="none" stroke="currentColor" strokeDasharray=".7 1.2" opacity=".68" strokeWidth=".35"/>
    <path d={path.front} fill="none" stroke="#071e35" opacity=".7" strokeWidth=".95"/>
    <path d={path.front} fill="none" stroke="currentColor" strokeWidth=".54"/>
    <circle cx={point.x} cy={point.y} r="1.44" stroke="#0b2335" strokeWidth=".56" fill={point.front?'currentColor':'none'}/>
  </g>
}

export function Scene({lat,lon,light,choose}: Props) {
  const {declination,viewLat,rotation} = light
  const angle = rotation*rad
  const pointer = useRef<{x:number;y:number;id:number}|null>(null)
  function select(e: PointerEvent<HTMLDivElement>) {
    const start = pointer.current
    pointer.current = null
    if (!start || start.id!==e.pointerId || Math.hypot(e.clientX-start.x,e.clientY-start.y)>8) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX-box.left)*2/box.width-1, y = 1-(e.clientY-box.top)*2/box.height
    if (x*x+y*y>1) return
    const north = x*Math.sin(angle)+y*Math.cos(angle)
    const sin = north*Math.cos(viewLat*rad)+Math.sqrt(1-x*x-y*y)*Math.sin(viewLat*rad)
    choose(Math.round(Math.asin(Math.max(-1,Math.min(1,sin)))/rad*10)/10)
  }
  return <div className="se-space"><div className="se-sky">
    <div className="se-light" aria-hidden="true"><i/><i/><i/><i/><i/></div>
    <div className="se-sphere">
      <Relief lat={viewLat} lon={lon} rotation={rotation}/>
      <div className="se-shadow"/>
      <div className="se-pick" role="slider" aria-label="在地球上选纬度" aria-orientation="vertical" tabIndex={0}
          aria-valuemin={-90} aria-valuemax={90} aria-valuenow={lat} aria-valuetext={latitude(lat)}
          onPointerDown={e=>{ if(!e.button&&e.isPrimary) pointer.current={x:e.clientX,y:e.clientY,id:e.pointerId} }}
          onPointerUp={select} onPointerCancel={()=>{pointer.current=null}}
          onKeyDown={e=>{
            const values: Record<string,number> = {ArrowUp:lat+1,ArrowRight:lat+1,ArrowDown:lat-1,ArrowLeft:lat-1,Home:-90,End:90,PageUp:lat+10,PageDown:lat-10}
            if (!Object.prototype.hasOwnProperty.call(values,e.key)) return
            e.preventDefault()
            choose(Math.round(Math.max(-90,Math.min(90,values[e.key]))*10)/10)
          }}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path d="M50 0V100" stroke="#ffebac" strokeWidth=".25" opacity=".55"/>
          <g transform={'rotate('+rotation+' 50 50)'}>
            <path d="M50-5V105" fill="none" strokeWidth=".34" stroke="#dcebf5" strokeDasharray="1 1.25"/>
            {[-1,1].map(side=><circle key={side} cx="50" cy={50+side*50*Math.cos(viewLat*rad)} r=".8" fill="#f4f4ed" stroke="#18263f" strokeWidth=".35"/>)}
            {lat!==0 && <LatitudeCircle lat={-lat} viewLat={viewLat} second/>}
            <LatitudeCircle lat={lat} viewLat={viewLat}/>
          </g>
        </svg>
        {[-1,1].map(side=><span key={side} className="se-pole" style={{left:(50-side*59*Math.sin(angle))+'%',top:(50+side*59*Math.cos(angle))+'%'}}>
          {side===-1?'北':'南'}
        </span>)}
      </div>
    </div>
    </div>
    <span className="se-declination">太阳直射　<b>{latitude(declination)}</b></span>
    <span className="se-hint">点地球选纬线</span>
  </div>
}
