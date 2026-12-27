import {useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode} from 'react'
import {Move} from 'lucide-react'
import {cellAt, center, isValid, nameAt, size, slots, type Slot} from './model'
import {overview, type Track} from './tracks'
import MapCanvas, {type Layers} from './MapCanvas'

export type Preview = {slot: Slot; id: number}
type Props = {
  children: ReactNode
  layers: Layers
  selected?: Track
  hidden: boolean
  layer: number
  sites: Record<Slot, number>
  change: (slot: Slot, id: number) => void
  preview: (value: Preview | null) => void
}
type Drag = {id: number; slot: Slot; x: number; y: number; position: number; next: number}

const help = '点选地图或拖动字母。方向键可逐格移动。'
const outside = '这里放不下 225 个完整格，请往内陆移一点。'
export const directions: Record<string, [number, number]> = {
  ArrowUp:[0, -1], ArrowLeft:[-1, 0], ArrowDown:[0, 1], ArrowRight:[1, 0]
}

export default function Overview({layers, layer, selected, hidden, sites, change, preview, children}: Props) {
  const sheet = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [active, setActive] = useState<Slot>('a')
  const [error, setError] = useState(false)
  const [upward, setUpward] = useState<boolean | null>(null)
  useEffect(() => { setError(false) }, [sites.a, sites.b])
  const positions = {a:center(sites.a), b:center(sites.b)}
  const valid = (id: number) => {
    setError(!isValid(id))
    return isValid(id)
  }
  function begin(event: PointerEvent<HTMLButtonElement>, slot: Slot) {
    if (event.button !== 0 || !event.isPrimary) return
    setActive(slot)
    setUpward(positions.a.y <= positions.b.y)
    setError(false)
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {slot, x:event.clientX, y:event.clientY, position:sites[slot], id:event.pointerId, next:sites[slot]}
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    const bounds = sheet.current!.getBoundingClientRect()
    const start = center(current.position)
    const x = start.x + (event.clientX - current.x) * overview.w / bounds.width
    const y = start.y + (event.clientY - current.y) * overview.h / bounds.height
    const id = cellAt(x, y)
    if (valid(id) && id !== current.next) {
      current.next = id
      preview({slot:current.slot, id})
    }
  }
  function end(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    drag.current = null
    setUpward(null)
    if (commit && current.next !== current.position) change(current.slot, current.next)
    preview(null)
  }
  function key(event: KeyboardEvent<HTMLButtonElement>, slot: Slot) {
    const delta = directions[event.key]
    if (!delta) return
    event.preventDefault()
    const step = event.shiftKey ? 5 : 1
    const p = positions[slot]
    const next = cellAt(p.x + step * delta[0], p.y + step * delta[1])
    if (valid(next)) change(slot, next)
  }
  return <aside className="rr-overview" aria-label="全国高铁图线">
    <div className="rr-choose">
      <span><Move size={15}/>移动方框</span>
      {slots.map(slot => <button type="button" key={slot} aria-pressed={active === slot}
        onClick={() => { setActive(slot); setError(false) }}>
        {slot.toUpperCase()} · {nameAt(sites[slot])}
      </button>)}
    </div>
    <div className="rr-overview-map" ref={sheet}>
      <button type="button" className="rr-background" tabIndex={-1} aria-label={'点选 ' + active.toUpperCase() + ' 框位置'}
        onClick={event => {
          const rect = event.currentTarget.getBoundingClientRect()
          const next = cellAt((event.clientX - rect.left) * overview.w / rect.width,
            (event.clientY - rect.top) * overview.h / rect.height)
          if (valid(next)) change(active, next)
        }}>
        <MapCanvas layers={layers} layer={layer} selected={selected} hidden={hidden}/>
      </button>
      {slots.map(slot => {
        const {x, y} = positions[slot]
        const up = (upward ?? (positions.a.y <= positions.b.y)) === (slot === 'a')
        const side = (up && y < 78) || (!up && y > 290) ? (x < overview.w / 2 ? 'right' : 'left') : undefined
        return <div className="rr-box" key={slot} data-slot={slot} data-active={active === slot} style={{
          left:x * 100 / overview.w + '%', top:y * 100 / overview.h + '%',
          width:size * 100 / overview.w + '%', height:size * 100 / overview.h + '%'
        }}>
          <button type="button" className="rr-handle" data-up={up} data-side={side} aria-label={'移动 ' + slot.toUpperCase() + ' 框'}
            onPointerDown={event => begin(event, slot)} onPointerMove={move} onPointerUp={event => end(event, true)}
            onPointerCancel={event => end(event, false)} onLostPointerCapture={event => end(event, false)}
            onFocus={() => setActive(slot)} onKeyDown={event => key(event, slot)} onClick={() => setActive(slot)}>
            <span>{slot.toUpperCase()}</span>
          </button>
        </div>
      })}
    </div>
    <p className="rr-help" role="status" data-error={error}>{error ? outside : help}</p>
    <p className="rr-credit">为保证面积相同，只能选择 225 格都完整的位置。</p>
    {children}
  </aside>
}
