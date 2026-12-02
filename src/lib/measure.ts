export type Coordinate = [number, number]
const radians = Math.PI / 180
const earthRadiusKm = 6371.0088

export function greatCircleDistance(a: Coordinate, b: Coordinate): number {
  const latitude = (b[1] - a[1]) * radians, longitude = (b[0] - a[0]) * radians
  const h = Math.sin(latitude / 2) ** 2 + Math.cos(a[1] * radians) * Math.cos(b[1] * radians) * Math.sin(longitude / 2) ** 2
  return earthRadiusKm * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))))
}
export function routeDistance(points: Coordinate[]): number {
  return points.slice(1).reduce((distance, point, index) => distance + greatCircleDistance(points[index], point), 0)
}

/** Interpolate along the same shortest arc used for the displayed distance. */
export function greatCircleSampler(a: Coordinate, b: Coordinate) {
  const vector = ([lon, lat]: Coordinate) => [
    Math.cos(lat * radians) * Math.cos(lon * radians),
    Math.cos(lat * radians) * Math.sin(lon * radians),
    Math.sin(lat * radians),
  ]
  const start = vector(a), end = vector(b)
  const dot = Math.min(1, Math.max(-1, start.reduce((sum, v, i) => sum + v * end[i], 0)))
  const angle = greatCircleDistance(a, b) / earthRadiusKm
  let tangent = end.map((v, i) => v - dot * start[i])
  if (Math.hypot(...tangent) < 1e-12) {
    // Exactly antipodal endpoints have no unique shortest arc.
    const basis = Math.abs(start[2]) < .9 ? [0, 0, 1] : [1, 0, 0]
    tangent = basis.map((v, i) => v - basis.reduce((sum, w, j) => sum + w * start[j], 0) * start[i])
  }
  const length = Math.hypot(...tangent)
  return (fraction: number): Coordinate => {
    if (fraction <= 0) return a
    if (fraction >= 1 || angle === 0) return b
    const v = start.map((value, i) => value * Math.cos(angle * fraction) + tangent[i] / length * Math.sin(angle * fraction))
    return [Math.atan2(v[1], v[0]) / radians, Math.atan2(v[2], Math.hypot(v[0], v[1])) / radians]
  }
}

export function greatCircleRoute(points: Coordinate[]): Coordinate[][] {
  const lines: Coordinate[][] = []
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index]
    const pointAt = greatCircleSampler(a, b)
    const steps = Math.max(1, Math.ceil(greatCircleDistance(a, b) / earthRadiusKm / (.75 * radians)))
    let line: Coordinate[] = [a]
    for (let step = 1; step <= steps; step++) {
      const coordinate = pointAt(step / steps)
      // Split the antimeridian rather than drawing a line across the whole world.
      const previous = line[line.length - 1]
      if (Math.abs(coordinate[0] - previous[0]) > 180) {
        const unwrapped = coordinate[0] + (coordinate[0] < previous[0] ? 360 : -360)
        const edge = previous[0] > 0 ? 180 : -180
        const ratio = unwrapped === previous[0] ? 0 : (edge - previous[0]) / (unwrapped - previous[0])
        const latitude = previous[1] + (coordinate[1] - previous[1]) * ratio
        line.push([edge, latitude]); lines.push(line); line = [[-edge, latitude]]
      }
      line.push(coordinate)
    }
    lines.push(line)
  }
  return lines
}
