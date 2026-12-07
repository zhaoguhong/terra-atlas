import { useId } from 'react'
import route from '../data/qinling-route.json'
import './QinlingRouteMap.css'

const width = 720
const height = 490
const [west, south, east, north] = route.mapBounds
const points = route.samples.map(({ lon, lat }) => ({
  x: (lon - west) / (east - west) * width,
  y: (north - lat) / (north - south) * height,
}))
const last = points.length - 1
const transect = points.map(({ x, y }, i) =>
  `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join('')
const stops = [
  { index: 0, label: '西安', kind: 'city' },
  { index: route.divideIndex, label: '秦岭分水岭', kind: 'divide' },
  { index: last, label: '汉中', kind: 'city' },
]
const drainage = new Set(['river-wei', 'river-han-270'])
const placement = (x: number, y: number) => ({ left: `${x / width * 100}%`, top: `${y / height * 100}%` })
const scaleWidth = 25 / ((east - west) * 111.32 * Math.cos((north + south) / 2 * Math.PI / 180)) * 100

type RouteMapProps = {
  progress: number
  picking:boolean
  guess?:number
  revealed: boolean
  onSeek: (progress: number) => void
}

export default function QinlingRouteMap({ progress, revealed, picking, guess, onSeek }: RouteMapProps) {
  const description = useId()
  const position = Math.min(1, Math.max(0, progress)) * last
  const before = points[Math.floor(position)]
  const after = points[Math.ceil(position)]
  const fraction = position % 1
  const x = before.x + (after.x - before.x) * fraction
  const y = before.y + (after.y - before.y) * fraction

  return <div className={'qr-map' + (revealed ? ' qr-map-revealed' : '')} role="group" aria-label="西安至汉中地形与路线" aria-describedby={description}>
    <span id={description} className="qr-map-sr">东北端是西安，西南端是汉中，直线剖面横过秦岭。点选站名可沿线移动。</span>
    <img className="qr-map-relief" src={`${import.meta.env.BASE_URL}media/routes/qinling-relief.webp`} alt="" width="720" height="490" draggable={false}/>
    <svg className="qr-map-drawing" viewBox="0 0 720 490" preserveAspectRatio="none" aria-hidden="true">
      <g className="qr-map-graticule">
        {[107, 108, 109].map(lon => {
          const pixel = (lon - west) / (east - west) * width
          return <line key={lon} x1={pixel} x2={pixel} y1="0" y2={height}/>
        })}
        {[33, 34].map(lat => {
          const pixel = (north - lat) / (north - south) * height
          return <line key={lat} x1="0" x2={width} y1={pixel} y2={pixel}/>
        })}
      </g>
      <g transform={`scale(1 ${route.rivers.verticalScale})`} fill="none" strokeLinejoin="round" strokeLinecap="round">
        {route.rivers.rows.map(river => <path key={river.id} className="qr-map-water" d={river.path}/>)}
        {route.rivers.rows.filter(river => drainage.has(river.id)).map(river =>
          <path key={river.id} className="qr-map-drainage" d={river.path} pathLength="1"/>)}
      </g>
      <g fill="none" strokeLinecap="round">
        <path d={transect} className="qr-map-route-base"/>
        <path d={transect} className="qr-map-route-plan"/>
        <path d={transect} className="qr-map-route-done" pathLength="1" strokeDasharray="1 1" strokeDashoffset={1 - position / last}/>
      </g>
    </svg>
    <div className="qr-map-compass" aria-label="上北下南">
      <span>N</span>
      <svg viewBox="0 0 16 27" aria-hidden="true"><path d="M8 1 15 24 8 19Z" fill="#fbfae9"/><path d="M8 1 8 19 1 24Z" fill="#344639"/><path d="M8 1 15 24 8 19 1 24Z" fill="none" stroke="#344639" strokeWidth="1.2"/></svg>
    </div>
    <span className="qr-map-region qr-map-guanzhong">关中平原</span>
    <span className="qr-map-region qr-map-qinling">秦岭</span>
    <span className="qr-map-region qr-map-basin">汉中盆地</span>
    <span className="qr-map-river-name qr-map-wei" aria-hidden={!revealed}>渭河</span>
    <span className="qr-map-river-name qr-map-han" aria-hidden={!revealed}>汉江</span>
    {guess!==undefined&&<span className="qr-guess" style={placement(points[Math.round(guess*last)].x,points[Math.round(guess*last)].y)}>你的落点</span>}
    {stops.filter(stop=>!picking||stop.kind!=='divide').map(({ index, label, kind }) => <button type="button" key={label}
      className={`qr-map-stop qr-map-${kind}`} data-active={Math.abs(index - position) < .5}
      style={placement(points[index].x, points[index].y)} aria-label={`沿线前往${label}`}
      onClick={() => onSeek(index / last)}><span className="qr-map-station-dot"/><span className="qr-map-stop-label">{label}</span></button>)}
    <span className="qr-map-position" aria-hidden="true" style={placement(x, y)}/>
    <span className="qr-map-scale" style={{ width: `${scaleWidth}%` }}>25 km</span>
    <small className="qr-map-credit">地形 · Mapzen / Tilezen</small>
  </div>
}
