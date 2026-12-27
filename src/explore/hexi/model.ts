import text from '../../../data/reading/explore/hexi.json'
import {hexi as route} from '../../data/route-examples.json'
import grid from './grid.json'

export type Stop = typeof text.stops[number]
export type Challenge = typeof text.challenges[number]
export type Cell = typeof grid.cells[number]
export type Frame = 'a' | 'b'
export type Layer = 'crop' | 'grass' | 'rain' | 'relief'
export type Pair = Record<Frame, number>
export type Water = {paths: {id: string; d: string}[]; cities: City[]}
type City = {name: string; u: number; v: number; index: number}
export const {columns, rows, bounds, cells, pixelCount} = grid
export const layers = {crop:'耕地', grass:'草地', rain:'年降水', relief:'地形'}
export const [west, south, east, north] = bounds
export const asset = import.meta.env.BASE_URL + 'explore-data/hexi/'
export const width = columns * 100, height = rows * 129
export const routeUrl = import.meta.env.BASE_URL + 'routes/#' +
  new URLSearchParams({points:JSON.stringify(route),km:JSON.stringify([571.994,740.4])})
const names = new Map<number, string>()
for (const stop of text.stops) {
  names.set(stop.a, stop.name)
  names.set(stop.b, stop.other)
}
export const col = (i: number) => i % columns
export const row = (i: number) => Math.floor(i / columns)
export const center = (i: number) => [west + col(i) * .5 + .25, north - row(i) * .5 - .25]
export const coordinate = (i: number) => {
  const [lon,lat] = center(i)
  return lon+'°E '+lat+'°N'
}
export const label = (i: number) => names.get(i) || '第 '+(i+1)+' 格'
export const percentage = (count: number) => {
  const value = count * 100 / pixelCount
  if (!count) return '0%'
  return value < .1 ? '<0.1%' : value.toFixed(1)+'%'
}
export const description = (i: number) => {
  const c = cells[i]
  return [label(i), coordinate(i), '年降水 '+c.rain+' 毫米', '海拔中位数 '+c.altitude+' 米',
    '耕地占比 '+percentage(c.crop), '草地占比 '+percentage(c.grass)].join('，')
}
const inRange = (i: number, dx: number, dy: number) =>
  col(i) + dx >= 0 && col(i) + dx < columns && row(i) + dy >= 0 && row(i) + dy < rows
export const other = (frame: Frame): Frame => frame === 'a' ? 'b' : 'a'

export function nextCell(pair: Pair, move: Frame, dx:number, dy:number) {
  const selected = pair[move], step = dx + dy * columns
  const skip = selected + step===pair[other(move)]
  const count = skip ? 2 : 1
  return {skip, target:inRange(selected,dx*count,dy*count) ? selected+count*step : selected}
}

export function found(task: Challenge, c: Cell) {
  return task.id === 'dry' ? c.rain < 100 && c.crop >= pixelCount / 10 :
    c.altitude > 3000 && c.grass > pixelCount / 2
}
const matches = new Map(text.challenges.map(task=>[
  task, new Set(cells.flatMap((cell,i)=>found(task,cell)?[i]:[]))
]))
export function parse(params: URLSearchParams) {
  const stop = text.stops.find(s=>s.id===params.get('stop')) || text.stops[1]
  const task = text.challenges.find(c=>c.id===params.get('find'))
  const move: Frame = params.get('move') === 'b' ? 'b' : 'a'
  function index(key: Frame) {
    const value = params.get(key)
    const initial = task ? text.stops[key==='a' ? 0 : 1].a : stop[key]
    return value && /^\d{1,3}$/.test(value) && Number(value)<cells.length ? Number(value) : initial
  }
  const a = index('a'), b = index('b')
  const pair = {a, b: b===a ? (a===stop.b ? stop.a : stop.b) : b}
  const requested = params.get('layer') || task?.layer
  const layer: Layer = requested==='grass' || requested==='rain' || requested==='relief' ? requested : 'crop'
  const answers = task && params.get('all')==='1' ? matches.get(task) : undefined
  return {stop, task, layer, pair, move, answers, rivers:params.get('rivers')!=='off'}
}

function project([lon,lat]: number[]) {
  return {u:(lon-west)/(east-west),v:(north-lat)/(north-south)}
}
function city(name: string, position: number[]): City {
  const {u,v} = project(position)
  return {name,u,v,index:Math.floor(v*rows)*columns + Math.floor(u*columns)}
}
export const stops = route.map(p=>city(p.name.replace(/城区|绿洲/g,''),p.coordinate))

// This ODbL layer stays separate from the rasters. Reuse the same projected
// paths in the two close-ups to avoid a second data request or GIS runtime.
type Reach = {properties: {id: string; name: string}; geometry:
  {type: 'Point'; coordinates: number[]} | {type: 'MultiLineString'; coordinates: number[][][]}}
export async function water(signal: AbortSignal): Promise<Water> {
  const response = await fetch(asset+'rivers.geojson', {signal})
  if (!response.ok) throw Error('river data unavailable')
  const data = await response.json() as {features: Reach[]}
  const cities = [...stops], paths = []
  for (const {properties,geometry} of data.features) {
    if (geometry.type==='Point') cities.push(city(properties.name.replace(/县$|市$/,''), geometry.coordinates))
    else {
      const d = geometry.coordinates.map(segment=>'M'+segment.map(point=>{
        const {u,v} = project(point)
        return (u*width).toFixed(2)+' '+(v*height).toFixed(2)
      }).join('L')).join('')
      paths.push({id:properties.id,d})
    }
  }
  if (paths.length!==text.stops.length) throw Error('incomplete river data')
  return {paths,cities}
}
