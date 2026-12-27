import sample from '../population/sample.json' with {type:'json'}
import cities from './cities.json' with {type:'json'}
import {side, type Frame, type Track} from './tracks'

export type Slot = 'a' | 'b'
export const slots: Slot[] = ['a', 'b']
export const layers = ['人口', '地形', '数格子']
export const radii = [12, 24, 36]
export const size = 15
export const totalCells = size * size
const half = (size - 1) / 2
const {width, height, km} = sample
export const area = totalCells * km * km
export const palette = sample.legend
export const people = new Int32Array(width * height).fill(-1)
for (const [index, ...numbers] of sample.runs) people.set(numbers, index)
for (const [index] of sample.partial) people[index] = -1

// A summed-area table distinguishes no population from incomplete coverage.
// Only positions with 225 complete cells are usable, including near the coast.
function eligible() {
  const stride = width + 1
  const sum = new Int32Array(stride * (height + 1))
  for (let y = 0; y < height; ++y) {
    for (let x = 0; x < width; ++x) {
      const i = y * stride + x
      sum[i + stride + 1] = sum[i + 1] + sum[i + stride] - sum[i] + (people[y * width + x] >= 0 ? 1 : 0)
    }
  }
  const result = new Uint8Array(width * height)
  for (let y = 0; y <= height - size; ++y) {
    for (let x = 0; x <= width - size; ++x) {
      const i = y * stride + x, last = i + stride * size
      const count = sum[last + size] - sum[last] - sum[i + size] + sum[i]
      if (count === totalCells) result[(y + half) * width + x + half] = 1
    }
  }
  return result
}

const valid = eligible()
export const center = (id: number) => ({x:id % width + .5, y:Math.floor(id / width) + .5})
export const cellAt = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < height
  ? Math.floor(y) * width + Math.floor(x) : -1
export const isValid = (id: number) => valid[id] === 1
export function windowAt(id: number): Frame {
  const {x, y} = center(id)
  return {x:x - size / 2, y:y - size / 2, w:size, h:size}
}

export const places = (cities as [string, number, number, number][]).map(([name, x, y]) => ({
  name, x:x/side, y:y/side, id:cellAt(x/side, y/side)
}))
export const options = places.filter(city => isValid(city.id)).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
export const names = new Map(options.map(city => [city.id, city.name]))
export const byName = (name: string) => options.find(city => city.name === name)!.id
export const nameAt = (id: number) => names.get(id) ?? '自选位置'

export function parse(params: URLSearchParams) {
  const position = (key: Slot, fallback: string) => {
    const id = Number(params.get(key))
    return isValid(id) ? id : byName(fallback)
  }
  const radius = Number(params.get('km'))
  const layer = Number(params.get('layer'))
  return {
    a:position('a', '郑州'), b:position('b', '张掖'),
    km:radii.includes(radius) ? radius : 24,
    layer:Number.isInteger(layer) && layers[layer] ? layer : 0,
    route:params.get('route'), hidden:params.get('hide') === '1'
  }
}

export function indexByCell(network: Track[], radius: number) {
  const lookup = new Map<number, Track[]>()
  for (const track of network) {
    for (let i = 0; i < radius / km; i++) {
      for (const id of track.bands[i]) {
        const tracks = lookup.get(id)
        if (tracks) tracks.push(track)
        else lookup.set(id, [track])
      }
    }
  }
  return lookup
}

export function cellsFor(site: number, lookup: Map<number, Track[]>) {
  const start = site - half * (width + 1)
  return Array.from({length:totalCells}, (_, i) => {
    const id = start + (i % size) + Math.floor(i / size) * width
    return {id, n:people[id], tracks:lookup.get(id) || []}
  })
}

export type Cells = ReturnType<typeof cellsFor>

// Offer nearby features only. Put those with the most unshared cells first.
export function candidates(a: Cells, b: Cells) {
  const tally = new Map<Track, number>()
  for (const {tracks} of [...a, ...b]) {
    for (const track of tracks) tally.set(track, (tally.get(track) ?? 0) + (tracks.length === 1 ? 1 : 0))
  }
  const result = Array.from(tally.keys()).sort((a, b) => tally.get(b)! - tally.get(a)!)
  const seen = new Set<string>()
  const duplicate = new Set<string>()
  for (const {name} of result) {
    if (seen.has(name)) duplicate.add(name)
    seen.add(name)
  }
  return result.map(track => ({
    track, label:track.name + (duplicate.has(track.name) ? ' · ' + track.id.slice(-6) : '')
  }))
}

export function measure(cells: Cells, hidden?: Track) {
  let total = 0, near = 0, count = 0, lost = 0, removed = 0
  const mask = cells.map(({n, tracks}) => {
    total += n
    if (!tracks.length) return 0
    if (tracks.length === 1 && tracks[0] === hidden) {
      lost++
      removed += n
      return -1
    }
    count++
    near += n
    return 1
  })
  return {mask, total, near, count, lost, removed}
}

export type Result = ReturnType<typeof measure>
export const share = (n: number, total: number) => {
  if (!total) return '—'
  if (n > 0 && 100 * n / total < .05) return '<0.1%'
  if (n < total && 100 * n / total >= 99.95) return '>99.9%'
  return (100 * n / total).toFixed(1) + '%'
}

// Invert the exact WGS84 Albers projection used by the two raster layers.
// The geographic centre links back to the full map, even for an unnamed site.
const rad = Math.PI / 180, axis = 6378137, eccentricity2 = .0066943799901413165
const e = Math.sqrt(eccentricity2)
function q(angle: number) {
  const s = Math.sin(angle)
  return (1 - eccentricity2) * (s / (1 - eccentricity2 * s * s) + Math.atanh(e * s) / e)
}
const m2 = (angle: number) => Math.cos(angle) ** 2 / (1 - eccentricity2 * Math.sin(angle) ** 2)
const north = 47 * rad, south = 25 * rad
const n = (m2(south) - m2(north)) / (q(north) - q(south))
const c = m2(south) + n * q(south)
const rho = axis * Math.sqrt(c - n * q(35 * rad)) / n

export function coordinates(id: number) {
  const p = center(id)
  const x = p.x * side - 3060000, y = rho - 2376000 + p.y * side
  const target = (c - (Math.hypot(x, y) * n / axis) ** 2) / n
  let lo = 0, hi = Math.PI / 2
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2
    if (q(mid) < target) lo = mid
    else hi = mid
  }
  return {lng:(105 + Math.atan2(x, y) / n / rad).toFixed(3), lat:(lo / rad).toFixed(3)}
}
