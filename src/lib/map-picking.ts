import type {Map as GLMap, MapGeoJSONFeature, Point} from 'maplibre-gl'
import type {createTransportMap} from './transport-map'

const pickLayers = [
  'relation-member-labels', 'relation-member-hit', 'relations-area', 'relations-line',
  'relations-reference', 'relations-dot', 'relations-symbols', 'city-hit', 'city-labels',
  'city-dots', 'plate-hit', 'basin-fill', 'place-dots', 'place-labels', 'place-hit',
  'river-hit', 'lake-fill', 'province-fill', 'language-dots', 'language-labels',
  'language-area-fill', 'country-hit', 'religion-fill', 'language-overview-fill', 'climate-fill',
]

// MapLibre orders features by style and tile, not by proximity. Match the
// rendered copy under the pointer, including just across the antimeridian.
function closestPoint(map: GLMap, hits: MapGeoJSONFeature[], pointer: Point, longitude: number, layers: string[]) {
  let closest: MapGeoJSONFeature | undefined
  let distance = Infinity
  for (const feature of hits) {
    if (!layers.includes(feature.layer.id) || feature.geometry.type !== 'Point') continue
    const [lng, lat] = feature.geometry.coordinates
    const projected = map.project([lng + 360 * Math.round((longitude - lng) / 360), lat])
    const squared = (projected.x - pointer.x) ** 2 + (projected.y - pointer.y) ** 2
    if (squared < distance) {
      closest = feature
      distance = squared
    }
  }
  return closest
}

/** A tooltip and a click at the same pixel must identify the same object. */
export function pickMapFeature(
  map: GLMap, pointer: Point, longitude: number,
  transport?: ReturnType<typeof createTransportMap>, embedded = false,
) {
  const hits = map.queryRenderedFeatures(pointer, {layers: pickLayers})
    .filter(hit => map.getLayoutProperty(hit.layer.id, 'visibility') !== 'none')
  const layer = (name: string) => hits.find(hit => hit.layer.id === name)
  const member = closestPoint(map, hits, pointer, longitude, ['relations-dot', 'relations-symbols'])
    ?? layer('relation-member-labels')
  const relation = hits.find(hit => hit.source === 'relations')
  if (member || embedded) return member ?? relation ?? layer('relation-member-hit')

  // Transparent touch targets are a fallback. They must not steal another
  // visible dot or label, especially in a group of closely spaced peaks.
  const direct = closestPoint(map, hits, pointer, longitude, ['place-dots', 'city-dots', 'language-dots'])
    ?? hits.find(hit => ['place-labels', 'city-labels', 'language-labels'].includes(hit.layer.id))
  if (direct) return direct
  const route = transport?.pick(pointer, longitude, matchMedia('(pointer:coarse)').matches ? 11 : 5)
  const country = layer('country-hit')
  const hasCountryColor = layer('language-overview-fill') || layer('religion-fill')?.properties.eligible
  // Country outlines remain a fallback outside China when the province
  // layer is on. An invisible country target must not mask a visible basin.
  return route ?? relation ?? layer('relation-member-hit')
    ?? closestPoint(map, hits, pointer, longitude, ['place-hit', 'city-hit'])
    ?? layer('language-area-fill')
    ?? hits.find(hit => ['river-hit', 'lake-fill', 'plate-hit', 'province-fill'].includes(hit.layer.id))
    ?? layer('climate-fill') ?? (hasCountryColor ? country : undefined) ?? layer('basin-fill') ?? country
}
