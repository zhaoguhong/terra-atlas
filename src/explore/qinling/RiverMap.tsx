import {useMemo, useState, type CSSProperties, type PointerEvent} from 'react'
import {ArrowUp, Pause, Play, RotateCcw} from 'lucide-react'
import geo from '../../../data/reading/explore/qinling-geo.json'
import profile from '../../data/qinling-route.json'
import {useLocalJson} from '../../lib/learning'
import {WideFigure} from '../wide-figure'
import {choice, flow, pickLatitude, type FrameProps} from './model'
import {usePlay} from './usePlay'

const {width, height, bounds} = geo.map
const {plain, huai} = geo.climate
const [west, south, east, north] = bounds
const latitudeY = (lat: number) => Math.asinh(Math.tan(Math.PI * lat / 180))
const top = latitudeY(north), span = top - latitudeY(south)
type Point = {x: number; y: number}
type Water = {features: {properties: {from: string; branch: string}; geometry: {coordinates: number[][]}}[]}
const project = ([lon, lat]: number[]) => ({x:(lon - west) * width / (east - west), y:(top - latitudeY(lat)) * height / span})
const position = (p: Point): CSSProperties => ({left: p.x * 100 / width + '%', top: p.y * 100 / height + '%'})
const place = (lon: number, lat: number) => position(project([lon, lat]))
const svgCoord = ({x,y}: Point) => x.toFixed(2) + ',' + y.toFixed(2)
const path = (lines: number[][][]) => lines.map(line => 'M' + line.map(p => svgCoord(project(p))).join('L')).join('')
const overview = path([...geo.water.han, ...geo.water.yangtze])
const streams = path(geo.water.other)
const traverse = path([profile.samples.map(({lon,lat}) => [lon,lat])])
const track = plain.map(location => project([huai[0], location.latitude]))

/** Distances below are in the illustration's Mercator coordinates, purely
 * for positioning the progress marker. Small gaps get no connecting stroke. */
function river(lines: number[][][]) {
  let length = 0
  let d = ''
  const segments: {begin:Point; end:Point; from:number; to:number; size:number; offset:number}[] = []
  for (const line of lines) {
    let begin = project(line[0])
    d += 'M' + svgCoord(begin)
    for (const next of line.slice(1)) {
      const end = project(next)
      const size = Math.hypot(end.x - begin.x, end.y - begin.y)
      if (size===0) continue
      segments.push({begin,end,from:length,to:length+size,size,offset:d.length})
      length += size
      d += 'L' + svgCoord(end)
      begin = end
    }
  }
  if (!segments.length) return null
  return {
    d,
    at(t: number) {
      const segment = segments.find(s => s.to >= t * length) ?? segments[segments.length - 1]
      const {begin,end,from,size} = segment
      const weight = (t * length - from) / size
      const head = svgCoord({x:begin.x + (end.x - begin.x) * weight, y:begin.y + (end.y - begin.y) * weight})
      // A dashed stroke restarts at every M command. Instead trim the path
      // at the marker, preserving the original disjoint river segments.
      return {head, before:d.slice(0,segment.offset)+'L'+head}
    }
  }
}

const wei = river(geo.water.wei)!
const yellow = river(geo.water.yellow)!
const downstream = new Set(['wuhan','hukou','nanjing','wusong'])

function waterData(data: Water | null) {
  if (!Array.isArray(data?.features)) return null
  const han = data.features.filter(r => r.properties.branch === 'han').map(r => r.geometry.coordinates)
  const yangtze = data.features.filter(r => r.properties.branch === 'main' && downstream.has(r.properties.from)).map(r => r.geometry.coordinates)
  if (!han.length || !yangtze.length) return null
  const upper = river(han), lower = river(yangtze)
  if (!upper || !lower) return null
  return {upper, lower, west: path(geo.water.yangtze.filter(line => line[0][0] < 114.3 && line[line.length - 1][0] <= 114.31))}
}

type RouteLine = NonNullable<ReturnType<typeof river>>

function Branch({first, second, percent, active, warm}: {first: RouteLine; second: RouteLine; percent: number; active: boolean; warm: boolean}) {
  const a = Math.min(1, percent / 50)
  const b = Math.max(0, percent / 50 - 1)
  const {head,before} = percent <= 50 ? first.at(a) : second.at(b)
  return <g className={'river-branch ' + (warm ? 'is-wei' : 'is-han')} data-on={active}>
    <path className="river-ahead" d={first.d + second.d}/>
    {active && <>
      <path className="river-behind" d={(percent>50?first.d:'') + before}/>
      <g transform={'translate(' + head + ')'}>
        <circle r="29" fill="currentColor" opacity=".26"/>
        <circle r="21" fill="#fffce8"/>
        <circle r="16" fill="currentColor"/>
      </g>
    </>}
  </g>
}

function SetPick({pick, change}: {pick: number; change: (i: number) => void}) {
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const bounds = e.currentTarget.getBoundingClientRect()
    const y = (e.clientY - bounds.top) * height / bounds.height
    change(track.reduce((closest, point, i) => Math.abs(point.y - y) < Math.abs(track[closest].y - y) ? i : closest, 0))
  }
  return <div aria-hidden="true" className="qinling-picker-plane"
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      move(e)
    }}
    onPointerMove={e => {if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e)}}>
    <div className="qinling-pick-area" style={{left:track[0].x/width*100+'%', top:track[0].y/height*100+'%', height:(track[track.length-1].y-track[0].y)/height*100+'%'}}/>
    {track.map(({x,y},i) => <i className="qinling-tick" key={i} style={position({x,y})}/>)}
    <b className="qinling-pick" style={position(track[pick])}><span>{plain[pick].latitude.toFixed(2)}°N</span></b>
  </div>
}

export function RiverMap({params, step, update, visible, prepare}: FrameProps) {
  const tracking = step === 4
  const [broken, setBroken] = useState(false)
  const [reload, setReload] = useState(0)
  const pick = pickLatitude(params)
  const progress = flow(params)
  const branch = choice(params,'branch',0,2)
  const play = usePlay(visible && tracking, progress, 100, 100, n => update({flow:n}))
  const request = useLocalJson<Water>(prepare ? 'explore-data/yangtze/reaches.geojson' : null)
  const rivers = useMemo(() => waterData(request.data),[request.data])
  const failed = tracking && (request.error || Boolean(request.data && !rivers))
  const changePick = (n: number) => update({pick:n})
  return <div className="qinling-map-frame">
    <WideFigure label="秦岭与淮河" center={tracking ? .5 : .54}>
    <div className={'qinling-map-field' + (tracking ? ' is-tracing' : '')} style={{aspectRatio:width + ' / ' + height}}>
      {!broken && prepare && <img alt="" src={import.meta.env.BASE_URL+'explore-data/qinling/east.webp'} width={width} height={height}
        key={reload} onError={() => setBroken(true)} draggable="false" decoding="async"/>}
      <svg aria-hidden="true" viewBox={'0 0 ' + width + ' ' + height} className="qinling-map-svg">
        <g className="qinling-lattice">
          {[105,110,115,120].map(lon => <path key={lon} d={path([[[lon,south],[lon,north]]])}/>)}
          {[30,35].map(lat => <path key={lat} d={path([[[west,lat],[east,lat]]])}/>)}
        </g>
        <path d={streams} className="qinling-water-main"/>
        {tracking ? <>
          <Branch first={wei} second={yellow} percent={progress} active={branch!==2} warm/>
          {rivers && <>
            <path className="qinling-water-main" d={rivers.west}/>
            <Branch first={rivers.upper} second={rivers.lower} percent={progress} active={branch!==1} warm={false}/>
          </>}
        </> : <>
          <path className="qinling-water-main" d={yellow.d + (rivers ? rivers.west+rivers.upper.d+rivers.lower.d : overview)}/>
          <path className="qinling-map-line" d={traverse}/>
          <path className="qinling-map-traverse" d={traverse}/>
        </>}
      </svg>
      <span className="qinling-map-north"><ArrowUp size={16}/>北</span>
      <span className="qinling-map-distance" style={{width: (200 / (111.32 * Math.cos(34 * Math.PI / 180) * (east - west)) * 100) + '%'}}>约 200 公里</span>
      <span className="qinling-city xian" style={place(108.94,34.26)}>西安</span>
      <span className="qinling-city hanzhong" style={place(107.03,33.07)}>汉中</span>
      <span className="qinling-name mountains" style={place(106.49,33.86)}>秦岭</span>
      <span className="qinling-name sea" style={place(120.05,38.53)}>渤海</span>
      <span className="qinling-name sea" style={place(122.52,29.68)}>东海</span>
      <span className="qinling-name yellow" style={place(112.3,35.34)}>黄河</span>
      <span className="qinling-name han" style={place(110.35,32.24)}>汉江</span>
      <span className="qinling-name wei" style={place(107.24,34.99)}>渭河</span>
      <span className="qinling-name chang" style={place(111.55,29.97)}>长江</span>
      <span className="qinling-name huai" style={place(114.44,31.97)}>淮河</span>
      {tracking ? <>
        <span className="qinling-city tongguan" style={place(110.28,34.63)}>潼关附近</span>
        <span className="qinling-city wuhan" style={place(114.29454,30.56782)}>武汉</span>
        <span className="qinling-city nanjing" style={place(118.7268,32.10101)}>南京</span>
        <span className="qinling-city xiangyang" style={place(112.14595,32.03083)}>襄阳</span>
      </> : <>
        <span className="qinling-city shangqiu" style={place(115.64961,34.41294)}>商丘</span>
        <span className="qinling-city fuyang" style={place(115.82,32.90041)}>阜阳</span>
        <span className="qinling-name plains" style={place(115.35,37.35)}>华北平原</span>
        <span className="qinling-name region" style={place(107.22,30.40)}>四川盆地</span>
        <SetPick pick={pick} change={changePick}/>
      </>}
      {broken && <button className="qinling-map-retry" onClick={() => {setReload(n => n+1);setBroken(false)}}><RotateCcw size={13}/>重试地形底图</button>}
    </div>
    </WideFigure>
    {tracking ? <>
      <div className="river-selector">
        <div className="view-tabs" aria-label="追踪哪一路水" role="group">
          {['两路同看','渭河一路','汉江一路'].map((item,i) =>
            <button key={i} aria-pressed={branch===i} onClick={() => update({branch:i})}>{item}</button>)}
        </div>
        <button className="reveal" onClick={play.toggle} disabled={!rivers && branch !== 1}>
          {play.playing ? <Pause size={15}/> : <Play size={15}/>}{play.playing ? '暂停' : progress===100 ? '重放' : '顺流'}
        </button>
      </div>
      <label className="river-scrub">
        <input type="range" min="0" max="100" step="1" value={progress}
          aria-label="沿河追踪进度"
          aria-valuetext={progress===0?'出发':progress===50?'汇流口':progress===100?'入海':progress<50?'支流途中':'干流途中'}
          onChange={e => play.scrub(Number(e.target.value))}/>
      </label>
      <div className="river-ticks">{['从河谷出发','汇入干流','到达海口'].map((item,i) =>
        <button key={i} onClick={() => play.scrub(i*50)} aria-pressed={progress===i*50}>{item}</button>)}</div>
      {failed ? <p className="river-status" role="alert">汉江、长江河道加载失败。<button onClick={request.retry}>重试河道</button></p>
        : !rivers ? <p className="river-status" role="status">正在读取汉江和长江水道…</p>
        : <div className="map-credits"><span>地形 Mapzen · 河流 Natural Earth</span><a href={import.meta.env.BASE_URL+'explore-data/yangtze/sources.json'}>© OpenStreetMap 贡献者</a></div>}
    </> : <>
      <label className="plain-selector">
        <span>东经 115.75°</span>
        <span>北</span>
        <input type="range" min="0" max={plain.length - 1} step="1" value={pick} aria-label="选择你心中的南北分界"
          aria-valuetext={'北纬' + plain[pick].latitude + '度'} onChange={e => changePick(Number(e.target.value))}/>
        <span>南</span>
        <output>北纬 {plain[pick].latitude.toFixed(2)}°</output>
      </label>
      <div className="map-credits"><span>地形 Mapzen · 河流 Natural Earth</span>
        {rivers && <a href={import.meta.env.BASE_URL+'explore-data/yangtze/sources.json'}>© OpenStreetMap 贡献者</a>}</div>
    </>}
  </div>
}
