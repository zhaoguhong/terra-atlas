export const side = 160
export const thickness = 8
export const end = side - thickness
export const middle = end / 2
export type Direction = 'north' | 'east'
export type Layer = 'both' | 'terrain' | 'built'
export type Surface = {z:Int16Array; built:Uint8Array; min:number; max:number}
export type River = {name:string; way:number; paths:number[][]}
export type Rivers = Record<string,River[]>
const size = side * side

export function decodePair(buffer:ArrayBuffer, pair:number) {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  if (view.getUint32(0) !== 0x43533031 || bytes[4] !== pair) throw new Error('城市图版本不符')
  let offset = 5
  function readCity():Surface {
    const built = bytes.subarray(offset, offset+size)
    offset += size
    const z = new Int16Array(size)
    let previous = 0, min = Infinity, max = -Infinity
    for (let i = 0; i < size; i++) {
      const byte = view.getUint8(offset++)
      const m = byte === 255 ? view.getInt16(offset, true) : previous+byte-127
      if (byte === 255) offset += 2
      if (m < -100 || m > 4000) throw new Error('高程超出范围')
      z[i] = previous = m
      if (m < min) min = m
      if (m > max) max = m
    }
    return {z, built, min, max}
  }
  const cities = [readCity(), readCity()]
  if (offset !== buffer.byteLength) throw new Error('城市图数据长度不符')
  return cities
}

const index = (direction:Direction, along:number, across:number) =>
  direction === 'north' ? along*side+across : across*side+along

export function band(surface:Surface, direction:Direction, start:number) {
  const elevation = [], fraction = []
  let count = 0
  for (let i = 0; i < side; i++) {
    let height = 0, part = 0
    for (let j = start; j < start+thickness; j++) {
      const k = index(direction, i, j)
      part += surface.built[k]
      height += surface.z[k]
    }
    elevation.push(height/thickness)
    fraction.push(part/(255*thickness))
    count += part
  }
  return {elevation, fraction, cover:count/(side*thickness*255)}
}

export type Slice = ReturnType<typeof band>

export const intervals = side/4
export function interval(slice:Slice, at:number) {
  const mean = (values:number[]) => values.slice(at*4, at*4+4).reduce((a,b) => a+b,0)/4
  return {altitude:Math.round(mean(slice.elevation)), cover:mean(slice.fraction)}
}

// One running sum over the 160 lines yields all 153 possible bands.
export function densest(surface:Surface, direction:Direction) {
  const lines = new Int32Array(side)
  let current = 0, best = -1, start = 0
  for (let i = 0; i < side; i++) {
    for (let j = 0; j < side; j++) lines[i] += surface.built[index(direction, j, i)]
    current += lines[i] - (i < thickness ? 0 : lines[i-thickness])
    if (i >= thickness-1 && current > best) {
      start = i+1-thickness
      best = current
    }
  }
  return start
}

export const coverage = (fraction:number) =>
  fraction > 0 && fraction < .0005 ? '<0.1%' : (fraction*100).toFixed(1)+'%'

export function offsetText(start:number, direction:Direction) {
  if (start === middle) return '穿过图心'
  const negative = start < middle
  const label = direction === 'north' ? negative ? '西' : '东' : negative ? '北' : '南'
  return '图心以'+label+' '+Math.abs(start-middle)/4+' 千米'
}

// Warm buildings over terrain shaded with light from the upper left.
// Use the same colour breaks per metre above each city's reference height.
const colours = [[156,199,177],[203,220,175],[227,219,175],[204,167,137],[179,147,122]]
export function renderMap(ctx:CanvasRenderingContext2D, surface:Surface, layer:Layer) {
  const {z,built,min} = surface
  const image = ctx.createImageData(side, side)
  const ink = [156,37,27], paper = [247,242,220]
  for (let i = 0; i < size; i++) {
    const col = i%side
    const left = col > 0 ? z[i-1] : z[i]
    const right = col+1 < side ? z[i+1] : z[i]
    const up = i >= side ? z[i-side] : z[i]
    const down = i+side < size ? z[i+side] : z[i]
    const light = 1 + .34*Math.tanh((right-left+down-up)/140)
    const h = Math.min((z[i]-min)/150, 4)
    const k = Math.min(3, Math.floor(h))
    const strength = layer === 'terrain' ? 0 : Math.min(.98, Math.sqrt(built[i]/255)*1.29)
    for (let c = 0; c < 3; c++) {
      const ground = layer === 'built' ? paper[c] :
        light*(colours[k][c]*(1-(h-k))+colours[k+1][c]*(h-k))
      image.data[4*i+c] = ground*(1-strength)+ink[c]*strength
    }
    image.data[4*i+3] = 255
  }
  ctx.putImageData(image, 0, 0)
}
