import sample from './sample.json' with {type:'json'}

export type Point = {x: number; y: number}
export type Pair = [Point, Point]
export type Division = {a: number; b: number; c: number; names: [string, string]}
export type Split = {area: number; people: number}
export const {width, height, km, legend} = sample
export const land = km * km
export const total: Split = {area: 0, people: 0}
export const place = (name: string): Point => {
  const [x, y] = sample.places[name as keyof typeof sample.places]
  return {x, y}
}
export const hu: Pair = [place('腾冲'), place('黑河')]
export const starter: Pair = [{x: 156, y: 217}, {x: 362, y: 74}]
export const frame = {x: 0, y: 0, width, height}
export type Frame = typeof frame
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export const gap = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
export const move = (p: Point, dx: number, dy: number): Point => ({x: p.x + dx, y: p.y + dy})
export const encode = (pair: Pair) => pair.flatMap(({x, y}) => [x, y]).join('_')

/** A line/box link contains only projected local coordinates. */
export function pairFrom(input: string | null): Pair | null {
  const parts = input?.split('_')
  if (parts?.length !== 4 || !parts.every(n => /^\d{1,3}(\.\d{1,2})?$/.test(n))) return null
  const [x, y, u, v] = parts.map(Number)
  return Math.max(x, u) <= width && Math.max(y, v) <= height ? [{x, y}, {x: u, y: v}] : null
}

// Each run stores its first cell ID followed by one value per *included*
// square. An in-sample estimated zero must remain distinct from no coverage.
const people = new Uint32Array(width * height)
const areas = new Float64Array(width * height)
const indices = new Uint32Array(sample.runs.reduce((count, run) => count + run.length - 1, 0))
let n = 0
for (const run of sample.runs) {
  for (let i = 1; i < run.length; i++) {
    const index = run[0] + i - 1
    indices[n++] = index
    people[index] = run[i]
    areas[index] = land
  }
}
for (const [index, area] of sample.partial) areas[index] = area
for (const index of indices) {
  total.people += people[index]
  total.area += areas[index]
}

/** Unit normal in display coordinates, where y increases downwards. */
export function divide([p, q]: Pair): Division {
  const length = gap(p, q)
  if (length === 0) throw new Error('请选两个不同的位置。')
  const dx = (p.y - q.y) / length
  const dy = (q.x - p.x) / length
  // Prefer a positive x normal except near horizontal strokes. Reverse
  // endpoint order must not swap the colours or labels.
  const horizontal = Math.abs(dx) < Math.sin(Math.PI / 8)
  const sign = (horizontal ? dy : dx) < 0 ? -1 : 1
  const a = dx * sign
  const b = dy * sign
  const names: Division['names'] = horizontal ? ['北', '南']
    : Math.abs(b) < Math.sin(Math.PI / 8) ? ['西', '东']
    : b >= 0 ? ['西北', '东南'] : ['西南', '东北']
  return {a, b, c: a * p.x + b * p.y, names}
}
export const reference = divide(hu)
export const translateLine = (d: number): Division => ({...reference, c: reference.c + d / km})
export const distance = ({a, b, c}: Division, p: Point) => p.x * a + p.y * b - c
export const huOffset = (p: Point) => km * distance(reference, p)

/** The positive side is southeast when tracing Heihe–Tengchong. */
export function measure({a, b, c}: Division): Split {
  let area = 0
  let count = 0
  for (let i = 0; i < indices.length; i++) {
    const index = indices[i]
    const d = (index % width + .5) * a + (Math.floor(index / width) + .5) * b
    // Include exact ties on this side. The tiny margin avoids a flip from
    // rounding the unit normal when the same line is drawn in reverse.
    if (d >= c - 1e-10) {
      count += people[index]
      area += areas[index]
    }
  }
  return {area, people: count}
}
export const remainder = (result: Split): Split => ({
  area: total.area - result.area,
  people: total.people - result.people,
})
export const density = (result: Split) => result.area > 0 ? result.people / result.area : null
export const offsetMin = -1200
export const offsetMax = 1500

// The two presets are solved with the same inclusion rule as the slider.
// Find the nearest split in whole projected kilometres, including jumps.
export function half(key: keyof Split) {
  const delta = (d: number) => measure(translateLine(d))[key] - total[key] / 2
  let low = offsetMin, high = offsetMax
  while (high - low > 1) {
    const mid = Math.floor((high + low) / 2)
    if (delta(mid) > 0) low = mid
    else high = mid
  }
  return Math.abs(delta(low)) < Math.abs(delta(high)) ? low : high
}

/** Stroke segment crossing the whole viewport, including the two margins. */
export function segment(line: Division, box: Frame): Pair {
  const {a, b} = line
  const mid = {x: box.x + box.width / 2, y: box.y + box.height / 2}
  const shift = distance(line, mid)
  const foot = move(mid, -a * shift, -b * shift)
  const d = Math.hypot(box.width, box.height)
  return [move(foot, -b * d, a * d), move(foot, b * d, -a * d)]
}

/** A local comparison is always exactly 25 full squares. Never extrapolate
 * a coastal fragment to cover a missing part of the comparison window. */
export const centre = (p: Point) => ({x: Math.floor(p.x) + .5, y: Math.floor(p.y) + .5})
export const focusPair = (names: string[]): Pair => [centre(place(names[0])), centre(place(names[1]))]
export function zoom(pair: Pair): Frame {
  const [p, q] = pair
  const w = Math.max(54, Math.abs(p.x - q.x) + 26, (Math.abs(p.y - q.y) + 21) * width / height)
  const h = w * height / width
  return {x: (p.x + q.x - w) / 2, y: (p.y + q.y - h) / 2, width: w, height: h}
}
export function windowDensity(p: Point) {
  let population = 0
  const {x, y} = centre(p)
  for (let row = y - 2.5; row <= y + 1.5; row++) {
    for (let col = x - 2.5; col <= x + 1.5; col++) {
      const i = row * width + col
      if (col < 0 || col >= width || areas[i] !== land) return null
      population += people[i]
    }
  }
  return population / (land * 25)
}
export function within(p: Point, box: Frame, pad: number) {
  return p.x >= box.x + pad && p.x <= box.x + box.width - pad &&
    p.y >= box.y + pad && p.y <= box.y + box.height - pad
}
