import geo from '../../../data/reading/explore/qinling-geo.json'
import route from '../../data/qinling-route.json'

const {width, height, margin, radius, stepKm} = geo.model
const {samples} = route
let cached: Promise<Uint16Array> | undefined

/** Sub-kilometre detail would be misleading here. The centre row is the
 * existing 201-sample route, crossed by a real grid at the same interval. */
export function readRelief() {
  cached ??= fetch(import.meta.env.BASE_URL + 'explore-data/qinling/relief.u16')
    .then(async response => {
      if (!response.ok) throw new Error('Missing terrain model')
      const bytes = new DataView(await response.arrayBuffer())
      if (bytes.byteLength !== width * height * 2) throw new Error('Invalid terrain model')
      const values = Uint16Array.from({length: width * height}, (_, i) => bytes.getUint16(i * 2, true))
      if (samples.some((p, i) => values[width * radius + margin + i] !== p.elevation)) {
        throw new Error('This model belongs to a different route')
      }
      return values
    })
    .catch(error => { cached = undefined; throw error })
  return cached
}

export const sceneW = 1000
export const sceneH = 500
const scale = 3.5
export const profileStart = ((sceneW - scale * (width - 1)) / 2 + margin * scale) * 100 / sceneW
const mag = 18
const cos = Math.cos, sin = Math.sin

/** Orthographic projection, looking south-east with Xi'an on the left.
 * Camera elevation is measured up from the horizon. Retain the real
 * horizontal distances; exaggerate height in both tilted views by 18x. */
export function cameraFor(mode: number) {
  const angle = [90, 41, 31][mode] * Math.PI / 180
  const top = mode === 2
  const dx = scale, dy = scale * sin(angle), dz = scale * cos(angle) * mag / (1000 * stepKm)
  const bottom = [484, 448, 336][mode]
  const depth = top ? radius : height - 1
  const originX = (sceneW - dx * (width - 1)) / 2
  const originY = bottom - depth * dy
  function point(x: number, y: number, altitude: number) {
    return {x: originX + dx * x, y: originY + y * dy - dz * altitude}
  }
  function samplePoint(i: number) {
    return point(i + margin, radius, samples[i].elevation)
  }
  return {point, samplePoint, depth, dx, dy, dz, originX, originY, bottom}
}

export function alongGrid(values: Uint16Array, x: number, y: number) {
  const x0 = Math.floor(x), y0 = Math.floor(y)
  const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1)
  const a = x - x0, b = y - y0
  return ((1 - a) * values[x0 + y0 * width] + a * values[x1 + y0 * width]) * (1 - b)
    + ((1 - a) * values[x0 + y1 * width] + a * values[x1 + y1 * width]) * b
}

const colors = [
  [0, 207, 201, 144], [440, 221, 209, 154], [580, 188, 190, 126],
  [950, 126, 163, 115], [1500, 70, 127, 100], [2100, 79, 127, 111],
  [2700, 181, 165, 123], [3400, 222, 211, 172], [4000, 241, 238, 215]
]

/** Use the terrain normal to illuminate each vertex. A soft aerial tint at
 * the back makes neighbouring ranges readable without synthetic contours. */
function vertexColors(values: Uint16Array, mode: number) {
  const light = new Uint8ClampedArray(values.length * 3)
  for (let i = 0; i < values.length; i++) {
    const x = i % width, y = Math.floor(i / width)
    const elevation = values[i]
    const dx = (values[x < width - 1 ? i + 1 : i] - values[x > 0 ? i - 1 : i]) / 700
    const dy = (values[y < height - 1 ? i + width : i] - values[y > 0 ? i - width : i]) / 700
    const shade = Math.max(.19, (.71 + dx * .60 + dy * .37) / Math.sqrt(1 + dx*dx + dy*dy))
    let k = 1
    while (k < colors.length - 1 && elevation > colors[k][0]) k++
    const lo = colors[k - 1], hi = colors[k]
    const t = (elevation - lo[0]) / (hi[0] - lo[0])
    const haze = mode === 0 ? 0 : .44 * (1 - y / height) ** 3
    for (let c = 0; c < 3; c++) {
      const base = lo[c + 1] * (1 - t) + hi[c + 1] * t
      const value = base * (.13 + 1.13 * shade) + (1 - shade) * [0, 18, 34][c] + Math.max(0, shade - .72) * 82
      light[3 * i + c] = (1 - haze) * value + haze * [218, 236, 228][c]
    }
  }
  return light
}

/** For an orthographic camera moving about one axis, projected mesh columns
 * stay vertical. Draw the visible surface back-to-front once per camera
 * change. Slider movement only changes the SVG overlay, never this raster. */
export function paintRelief(canvas: HTMLCanvasElement, values: Uint16Array, mode: number) {
  const context = canvas.getContext('2d')
  if (!context) return false
  const {depth, dx, dy, dz, originX, originY, bottom} = cameraFor(mode)
  const light = vertexColors(values, mode)
  const zoom = canvas.width / sceneW
  const image = context.createImageData(canvas.width, canvas.height)
  const pixels = image.data
  const last = Math.floor((originX + (width - 1) * dx) * zoom)
  for (let col = Math.ceil(originX * zoom); col <= last; col++) {
    const x = (col / zoom - originX) / dx
    const base = Math.min(Math.floor(x), width - 2), f = x - base
    let previous = -1, pr = 0, pg = 0, pb = 0
    for (let row = 0; row <= depth; row++) {
      const i = row * width + base
      const altitude = values[i] * (1 - f) + values[i + 1] * f
      const screen = (originY + dy * row - altitude * dz) * zoom
      const r = light[i * 3] * (1 - f) + light[i * 3 + 3] * f
      const g = light[i * 3 + 1] * (1 - f) + light[i * 3 + 4] * f
      const b = light[i * 3 + 2] * (1 - f) + light[i * 3 + 5] * f
      if (row && screen > previous) {
        for (let y = Math.max(0, Math.ceil(previous)); y < screen; y++) {
          const k = 4 * (y * canvas.width + col)
          const weight = (y - previous) / (screen - previous)
          pixels[k] = pr + (r - pr) * weight
          pixels[k + 1] = pg + (g - pg) * weight
          pixels[k + 2] = pb + (b - pb) * weight
          pixels[k + 3] = 255
        }
      }
      previous = screen
      pr = r; pg = g; pb = b
    }
    if (mode === 0) continue
    const floor = (bottom + (mode === 2 ? 63 : 13)) * zoom
    for (let y = Math.ceil(previous); y < floor; y++) {
      const depthFactor = Math.min(1, (floor - y) / (105 * zoom))
      const k = 4 * (y * canvas.width + col)
      pixels[k] = 38 + depthFactor * 33
      pixels[k + 1] = 66 + depthFactor * 41
      pixels[k + 2] = 60 + depthFactor * 27
      pixels[k + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  return true
}
