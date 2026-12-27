import sample from './sample.json' with {type:'json'}
import type {StoryProps} from '../types'

export const {places} = sample
export const width = sample.width * sample.km
export const height = sample.height * sample.km
export type Town = typeof places[number]
export const modes = {terrain:'猜一格', people:'看人口', compare:'找反例'}
export type Mode = keyof typeof modes
export type Group = 0 | 1 | 2 | 3
export const groups = [
  {title:'起伏小，人口稀', color:'#cfb16f'},
  {title:'起伏小，人口密', color:'#158069'},
  {title:'起伏大，人口稀', color:'#778baa'},
  {title:'起伏大，人口密', color:'#c34029'}
]
export const order: Group[] = [1, 3, 0, 2]
export const densityBands = [
  {value:0, color:'#f4efce'}, {value:10, color:'#f6d08f'}, {value:100, color:'#e99f59'},
  {value:500, color:'#d65e3a'}, {value:1000, color:'#a93029'}, {value:5000, color:'#641b28'}
]

export const number = (n: number) => Math.round(n).toLocaleString('zh-CN')
// Keep values immediately below a possible cut-off visibly below it.
export const density = (n: number) => {
  if (n > 0 && n < 1) return '<1'
  const rounded = Math.round(n)
  if (rounded > n && (densityBands.some(band => band.value === rounded) ||
    rounded % 100 === 0 && rounded <= 2000)) return '<' + number(rounded)
  return number(n)
}
export const formatShare = (n: number, total: number) => {
  if (n === 0) return '0%'
  if (n === total) return '100%'
  const x = n / total * 100
  return x < .05 ? '<0.1%' : x >= 99.95 ? '>99.9%' : x.toFixed(1) + '%'
}

function grid(side: 12 | 36) {
  const columns = width / side, rows = height / side
  const step = side / sample.km
  function indexOf(base: number) {
    const x = Math.floor((base % sample.width) / step)
    const y = Math.floor(base / (sample.width * step))
    return y * columns + x
  }
  const populations = new Int32Array(rows * columns)
  sample.cells.forEach(([n], base) => { populations[indexOf(base)] += n })
  const cells = Array.from(populations, (people, id) => {
    const row = Math.floor(id / columns), column = id % columns
    const x = (column + .5) * side, y = (row + .5) * side
    const base = Math.floor(y / sample.km) * sample.width + Math.floor(x / sample.km)
    const [, elevation, difference, lon, lat] = sample.cells[base]
    const [mean, rise] = side === 12 ? [elevation, difference] : sample.wide[id]
    const town = places.find(p => indexOf(p.cell) === id)
    return {id, base, x, y, row, column, people, density:people / (side * side), rise, mean, lon:lon / 100, lat:lat / 100, town}
  })
  return {side, columns, rows, cells, indexOf}
}

export const small = grid(12)
export const wide = grid(36)
export type Grid = typeof small
export type Cell = Grid['cells'][number]
export type Update = StoryProps['update']
export const limits = {rise:{min:100, max:1500, step:50}, dense:{min:100, max:2000, step:100}}

function threshold(key: keyof typeof limits, value: string | null, fallback: number) {
  const n = Number(value), {min, max, step} = limits[key]
  return n >= min && n <= max && n % step === 0 ? n : fallback
}

export function read(params: URLSearchParams) {
  const scale = params.get('scale') === '36' ? wide : small
  const view = params.get('view')
  const mode: Mode = view === 'people' || view === 'compare' ? view : 'terrain'
  const point = places.find(p => p.id === params.get('at'))
  const raw = params.get('cell')
  const base = raw !== null && /^\d{1,4}$/.test(raw) && Number(raw) < small.cells.length
    ? Number(raw) : (point ?? places[1]).cell
  const cell = scale.cells[scale.indexOf(base)]
  const at = point?.cell === base ? point : cell.town
  const group = params.get('group')
  const chosen = group !== null && /^[0-3]$/.test(group) ? Number(group) as Group : null
  const rise = threshold('rise', params.get('rise'), 300)
  const dense = threshold('dense', params.get('dense'), 500)
  const guess = params.get('guess')
  return {
    mode, scale, base, cell, at, chosen, rise, dense,
    guess:mode === 'people' && (guess === 'high' || guess === 'low') ? guess : null,
    cities:params.get('cities') !== '0', rivers:params.get('rivers') !== '0', zoom:params.get('zoom') === '3'
  }
}

export type State = ReturnType<typeof read>
export function classify(cells: Cell[], rise: number, dense: number) {
  const type = cells.map(c => (Number(c.rise >= rise) * 2 + Number(c.density >= dense)) as Group)
  const sets = groups.map((_, i) => {
    const matches = cells.filter(c => type[c.id] === i)
    return {matches, people:matches.reduce((sum, c) => sum + c.people, 0)}
  })
  return {type, sets, total:sets.reduce((sum, group) => sum + group.people, 0)}
}

export type Classification = ReturnType<typeof classify>
export const position = (base: number) => {
  const town = places.find(p => p.cell === base)
  return {at:town?.id ?? null, cell:town ? null : base, guess:null}
}
export const cellName = (cell: Cell) => cell.town?.name ?? ('第 ' + (cell.row + 1) + ' 行第 ' + (cell.column + 1) + ' 列')
export function move(state: State, dx: number, dy: number) {
  const {cell, scale} = state
  const x = Math.min(scale.columns - 1, Math.max(0, cell.column + dx))
  const y = Math.min(scale.rows - 1, Math.max(0, cell.row + dy))
  const next = scale.cells[y * scale.columns + x]
  return next.id === cell.id ? state.base : next.base
}
