import type {Knowledge} from '../types'
import type {Bounds} from './geo'
import {distanceKm} from './learning.ts'

/** Bounds may cross the antimeridian or use MapLibre's unwrapped longitudes. */
export function coordinatesInBounds(point:[number,number],bounds:[number,number,number,number]):boolean {
  const [west,south,east,north]=bounds
  if(point[1]<south||point[1]>north)return false
  const span=east-west
  if(Math.abs(span)>=360)return true
  const width=((span%360)+360)%360
  const offset=(((point[0]-west)%360)+360)%360
  return offset<=width
}

/** Keep related places together, and offer different kinds of features at a
 * comparable priority. A view filter uses reference positions, never polygons. */
export function rankDiscoveries(
  candidates: Knowledge[], selected: Knowledge | undefined, center: [number, number],
  bounds: Bounds | null, visibleOnly: boolean,
): Knowledge[] {
  const related = new Set(selected?.relatedIds)
  const ranked = candidates.flatMap(card => {
    if (card.id === selected?.id) return []
    const visible = card.mapRole!=='concept' && !!bounds && coordinatesInBounds(card.coordinates, bounds)
    if (visibleOnly && !visible) return []
    return [{card, priority: (related.has(card.id) ? 0 : 2) + (visible ? 0 : 1),
      distance: distanceKm(card.coordinates, center)}]
  }).sort((a,b) => a.priority - b.priority || a.distance - b.distance)
  const ordered: Knowledge[] = []
  for (const priority of new Set(ranked.map(item => item.priority))) {
    const group = ranked.filter(item => item.priority === priority)
    const used = new Set<Knowledge['category']>()
    const remainder: Knowledge[] = []
    for (const {card} of group) {
      if (used.size >= 3 || used.has(card.category)) remainder.push(card)
      else { used.add(card.category); ordered.push(card) }
    }
    ordered.push(...remainder)
  }
  return ordered
}

export function discoveryPage(ranked: Knowledge[], batch: number, count = 3) {
  if (!ranked.length) return []
  const start = (batch * 3) % ranked.length
  return [...ranked.slice(start), ...ranked.slice(0, start)].slice(0, count)
}
