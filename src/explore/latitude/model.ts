import type {ClimatePlace} from '../../types'
import content from '../../../data/reading/explore/latitude.json'
import legend from '../../../public/data/climate-legend.json'

export type Metric = 'temp' | 'rain'
export type Trip = typeof content.trips[number]
export const key = (place: ClimatePlace) => place.id.replace(/^climate-place-/, '')
export const name = (place: ClimatePlace) => place.referenceCardId==='tianjin'
  ? '天津市域' : place.name.split('：')[0].replace(/定位点$/, '')
export const pinLabel = (p: ClimatePlace) => {
  if (p.referenceCardId === 'brahmaputra') return '雅鲁藏布江'
  if (p.name === '华盛顿哥伦比亚特区') return '华盛顿'
  return name(p).split(' · ')[0]
}
export const latitude = (lat: number, digits = 2) =>
  lat === 0 ? '赤道' : Math.abs(lat).toFixed(digits) + '°' + (lat < 0 ? 'S' : 'N')
export const longitude = (lon: number) =>
  Math.abs(lon).toFixed(2) + '°' + (lon < 0 ? 'W' : 'E')
export const byLongitude = (a: ClimatePlace,b: ClimatePlace) => a.coordinates[0] - b.coordinates[0]
export const series = (place: ClimatePlace, metric: Metric) => metric === 'rain' ? place.precipitation : place.temperature
export const unit = (metric: Metric) => metric === 'temp' ? '°C' : '毫米'
export function plotScale(values: number[][], metric: Metric) {
  const steps = metric==='rain' ? [1,2,5,10,20,25,50,100,200,250,500,1000] : [1,2,5,10,15,20,25,30]
  const data = values.flat()
  const lo = metric==='rain' ? 0 : Math.min(...data), hi = Math.max(...data)
  const step = steps.find(v => hi-lo<=v*4) ?? steps[steps.length-1]
  const bottom = Math.floor(lo/step)*step
  const top = Math.max(bottom+step,Math.ceil(hi/step)*step)
  const ticks = Array.from({length:1+Math.round((top-bottom)/step)},(_,i) => bottom+i*step)
  return {top,bottom,ticks}
}
export const yearRain = (place: ClimatePlace) => place.precipitation.reduce((s, p) => s + p, 0)
export const amplitude = (place: ClimatePlace) => Math.max(...place.temperature) - Math.min(...place.temperature)
export function classify(place: ClimatePlace) {
  const type = legend.find(l => l.value === place.climateValue)
  return type ? type.code + ' · ' + type.name : '暂无分类'
}
export function monthValue(num: number) {
  if (num > 0 && num < 0.05) return '<0.1'
  if (num < 0 && num > -0.05) return '>−0.1'
  return num.toFixed(1).replace('-', '−')
}
export function mapUrl(p: ClimatePlace) {
  return import.meta.env.BASE_URL + '#' + new URLSearchParams({
    view: p.inChina ? 'china' : 'world', topic: 'map-climate', place: p.id,
    lat: String(p.coordinates[1]), lng: String(p.coordinates[0]), z: '4.5',
  })
}

export const presets = content.trips
export const spans = [0.5, 1, 2, 3, 5] as const
export function nearby(places: ClimatePlace[], a: ClimatePlace, span: number) {
  return places.filter(p => p.id !== a.id && Math.abs(p.coordinates[1] - a.coordinates[1]) <= span).sort(byLongitude)
}

// Prefer a strongly contrasting month among settled places. For sparse bands
// use a nearby landform reference instead. Stay within the selected band.
export function suggested(neighbors: ClimatePlace[], a: ClimatePlace, metric: Metric, month: number) {
  const trip = presets.find(t => t.a === key(a) || t.b === key(a))
  const paired = trip && neighbors.find(p => key(p) === (trip.a === key(a) ? trip.b : trip.a))
  if (paired) return paired
  const settlements = neighbors.filter(p => !p.referenceCardId)
  const pool = settlements.length ? settlements : neighbors
  const difference = (p: ClimatePlace) => Math.abs(series(p, metric)[month-1] - series(a, metric)[month-1])
  return pool.reduce<ClimatePlace | undefined>((best,p) => !best || difference(p) > difference(best) ? p : best, undefined)
}

export function readTrip(places: ClimatePlace[], params: URLSearchParams) {
  const initial = presets[0]
  const a = places.find(p => key(p) === params.get('a')) || places.find(p => key(p) === initial.a) || places[0]
  const span = spans.find(n => n === Number(params.get('span'))) ?? 3
  const neighbors = nearby(places,a,span)
  const monthText = params.get('month') || ''
  const monthParam = /^(?:[1-9]|1[0-2])$/.test(monthText) ? Number(monthText) : null
  const metricParam = params.get('metric')
  const b = neighbors.find(p => key(p) === params.get('b')) ||
    suggested(neighbors,a,metricParam==='temp' ? 'temp' : 'rain',monthParam ?? initial.month)
  const active = presets.find(t => key(a) === t.a && b && key(b) === t.b)
  const month = monthParam ?? active?.month ?? initial.month
  const metric: Metric = metricParam==='temp'||metricParam==='rain' ? metricParam : active?.metric==='temp' ? 'temp' : 'rain'
  const view = Number(params.get('lon'))
  const lon = params.get('lon')?.trim() && Number.isFinite(view) && Math.abs(view) <= 180 ? view : null
  return {a, b, active, neighbors, month, metric, span, lon, climate: params.get('layer') === 'climate'}
}
