import text from '../../../data/reading/explore/population.json' with {type:'json'}
import {
  centre, clamp, divide, encode, focusPair, frame, gap, offsetMax, offsetMin,
  pairFrom, starter, translateLine, windowDensity, within, zoom,
  type Frame, type Pair, type Point,
} from './grid.ts'

export const steps = ['自己画线', '看胡焕庸线', '放大看地形']
export const layers = {both: '叠看', pop: '人口', land: '地形'}
export type Layer = keyof typeof layers
export type Index = 0 | 1
export type Scene = 1 | 2 | 3
export type Model = ReturnType<typeof readView>
export const replace = (points: Pair, key: Index, p: Point): Pair =>
  key === 0 ? [p, points[1]] : [points[0], p]
export const linePad = 28
export const boxPad = 4
export function snap(p: Point, local: boolean, viewport: Frame) {
  const pad = local ? boxPad : linePad
  const x = clamp(p.x, viewport.x + pad, viewport.x + viewport.width - pad)
  const y = clamp(p.y, viewport.y + pad, viewport.y + viewport.height - pad)
  return local ? centre({x, y}) : {x: Math.round(x), y: Math.round(y)}
}
export function validLine(points: Pair) {
  return points.every(p => within(p, frame, linePad)) && gap(...points) >= 64
}
export function validBoxes([one, two]: Pair, viewport: Frame) {
  return (Math.abs(one.x - two.x) >= 6 || Math.abs(one.y - two.y) >= 6)
    && [one, two].every(p => within(p, viewport, boxPad - .5)
      && gap(p, centre(p)) === 0 && windowDensity(p) !== null)
}
export function readView(params: URLSearchParams) {
  const scene: Scene = params.get('step') === '3' ? 3 : params.get('step') === '2' ? 2 : 1
  const layer: Layer = params.get('layer') === 'pop' ? 'pop' : params.get('layer') === 'land' ? 'land' : 'both'
  const selected = text.cases.find(c => c.id === params.get('region')) ?? text.cases[0]
  const original = focusPair(selected.pair)
  const viewport = scene === 3 ? zoom(original) : frame
  const requested = pairFrom(params.get('line'))
  const drawn = requested && validLine(requested) ? requested : undefined
  const line = drawn || starter
  const boxes = pairFrom(params.get('boxes'))
  const pair = scene === 3 && boxes && validBoxes(boxes, viewport) ? boxes : original
  const value = Number(params.get('shift'))
  const shift = scene === 2 && Number.isInteger(value) && value >= offsetMin && value <= offsetMax ? value : 0
  const selectedLine = scene === 1 ? divide(line) : translateLine(shift)
  const showGuess = scene === 2 && shift === 0 && params.get('compare') === '1' && !!drawn
  return {
    scene, layer, selected, viewport, pair, line, selectedLine, shift, drawn, showGuess,
    changed: encode(pair) !== encode(original), original,
  }
}
