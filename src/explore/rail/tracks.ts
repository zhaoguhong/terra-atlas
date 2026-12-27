/** Decoded paths are in units of one 12 km grid cell on the Albers map. */
export type Frame = {x: number; y: number; w: number; h: number}
export type Geometry = {
  tracks: [string, string, number[][], number[][]][]
  grid: {width: number; height: number; cellMeters: number}
  snapshot: string
}
export type Track = {id: string; name: string; path: Path2D; bounds: Frame; bands: number[][]}
export const railPath = import.meta.env.BASE_URL + 'explore-data/rail/tracks.json.gz'
export const blue = '#064874'
export const purple = '#94275e'
export const side = 12000
export const overview = {x:0, y:0, w:476, h:368}

function decode([id, name, paths, bands]: Geometry['tracks'][number]): Track {
  const path = new Path2D()
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const line of paths) {
    let x = 0, y = 0
    for (let i = 0; i < line.length; i += 2) {
      x += line[i]
      y += line[i + 1]
      if (!i) path.moveTo(x / side, y / side)
      else path.lineTo(x / side, y / side)
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
  }
  const bounds = {x:left / side, y:top / side, w:(right - left) / side, h:(bottom - top) / side}
  return {id, name, path, bounds, bands:bands.map(deltas => {
    let cell = 0
    return deltas.map(delta => cell += delta)
  })}
}

export function readTracks(geometry: Geometry) {
  const {grid, tracks} = geometry
  if (grid.width !== overview.w || grid.height !== overview.h || grid.cellMeters !== side ||
    geometry.snapshot !== '2026-11-30' || tracks.length !== 557) throw new Error('高铁图层版本不匹配')
  return tracks.map(decode)
}

const overlaps = (a: Frame, b: Frame) => a.x <= b.x + b.w && a.y <= b.y + b.h &&
  a.x + a.w >= b.x && a.y + a.h >= b.y

export function drawNetwork(ctx: CanvasRenderingContext2D, data: Geometry | Track[], frame: Frame,
  width: number, height: number, selected?: Track, hide = false) {
  const routes = Array.isArray(data) ? data : readTracks(data)
  const scale = width / frame.w
  const local = frame.w <= 20
  const lines = routes.filter(track => track !== selected && overlaps(track.bounds, frame))
  ctx.save()
  ctx.scale(scale, height / frame.h)
  ctx.translate(-frame.x, -frame.y)
  ctx.lineJoin = ctx.lineCap = 'round'
  const weight = local ? (width >= 230 ? 2.5 : 1.8) : Math.min(1.9, Math.max(1, scale))
  function stroke(color: string, size: number) {
    ctx.strokeStyle = color
    ctx.lineWidth = size / scale
    for (const track of lines) ctx.stroke(track.path)
  }
  stroke('#fffced', weight + (local ? 2 : 1.35))
  stroke(blue, weight)
  if (selected && !hide && overlaps(selected.bounds, frame)) {
    ctx.strokeStyle = '#fffced'
    ctx.lineWidth = (weight + (local ? 3 : 1.75)) / scale
    ctx.stroke(selected.path)
    ctx.strokeStyle = purple
    ctx.lineWidth = (weight + (local ? 1 : .7)) / scale
    ctx.stroke(selected.path)
  }
  ctx.restore()
}
