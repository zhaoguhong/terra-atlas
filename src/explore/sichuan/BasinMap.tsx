import {useCallback, useEffect, useState} from 'react'
import {Minus, Plus} from 'lucide-react'
import relief from './relief.webp'
import {WideFigure} from '../wide-figure'
import {cssPercent, navigate, point, useCanvas} from './interaction'
import {densityBands, groups, height, move, places, position, width, type Classification, type State, type Update} from './model'

const profileNames = new Set(['chengdu', 'danba', 'chongqing', 'yibin', 'mianyang', 'nanchong', 'wanzhou', 'guangyuan'])
// At the full extent several pairs are only a short distance apart. Place
// the western label on the other side of its point when text is enlarged.
const westAtLargeSize = new Set(['chengdu','deyang','suining','zigong','leshan','yaan','yibin'])
const riverAt: Record<string, [number, number]> = {
  '岷江':[303, 190], '嘉陵江':[553, 381], '大渡河':[198, 482], '长江':[693, 399],
  '金沙江':[314, 566], '沱江':[400, 385], '涪江':[435, 270], '乌江':[750, 587]
}

type River = {name: string; path: Path2D; label?: {x:number; y:number}}
export const riverSource = import.meta.env.BASE_URL + 'explore-data/sichuan/rivers.json'
function decodeWater(data: {rivers:{name:string; lines:number[][]}[]}) {
  if (data.rivers.length !== 12) throw new Error('河流资料不完整')
  return data.rivers.map(({name, lines}) => {
    const path = new Path2D()
    const at = riverAt[name]
    let min = Infinity, label: River['label']
    for (const line of lines) {
      for (let i = 0; i < line.length; i += 2) {
        const x = line[i] / 100, y = line[i+1] / 100
        if (i) path.lineTo(x, y)
        else path.moveTo(x, y)
        if (at) {
          const d = (x - at[0]) ** 2 + (y - at[1]) ** 2
          if (d < min) { min = d; label = {x, y} }
        }
      }
    }
    return {path, name, label}
  })
}

function useRivers() {
  const [rivers, setRivers] = useState<River[]>([])
  const [retry, setRetry] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch(riverSource, {signal:controller.signal}).then(response => {
      if (!response.ok) throw new Error('暂时无法加载河道')
      return response.json()
    }).then(decodeWater).then(data => {
      if (!controller.signal.aborted) setRivers(data)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [retry])
  return {rivers, failed, reload:() => {setFailed(false); setRetry(n => n+1)}}
}

function frame(state: State) {
  const zoom = state.zoom ? 3 : 1
  const w = width / zoom, h = height / zoom
  const start = (coord: number, span: number, full: number) =>
    Math.max(0, Math.min(full - span, 12 * Math.round((coord - span/2) / 12)))
  return {x:start(state.cell.x, w, width), y:start(state.cell.y, h, height), w, h}
}

type Props = {state: State; classes: Classification; update: Update}

export default function BasinMap({state, classes, update}: Props) {
  const {scale, cell, mode, chosen, zoom, cities, at} = state
  const water = useRivers()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const {x, y, w, h} = frame(state)
  const visible = (u: number, v: number) => u > x && u < x+w && v > y && v < y+h
  const positionAt = (u: number, v: number) => ({left:cssPercent((u-x)/w), top:cssPercent((v-y)/h)})
  const rivers = state.rivers ? water.rivers : null
  const draw = useCallback((ctx: CanvasRenderingContext2D, pixelWidth: number, pixelHeight: number) => {
    ctx.scale(pixelWidth / w, pixelHeight / h)
    ctx.translate(-x, -y)
    if (mode !== 'terrain') {
      const compare = mode === 'compare'
      ctx.globalAlpha = compare ? .84 : .82
      for (const c of scale.cells) {
        if (c.x + scale.side/2 < x || c.y + scale.side/2 < y || c.x - scale.side/2 > x+w || c.y - scale.side/2 > y+h) continue
        if (compare) {
          const group = classes.type[c.id]
          if (chosen !== null && group !== chosen) continue
          ctx.fillStyle = groups[group].color
        } else {
          if (!c.people) continue
          let i = 0
          while (i+1 < densityBands.length && c.density >= densityBands[i+1].value) i++
          ctx.fillStyle = densityBands[i].color
        }
        ctx.fillRect(c.x - scale.side/2, c.y - scale.side/2, scale.side, scale.side)
      }
    }
    if (!rivers) return
    ctx.globalAlpha = 1
    ctx.lineCap = ctx.lineJoin = 'round'
    const unit = w / pixelWidth
    const thickness = Math.min(1.8, Math.max(.9, 1.15 / unit))
    for (const {name, path} of rivers) {
      const weight = name === '长江' || name === '金沙江' ? thickness * 1.7 : thickness
      ctx.lineWidth = (weight + .8) * unit
      ctx.strokeStyle = '#fbfff6bd'
      ctx.stroke(path)
      ctx.lineWidth = weight * unit
      ctx.strokeStyle = '#166198'
      ctx.stroke(path)
    }
  }, [scale, classes, rivers, mode, chosen, x, y, w, h])
  const overlay = useCanvas(draw)
  const advance = (dx: number, dy: number) => update(position(move(state, dx, dy)))
  return <section className="sc-map" aria-label="四川盆地及周边地区">
    <WideFigure label="四川盆地及周边地区" center={(cell.x-x)/w}>
    <div className="sc-sheet">
      {!failed && <img key={attempt} src={relief} alt="四川盆地及周边地区的高程晕渲图" draggable="false"
        onError={() => setFailed(true)}
        style={{...positionAt(0, 0), width:cssPercent(width / w), height:cssPercent(height / h)}}/>}
      <canvas ref={overlay} aria-hidden="true"/>
      {mode !== 'compare' && <span className="sc-band" style={{
        ...positionAt(x, cell.y - scale.side/2), height:cssPercent(scale.side/h)
      }}/>}
      <span className="sc-target" style={{
        ...positionAt(cell.x - scale.side/2, cell.y - scale.side/2),
        width:cssPercent(scale.side/w), height:cssPercent(scale.side/h)
      }}/>
      {rivers?.map(({label, name}) => label && visible(label.x, label.y) &&
        <span key={name} className="sc-stream" data-major={['岷江','长江','大渡河','嘉陵江'].includes(name)}
          style={positionAt(label.x, label.y)}>{name}</span>)}
      <button className="sc-field" aria-label="在地图选格，方向键逐格移动，回车切换放大"
        onKeyDown={e => navigate(e, advance)}
        onClick={event => {
          if (!event.detail) return update({zoom:zoom ? null : 3})
          const p = point(event)
          const col = Math.min(scale.columns-1, Math.floor((x + p.x*w) / scale.side))
          const row = Math.min(scale.rows-1, Math.floor((y + p.y*h) / scale.side))
          const hit = scale.cells[row * scale.columns + col]
          if (hit) update(position(hit.base))
        }}/>
      {cities && places.map(p => {
        if (!visible(p.x, p.y)) return null
        const current = p === at
        if (!current && zoom && (p.y-y < h*.06 || p.y-y > h*.94 || p.x-x < w*.02 || p.x-x > w*.98)) return null
        const west = (p.x - x) / w > .83
        return <button key={p.id} className="sc-town" data-major={zoom || current || profileNames.has(p.id)}
          data-offset={!zoom && westAtLargeSize.has(p.id) || undefined}
          data-west={west} style={positionAt(p.x, p.y)} aria-pressed={current} aria-label={'定位' + p.name}
          onClick={() => update(position(p.cell))}><i/>{p.name}</button>
      })}
      {failed && <div className="sc-map-error" role="alert">地形图加载失败
        <button onClick={() => {setFailed(false); setAttempt(attempt + 1)}}>重试地形图</button>
      </div>}
      <div className="sc-ruler" aria-hidden="true" style={{width:cssPercent((zoom ? 60 : 180) / w)}}>{zoom ? '60' : '180'} km</div>
    </div>
    </WideFigure>
    <div className="sc-map-tools">
      <label><input type="checkbox" checked={cities} onChange={e => update({cities:e.target.checked ? null : 0})}/>城镇</label>
      <label><input type="checkbox" checked={state.rivers} onChange={e => update({rivers:e.target.checked ? null : 0})}/>河流</label>
      <button onClick={() => update({zoom:zoom ? null : 3})}>
        {zoom ? <Minus size={16}/> : <Plus size={16}/>}{zoom ? '回到全图' : '放大看附近'}
      </button>
    </div>
    {state.rivers && water.failed &&
      <p className="sc-error" role="alert">河道暂未显示。<button onClick={water.reload}>重试河道</button></p>}
    <div className="sc-legend">
      {mode === 'terrain' ? <><span>海拔低</span>
        <span className="sc-alt-key"/><span>高</span></> : mode === 'people' ? <>
        <span>人/km²</span>
        {densityBands.map(({value, color}) => <span key={value}><i style={{backgroundColor:color}}/>{value || '>0'}</span>)}
      </> : groups.map((g, i) => (chosen === null || chosen === i) &&
        <span key={i}><i style={{backgroundColor:g.color}}/>{g.title}</span>)}
    </div>
    <p className="sc-credits">Mapzen 地形 · JRC 人口估计（2020）· 河道 <a target="_blank" rel="noreferrer"
      href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></p>
  </section>
}
