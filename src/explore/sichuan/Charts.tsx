import {useCallback, useRef, type PointerEvent} from 'react'
import {ArrowRight, SlidersHorizontal} from 'lucide-react'
import {cssPercent, navigate, point, useCanvas} from './interaction'
import {
  cellName, density, formatShare, groups, limits, move, number, order, position,
  type Cell, type Classification, type State, type Update
} from './model'

type Props = {state: State; update: Update}

// Plot each square as a separate column. No interpolation between rows.
export function RowProfile({state, update}: Props) {
  const {scale, mode, cell} = state
  const columns = scale.columns
  const start = cell.row * columns
  const cells = scale.cells.slice(start, start + columns)
  const active = useRef<number | null>(null)
  const reveal = mode !== 'terrain'
  function choose(event: PointerEvent<HTMLButtonElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width
    const next = cells[Math.max(0, Math.min(columns - 1, Math.floor(x * columns)))]
    if (next.id !== cell.id) update(position(next.base))
  }
  const shift = (dx:number, dy:number) => update(position(move(state, dx, dy)))
  return <section className="sc-row" aria-label="横看整行">
    <div className="sc-row-head">
      <strong>从西往东看这一行</strong><span>全长 900 千米 · 第 {cell.row + 1} 行</span>
    </div>
    <button className="sc-section" aria-label="沿这一行左右移动，方向键可换格"
      onKeyDown={event => navigate(event, shift)}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        active.current = event.pointerId
        event.currentTarget.setPointerCapture(event.pointerId)
        choose(event)
      }}
      onPointerMove={event => { if (event.pointerId === active.current) choose(event) }}
      onLostPointerCapture={() => {active.current = null}}>
      <span className="sc-elevation-row">
        {cells.map(c => <i key={c.id} data-current={cell === c} style={{height:cssPercent(c.mean / 5500)}}/>)}
      </span>
      {reveal && <span className="sc-settlement-row">
        {cells.map(c => <i key={c.id} data-current={cell === c} style={{height:cssPercent(Math.sqrt(c.density / 16000))}}/>)}
      </span>}
      <span className="sc-cross" style={{left:cssPercent(cell.column / columns), width:cssPercent(1 / columns)}}/>
    </button>
    <div className="sc-row-caption">
      <span>平均海拔 {number(cell.mean)} 米</span>
      {reveal && <span>人口密度 {density(cell.density)} 人/km²</span>}
    </div>
    <p>{reveal ? '上排画海拔，下排画密度。人口柱高按密度的平方根绘制。' : '每根柱子是一个方格的平均海拔。沿图横拖，可换到同一行的其他格子。'}</p>
  </section>
}

const plotX = (rise: number) => Math.sqrt(rise / 4500)
const plotY = (value: number) => 1 - Math.log1p(value) / Math.log1p(20000)
const dot = (cell: Cell) => ({left:cssPercent(plotX(cell.rise)), top:cssPercent(plotY(cell.density))})

type Comparison = Props & {classes: Classification}
function Scatter({state, update, classes}: Comparison) {
  const {cell, scale, chosen, rise, dense} = state
  const draw = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    for (const category of [2, 0, 1, 3]) {
      const match = chosen === null || category === chosen
      ctx.globalAlpha = match ? .77 : .08
      ctx.fillStyle = groups[category].color
      for (const c of classes.sets[category].matches) {
        ctx.beginPath()
        ctx.arc(w*plotX(c.rise), h*plotY(c.density), scale.side === 12 ? 1.55 : 2.4, 0, Math.PI*2)
        ctx.fill()
      }
    }
  }, [scale, chosen, classes])
  const ref = useCanvas(draw)
  return <div className="sc-scatter">
    <span className="sc-y-title">人口密度 · 人/km²</span>
    <button type="button" className="sc-scatter-field" aria-label="点选散点定位到地图"
      onKeyDown={event => navigate(event, (dx, dy) => update(position(move(state, dx, dy))))}
      onClick={event => {
        if (!event.detail) return update({zoom:state.zoom ? null : 3})
        const {x, y} = point(event)
        const bounds = event.currentTarget.getBoundingClientRect()
        let best: Cell | undefined, distance = Infinity
        for (const c of chosen === null ? scale.cells : classes.sets[chosen].matches) {
          const gap = Math.hypot((plotX(c.rise)-x)*bounds.width, (plotY(c.density)-y)*bounds.height)
          if (gap < distance) { best = c; distance = gap }
        }
        if (best) update(position(best.base))
      }}>
      <canvas ref={ref} aria-hidden="true"/>
      {[0,100,500,1500,3000].map(tick =>
        <span key={tick} className="sc-x-tick" style={{left:cssPercent(plotX(tick))}}>{tick}</span>)}
      {[0,10,100,1000,10000].map(tick =>
        <span key={tick} className="sc-y-tick" style={{top:cssPercent(plotY(tick))}}>{tick}</span>)}
      <span className="sc-cut-x" style={{left:cssPercent(plotX(rise))}}/>
      <span className="sc-cut-y" style={{top:cssPercent(plotY(dense))}}/>
      <span className="sc-spot" style={dot(cell)}/>
    </button>
    <span className="sc-x-title">格内高差 · 米</span>
  </div>
}

export function FindExceptions({state, classes, update}: Comparison) {
  const {scale, cell, chosen, dense, rise} = state
  const current = classes.type[cell.id]
  const target = chosen ?? 3
  const focus = classes.sets[target]
  const index = focus.matches.indexOf(cell)
  const pick = (step: number) => {
    const next = focus.matches[(index + step) % focus.matches.length]
    if (next) update({...position(next.base), group:target})
  }
  return <section className="sc-compare" aria-label="找地形和人口的反例">
    <p>一个点对应一个方格。越靠右，地势起伏越大。越靠上，人口越密。</p>
    <Scatter state={state} classes={classes} update={update}/>
    <div className="sc-categories" role="group" aria-label="在图上突出一类格子">
      {order.map(i => <button key={i} aria-pressed={chosen === i}
        onClick={() => update({group:chosen === i ? null : i})}>
        <i style={{backgroundColor:groups[i].color}}/>{groups[i].title}<b>{number(classes.sets[i].matches.length)}</b>
      </button>)}
    </div>
    <div className="sc-cutoffs">
      <label>
        <span><SlidersHorizontal size={14}/>高差分界 <strong>{rise} 米</strong></span>
        <input aria-label="高差分界" type="range" {...limits.rise} value={rise}
          onChange={event => update({rise:event.currentTarget.valueAsNumber})}/>
      </label>
      <label>
        <span>密度分界 <strong>{dense} 人/km²</strong></span>
        <input aria-label="密度分界" type="range" {...limits.dense} value={dense}
          onChange={event => update({dense:event.currentTarget.valueAsNumber})}/>
      </label>
    </div>
    <p className="sc-outcome" role="status">
      {groups[target].title}的方格有 <strong>{number(focus.matches.length)}</strong> 个，
      占样区面积 {formatShare(focus.matches.length, scale.cells.length)}，
      容纳 {formatShare(focus.people, classes.total)} 的人口。
    </p>
    <div className="sc-compare-actions">
      <button className="sc-primary" disabled={!focus.matches.length} onClick={() => pick(1)}>
        {focus.matches.length === 0 ? '没有匹配的方格' : index >= 0 ? '下一个同类格子' : '到图上看这一类'}<ArrowRight size={15}/>
      </button>
      <button onClick={() => update({rise:null, dense:null, group:null})}>重置分界</button>
    </div>
    <p className="sc-remark">圆圈标出{cellName(cell)}，属于“{groups[current].title}”。可点选散点定位。坐标间距经过压缩，分界值仅供比较。</p>
  </section>
}
