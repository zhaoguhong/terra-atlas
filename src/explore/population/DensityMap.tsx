import {useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent} from 'react'
import {Check, MoveHorizontal, PencilLine, RotateCcw, X} from 'lucide-react'
import type {StoryProps} from '../types'
import relief from './relief.webp'
import overlay from './density.png'
import {
  clamp, distance, divide, encode, gap, height, huOffset, legend, move,
  offsetMax, offsetMin, place, reference, segment, width, within,
  type Division, type Frame, type Pair, type Point,
} from './grid'
import {layers, replace, snap, validBoxes, validLine, type Index, type Model} from './experiment'

const names = ['乌鲁木齐', '喀什', '拉萨', '兰州', '成都', '北京', '上海', '武汉', '广州', '西安', '哈尔滨', '昆明']
const indices = [0, 1] as const
const arrows: Record<string, [number, number]> = {
  ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0],
}
const pct = (p: number) => (p * 100) + '%'
const pin = (p: Point, view: Frame) => ({left: pct((p.x - view.x) / view.width), top: pct((p.y - view.y) / view.height)})
const letter = (key: Index) => key ? 'B' : 'A'

function MapStroke({line, view, secondary=false}: {line: Division; view: Frame; secondary?: boolean}) {
  const [p, q] = segment(line, view)
  const coords = {x1:p.x, y1:p.y, x2:q.x, y2:q.y, vectorEffect:'non-scaling-stroke'}
  return <g className={secondary ? 'hu-guide' : 'hu-line'}>
    <line {...coords} className="hu-halo"/>
    <line {...coords}/>
  </g>
}

// Project a handle onto the visible line, at the midpoint of its clipped
// segment so it stays reachable even when shifted far to the southeast.
function handle(line: Division): Point {
  const x0 = Math.max(32, (line.c - line.b * (height - 32)) / line.a)
  const x1 = Math.min(width - 32, (line.c - line.b * 32) / line.a)
  const x = (x0 + x1) / 2
  return {x, y: (line.c - line.a * x) / line.b}
}

function Labels({model, grips}: {model: Model; grips: Point[]}) {
  const local = model.scene === 3
  const view = model.viewport
  const official = model.scene === 2
  const labels = local ? [...model.selected.pair, ...model.selected.cities] : official ? [...names, '黑河', '腾冲'] : names
  return <>
    {labels.map(name => {
      const p = place(name)
      if (!within(p, view, 2.5)) return null
      const focus = name === '黑河' || name === '腾冲'
      const near = grips.some(q => Math.abs(p.x - q.x) < view.width * .112 && Math.abs(p.y - q.y) < view.height * .108)
      const changed = official && !focus && huOffset(p) * (huOffset(p) - model.shift) < 0
      if (!focus && near) return null
      const side = p.x > view.x + view.width * .8 ? 'west' : 'east'
      return <span className="hu-place" key={name} style={pin(p, view)} data-hu-city={name} data-label={side}
        data-focus={focus || undefined} data-crossed={changed || undefined}>
        <i/><span>{name}</span>
      </span>
    })}
  </>
}

function Zones({line, grips}: {line: Division; grips: Point[]}) {
  return <>{indices.map(index => {
    const aim = index ? 1 : -1
    const x = line.a * aim > 0 ? width - 48 : 57
    const y = line.b * aim >= 0 ? height - (x < 60 ? 77 : 28) : x < 60 ? 88 : 29
    if (distance(line, {x,y}) * aim < 28 || grips.some(p => gap(p,{x,y}) < 57)) return null
    return <span className={'hu-zone hu-tone-' + index} key={index}
      data-edge={x<60?'left':'right'} data-top={y<height/2}
      style={{left: pct(x / width), top: pct(y / height)}}>{line.names[index]}侧</span>
  })}</>
}

function DensityLegend({bare}: {bare: boolean}) {
  return bare ? <small className="hu-terrain-source">Natural Earth · 地形晕渲</small> :
    <div className="hu-legend" aria-label="人口密度图例">
      <span>人 / km²</span>
      <div>{legend.map(bin => <span key={bin.min}><i style={{background: bin.color}}/>{bin.min || '>0'}{bin.max === null && '+'}</span>)}</div>
    </div>
}

type Props = {model: Model; update: StoryProps['update']}
type Grab = {id: number; key: Index; offset: Point; start: Point; moved: boolean}

export default function DensityMap({model, update}: Props) {
  const {scene, layer, viewport: view, selectedLine, pair, line, shift} = model
  const local = scene === 3
  const official = scene === 2
  const points: Pair = local ? pair : line
  const grip = official ? handle(selectedLine) : null
  const grips = grip ? [grip] : points
  const leftGrips = grips.filter(p => p.x < view.x + view.width * .53)
  const topBusy = leftGrips.some(p => p.y < view.y + view.height * .25)
  const bottomBusy = leftGrips.some(p => p.y > view.y + view.height * .75)
  const sheet = useRef<HTMLDivElement>(null)
  const drag = useRef<Grab | null>(null)
  const [badRaster, setBadRaster] = useState(false)
  const [badDensity, setBadDensity] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [issue, setIssue] = useState('')
  const [target, setTarget] = useState<Index | null>(null)
  const [draft, setDraft] = useState<Point | 'start' | null>(null)
  const drawing = draft !== null
  const draftPoint = draft !== 'start' ? draft : null
  const [moving, setMoving] = useState(false)

  function cancel() {
    setIssue('')
    setTarget(null)
    setDraft(null)
  }

  function relative(e: {clientX: number; clientY: number}) {
    const box = sheet.current!.getBoundingClientRect()
    return {x: view.x + (e.clientX - box.left) * view.width / box.width,
      y: view.y + (e.clientY - box.top) * view.height / box.height}
  }
  function setShift(value: number) {
    update({shift: clamp(Math.round(value), offsetMin, offsetMax) || null, compare: null})
  }
  function commit(next: Pair) {
    if (local && !validBoxes(next, view)) {
      setIssue('请让两个框分开，避开海岸和样本边缘。')
      return
    }
    if (!local && !validLine(next)) {
      setIssue('两点太近了，再选一个远些的位置。')
      return
    }
    cancel()
    update(local ? {boxes: encode(next)} : {line: encode(next), shift: null, compare: null})
  }
  function tap(e: MouseEvent<HTMLDivElement>) {
    // A click fires after release, so starting a scroll over the map will
    // not move a selected point. Ignore clicks bubbling up from controls.
    if (e.target !== e.currentTarget || drag.current || (!drawing && target === null)) return
    const p = snap(relative(e), local, view)
    if (draftPoint) commit([draftPoint, p])
    else if (drawing) setDraft(p)
    else if (target !== null) commit(replace(points, target, p))
  }
  function begin(e: PointerEvent<HTMLButtonElement>, key: Index, p: Point) {
    if (e.button !== 0 || drag.current || !e.isPrimary || drawing) return
    const start = relative(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {id: e.pointerId, key, start, moved: false, offset: move(p, -start.x, -start.y)}
    setMoving(true)
    setIssue('')
  }
  function change(e: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current || e.pointerId !== current.id) return
    const mouse = relative(e)
    if (!current.moved && gap(mouse, current.start) < view.width / 150) return
    current.moved = true
    const p = move(mouse, current.offset.x, current.offset.y)
    if (official) setShift(huOffset(p))
    else commit(replace(points, current.key, snap(p, local, view)))
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current || current.id !== e.pointerId) return
    if (e.type === 'pointerup' && !current.moved && !official) setTarget(target === current.key ? null : current.key)
    drag.current = null
    setMoving(false)
  }
  function keys(e: KeyboardEvent<HTMLButtonElement>, key: Index) {
    const dir = arrows[e.key]
    if (!dir) {
      if (!official && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        setTarget(target === key ? null : key)
      }
      return
    }
    e.preventDefault()
    if (official) setShift(shift + (dir[0] + dir[1]) * (e.shiftKey ? 100 : 12))
    else {
      const step = (local ? 1 : 2) * (e.shiftKey ? 5 : 1)
      const p = move(points[key], dir[0] * step, dir[1] * step)
      commit(replace(points, key, snap(p, local, view)))
    }
  }
  const layerStyle = {
    left: pct(-view.x / view.width), top: pct(-view.y / view.height),
    width: pct(width / view.width), height: pct(height / view.height),
  }
  const action = drawing ? draftPoint ? '再点一下，确定第二点' : '在图上点下第一点'
    : target !== null ? '点图放置 ' + letter(target)
    : local ? '拖动方框，比较同样大的地方'
    : official ? '拖动圆点，平移分界线' : '拖动 A、B，改变线的位置'
  const undo = drawing || target !== null
  return <figure className="hu-atlas" aria-label="地形与人口密度对照" onKeyDown={e => {
    if (e.key === 'Escape') cancel()
  }}>
    <div className="hu-map-area">
    <div className="hu-sheet" ref={sheet} data-layer={layer} data-local={local || undefined} data-point={undo || undefined}
      data-busy={moving || undefined} onClick={tap} onPointerMove={change}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <img key={'land'+attempt} alt="" draggable={false} className="hu-terrain" src={relief} style={layerStyle} onError={() => setBadRaster(true)}/>
      <img key={'pop'+attempt} alt="" draggable={false} className="hu-pixels" src={overlay} style={layerStyle} onError={() => setBadDensity(true)}/>
      <svg className="hu-lines" viewBox={[view.x,view.y,view.width,view.height].join(' ')} aria-hidden="true">
        {official && !!shift && <MapStroke line={reference} view={view} secondary/>}
        {model.showGuess && <MapStroke line={divide(line)} view={view} secondary/>}
        {!drawing && (!local || model.selected.id === 'sichuan') && <MapStroke line={selectedLine} view={view} secondary={local}/>}
        {local && indices.map(key => <rect key={key} x={pair[key].x - 2.5} y={pair[key].y - 2.5} width={5} height={5}
          vectorEffect="non-scaling-stroke" className={'hu-window hu-tone-' + key}/>)}
      </svg>
      <Labels model={model} grips={grips}/>
      {!local && !drawing && <Zones line={selectedLine} grips={grips}/>}
      {draftPoint && <span className="hu-draft" style={pin(draftPoint, view)}>A</span>}
      {!drawing && !official && indices.map(key => {
        const p = points[key]
        const fixed = local && !gap(model.original[key], p)
        const style = local ? {...pin(p,view), width:pct(5/view.width), height:pct(5/view.height)} : pin(p,view)
        return <button type="button" key={key} className={'hu-grip hu-tone-' + key} style={style} aria-pressed={target === key}
          data-box={local ? p.y - view.y < view.height * .24 ? 'below' : 'above' : undefined}
          aria-label={(local ? '移动方框 ' : '移动端点 ') + letter(key)} aria-describedby="hu-instruction"
          onPointerDown={e => begin(e, key, p)} onKeyDown={e => keys(e, key)}><span>{letter(key)}{fixed && ' · '+model.selected.pair[key]}</span></button>
      })}
      {grip && <button type="button" className="hu-grip hu-translator" style={pin(grip, view)}
        aria-label="拖动平移分界线" aria-describedby="hu-instruction"
        onPointerDown={e => begin(e, 0, grip)} onKeyDown={e => keys(e, 0)}
        onClick={e => {if (!e.detail) document.getElementById('hu-shift')?.focus()}}><span><MoveHorizontal size={18}/></span></button>}
      {!local && !topBusy && !bottomBusy && <div className="hu-overlay-note">中国 · 2020</div>}
    </div>
      <div className="hu-layer" role="group" aria-label="对照图层" data-bottom={topBusy && !bottomBusy || undefined} data-right={topBusy && bottomBusy || undefined}>
        {Object.entries(layers).map(([id, label]) => <button type="button" key={id} aria-pressed={layer === id}
          onClick={() => update({layer: id === 'both' ? null : id})}>{label}</button>)}
      </div>
    </div>
    <figcaption>
      <DensityLegend bare={layer === 'land'}/>
      <div className="hu-instruction" id="hu-instruction"><span role="status">{issue || action}</span>
        <span className="hu-sr">可用方向键移动，按住 Shift 加快。</span>
        {!official && (undo ? <button onClick={cancel}><X size={14}/>取消</button>
          : local ? <button onClick={() => {cancel(); update({boxes:null})}} disabled={!model.changed}><RotateCcw size={14}/>复位</button>
          : <button onClick={e => {
            setIssue('')
            if (!e.detail) {
              sheet.current?.querySelector<HTMLButtonElement>('.hu-grip')?.focus()
              setTarget(0)
            } else setDraft('start')
          }}><PencilLine size={14}/>两点重画</button>)}
        {official && <span className="hu-compare-key">{shift || model.showGuess ? <><i/>{shift ? '胡焕庸线' : '你的线'}</> : <><Check size={13}/>胡焕庸线</>}</span>}
      </div>
    </figcaption>
    {(badRaster || badDensity) && <p role="alert">{badRaster ? '地形图未能加载。' : '人口图未能加载。'}格网统计仍可使用。
      <button className="hu-reset" onClick={() => {setBadRaster(false); setBadDensity(false); setAttempt(n => n + 1)}}>重新加载图层</button>
    </p>}
  </figure>
}
