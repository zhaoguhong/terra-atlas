import {useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent} from 'react'
import {ArrowUp, Compass, Pause, Play, RefreshCw} from 'lucide-react'
import profile from '../../data/qinling-route.json'
import geo from '../../../data/reading/explore/qinling-geo.json'
import {Profile} from './Profile'
import {cameraFor, paintRelief, readRelief, sceneH, sceneW, alongGrid} from './terrain'
import {camera, guessed, sample, peak, stageOptions, type FrameProps} from './model'
import {usePlay} from './usePlay'

const {samples} = profile
const last = samples.length - 1
const {margin, radius, azimuth, divide, stepKm} = geo.model
const north = azimuth * Math.PI / 180
const crossing = margin + profile.divide.km / stepKm
const xy = ({x, y}: {x: number; y: number}) => ({left: x * 100 / sceneW + '%', top: y * 100 / sceneH + '%'})
const stops = [['西安',0], ['山前',39], ['第一道高岭',peak], ['汉中',last]] as const
const svgPoint = (point: {x: number; y: number}) => point.x.toFixed(2) + ',' + point.y.toFixed(2)
type Projection = ReturnType<typeof cameraFor>

function Relief({mode,index,revealed,onSelect,prepare}: {
  mode: number; index: number; revealed: boolean; onSelect: (next: number) => void; prepare: boolean
}) {
  const surface = useRef<HTMLCanvasElement>(null)
  const [dem, setDem] = useState<Uint16Array>()
  const [error, setError] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!prepare) return
    let active = true
    readRelief().then(result => {if (active) setDem(result)}).catch(() => {if (active) setError(true)})
    return () => {active = false}
  }, [attempt,prepare])
  useLayoutEffect(() => {
    if (dem && surface.current && !paintRelief(surface.current, dem, mode)) setError(true)
  }, [dem, mode, attempt])
  const projection = useMemo(() => cameraFor(mode), [mode])
  const path = useMemo(() => 'M' + samples.map((_, i) => svgPoint(projection.samplePoint(i))).join('L'), [projection])
  const line = useMemo(() => {
    if (!dem || !revealed) return ''
    return divide.map(([x, y], index) => {
      if (y > projection.depth) return ''
      const point = projection.point(x, y, alongGrid(dem, x, y))
      return (!index || divide[index - 1][1] > projection.depth ? 'M' : 'L') + svgPoint(point)
    }).join('')
  }, [projection, dem, revealed])
  const position = projection.samplePoint(index)
  const ridge = dem && revealed && projection.point(crossing,radius,alongGrid(dem,crossing,radius))
  const bearing = Math.atan2(Math.cos(north)*projection.dx,Math.sin(north)*projection.dy)
  const move = (event: PointerEvent<HTMLDivElement>, p: Projection) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = sceneW * (event.clientX - bounds.left) / bounds.width
    onSelect(Math.min(last,Math.max(0, Math.round((x - p.originX) / p.dx - margin))))
  }
  return <div className="mountain-art">
    <div className="mountain-plane" data-view={mode} role="img"
      aria-label={stageOptions[mode] + '西安到汉中地形，左边是西安，右边是汉中。可在下方的剖面上选点。'}
      onPointerDown={e => {
        if (e.button !== 0 || !e.isPrimary || !dem) return
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e,projection)
      }}
      onPointerMove={e => {if (e.currentTarget.hasPointerCapture(e.pointerId) && dem) move(e,projection)}}>
      <canvas ref={surface} width={1600} height={800} aria-hidden="true" />
      {!error && !dem && <span className="relief-wait">正在铺开山脊与河谷…</span>}
      {dem && !error && <>
        <svg className="mountain-lines" viewBox="0 0 1000 500" aria-hidden="true">
          {line && <g className="mountain-boundary">
            <path d={line} stroke="#2b4738" strokeWidth="4.2"/>
            <path d={line} stroke="#f8ff8d" strokeWidth="2.3" strokeDasharray="6 4"/>
          </g>}
          <path d={path} stroke="#334037" strokeWidth="5"/>
          <path d={path} stroke="#fff5d7" strokeWidth="2.6"/>
          {ridge && <circle cx={ridge.x} cy={ridge.y} r="8" fill="#f8ff8d" stroke="#2b4738" strokeWidth="3"/>}
        </svg>
        <span className="mountain-label from" style={xy(projection.samplePoint(0))}>西安</span>
        <span className="mountain-label to" style={xy(projection.samplePoint(last))}>汉中</span>
        {ridge && <span className="mountain-label ridge" style={xy(ridge)}>分水岭附近</span>}
        <i className="mountain-pin" style={xy(position)} aria-hidden="true"/>
      </>}
    </div>
    {!error && <div className="mountain-caption">
      <span className="mountain-north">
        <ArrowUp size={17} style={{transform:'rotate(' + bearing + 'rad)'}}/>北
      </span>
      <span>Mapzen · {mode ? '高差放大 18 倍' : '俯视地形'}</span>
    </div>}
    {error && <div className="map-error" role="alert">
      <p>立体地形暂时无法显示，仍可在下方剖面上选点。</p>
      <button onClick={() => {setError(false);retry(n => n+1)}}><RefreshCw size={15}/>重试地形</button>
    </div>}
  </div>
}

export function Mountain({step, params, update, visible, prepare}: FrameProps) {
  const guessing = step === 3
  const shown = guessing && params.get('shown') === '1'
  const mode = camera(params)
  const at = guessing ? guessed(params) : sample(params)
  const play = usePlay(visible && !guessing, at, last, 92, index => {
    update(guessing ? {guess: index, shown: null} : {at: index})
  })

  return <div className="mountain-figure">
    <div className="model-tools">
      <div className="view-tabs" role="group" aria-label="秦岭视角">
        {stageOptions.map((value, index) =>
          <button key={index} type="button" aria-pressed={mode===index} onClick={() => update({camera:index})}>{value}</button>)}
      </div>
      {guessing ? <button className="reveal" onClick={() => update({guess: at, shown: shown ? null : 1})}>
        {shown ? <RefreshCw size={15}/> : <Compass size={16}/>}
        {shown ? '重新猜测' : '揭晓分水岭'}
      </button> : <button className="reveal" onClick={play.toggle}>
        {play.playing ? <Pause size={15}/> : <Play size={15}/>}
        {play.playing ? '暂停前进' : at===last ? '从头出发' : '沿线前进'}
      </button>}
    </div>
    <Relief mode={mode} index={at} revealed={shown} onSelect={play.scrub} prepare={prepare}/>
    <Profile at={at} guessing={guessing} shown={shown} select={play.scrub}/>
    {!guessing && <div className="profile-places" role="group" aria-label="剖面上的参考位置">
      {stops.map(([name, index]) => <button key={index} aria-pressed={index === at} onClick={() => play.scrub(index)}>{name}</button>)}
    </div>}
    {guessing && <div className="guess-result" role="status">
      {shown ? <><span><i/>你的落点 {samples[at].km.toFixed(1)} 公里</span>
        <span><i/>分水岭约 {profile.divide.km.toFixed(1)} 公里</span>
        <strong>相距约 {Math.abs(samples[at].km - profile.divide.km).toFixed(1)} 公里</strong>
      </> : '在地形或剖面上选点，再揭晓位置。'}
    </div>}
  </div>
}
