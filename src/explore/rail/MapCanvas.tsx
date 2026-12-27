import {memo, useLayoutEffect, useRef} from 'react'
import {unpackJson} from '../../lib/packed-json'
import {people, places, size, windowAt, type Result} from './model'
import {detailCenters} from '../../../data/reading/explore/rail-sources.json'
import {drawNetwork, overview, readTracks, railPath, type Frame, type Track} from './tracks'
import terrain from '../population/relief.webp'
import density from '../population/density.png'

function image(url: string, width = 1904, height = 1472) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      if (img.naturalWidth === width && img.naturalHeight === height) resolve(img)
      else reject(new Error('底图尺寸不符'))
    }
    img.onerror = () => reject(new Error('底图未能加载'))
    img.src = url
  })
}

export async function loadTerrain(signal: AbortSignal) {
  const path = import.meta.env.BASE_URL + 'explore-data/rail/'
  const [ranges, detail] = await Promise.all([
    fetch(path + 'relief.bin', {signal}).then(r => {
      if (!r.ok) throw new Error('高程资料未能加载')
      return r.arrayBuffer()
    }),
    image(path + 'detail.webp', detailCenters.length * 240, 240)
  ])
  const values = new DataView(ranges)
  const terrain = new Int32Array(people.length).fill(-1)
  let offset = 0
  for (let i = 0; i < people.length; i++) {
    if (people[i] >= 0) {
      terrain[i] = values.getUint16(offset, true)
      offset += 2
    }
  }
  if (values.byteLength !== offset) throw new Error('高程资料版本不符')
  return {terrain, detail}
}
export type Terrain = Awaited<ReturnType<typeof loadTerrain>>

export async function loadLayers(signal: AbortSignal) {
  const [tracks, relief, population] = await Promise.all([
    fetch(railPath, {signal}).then(response => {
      if (!response.ok) throw new Error('无法读取高铁图层')
      return unpackJson(response)
    }).then(readTracks), image(terrain), image(density)
  ])
  return {tracks, relief, population}
}

export type Layers = Awaited<ReturnType<typeof loadLayers>>

type Props = {
  layers: Layers
  selected?: Track
  hidden: boolean
  layer: number
  index?: number
  result?: Result
  detail?: HTMLImageElement
}

function printLabels(ctx: CanvasRenderingContext2D, frame: Frame, size: number, index: number) {
  const small = size < 230
  ctx.font = '600 ' + (small ? 11 : 13) + 'px "PingFang SC",sans-serif'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const occupied: {x:number; y:number; w:number}[] = []
  // Actual gazetteer points, with priority given to the named centre.
  const labels = places.filter(p => p.x >= frame.x && p.x < frame.x + frame.w &&
    p.y >= frame.y && p.y < frame.y + frame.h)
  labels.sort((a, b) => Number(b.id === index) - Number(a.id === index))
  for (const p of labels) {
    const x = (p.x - frame.x) * size / frame.w
    const y = (p.y - frame.y) * size / frame.h
    const w = ctx.measureText(p.name).width + 7
    const left = x + w + 2 > size ? x - w : x
    if (left < 2 || left + w + 2 > size || y < 10 || y > size - 10) continue
    if (occupied.some(q => Math.abs(y - q.y) < 21 && left + w > q.x - 3 && left < q.x + q.w + 3)) continue
    occupied.push({x:left, w, y})
    ctx.beginPath()
    ctx.arc(x, y, small ? 2.7 : 3.4, 0, 2 * Math.PI)
    ctx.strokeStyle = '#fffdf4'
    ctx.lineWidth = 3.1
    ctx.fillStyle = '#152f2a'
    ctx.stroke()
    ctx.fill()
    const start = left === x ? x + 6 : left
    ctx.strokeText(p.name, start, y)
    ctx.fillText(p.name, start, y)
  }
}

function paintCells(ctx: CanvasRenderingContext2D, width: number, mask: number[], grid: boolean) {
  const unit = width / size
  for (let i = 0; i < mask.length; i++) {
    const x = i % size * unit, y = Math.floor(i / size) * unit
    const state = mask[i]
    if (state === -1) {
      ctx.fillStyle = '#f5d5db'
      ctx.fillRect(x, y, unit, unit)
      ctx.strokeStyle = '#9b3c64'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(x + 2, y + unit - 2)
      ctx.lineTo(x + unit - 2, y + 2)
      ctx.stroke()
    } else if (grid) {
      ctx.fillStyle = state ? '#89c9bd' : '#f0efe6'
      ctx.fillRect(x, y, unit, unit)
    } else if (state === 1) {
      ctx.fillStyle = '#fffef4'
      ctx.strokeStyle = '#175044'
      ctx.lineWidth = .95
      ctx.beginPath()
      ctx.arc(x + unit / 2, y + unit / 2, Math.max(1.25, unit / 11), 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  }
  if (!grid) return
  ctx.strokeStyle = '#42635566'
  ctx.lineWidth = .75
  ctx.beginPath()
  for (let i = 1; i < size; i++) {
    ctx.moveTo(i * unit, 0)
    ctx.lineTo(i * unit, width)
    ctx.moveTo(0, i * unit)
    ctx.lineTo(width, i * unit)
  }
  ctx.stroke()
}

function paint(canvas: HTMLCanvasElement, {layers, selected, hidden, layer, index, result, detail}: Props) {
  const frame = index === undefined ? overview : windowAt(index)
  const width = canvas.getBoundingClientRect().width
  if (!width) return
  const height = width * frame.h / frame.w
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(canvas.width / width, canvas.height / height)
  function background(img: HTMLImageElement) {
    ctx!.drawImage(img, frame.x * 4, frame.y * 4, frame.w * 4, frame.h * 4, 0, 0, width, height)
  }
  if (!result || layer !== 2) {
    ctx.imageSmoothingQuality = 'high'
    const slice = index === undefined ? -1 : detailCenters.indexOf(index)
    if (detail && slice >= 0 && layer === 1) {
      ctx.drawImage(detail, slice * 240, 0, 240, 240, 0, 0, width, height)
    } else background(layers.relief)
    if (layer === 0) {
      ctx.globalAlpha = .88
      ctx.imageSmoothingEnabled = !result
      background(layers.population)
      ctx.globalAlpha = 1
    }
  }
  if (result) paintCells(ctx, width, result.mask, layer === 2)
  drawNetwork(ctx, layers.tracks, frame, width, height, selected, hidden)
  if (index !== undefined && layer !== 2) printLabels(ctx, frame, width, index)
}

export default memo(function MapCanvas(props: Props) {
  const element = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = element.current!
    let width = 0
    const draw = () => {
      const nextWidth = canvas.getBoundingClientRect().width
      if (!nextWidth || width === nextWidth) return
      width = nextWidth
      paint(canvas, props)
    }
    draw()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', draw)
      return () => window.removeEventListener('resize', draw)
    }
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [props])
  return <canvas aria-hidden="true" ref={element} />
})
