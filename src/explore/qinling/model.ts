import geo from '../../../data/reading/explore/qinling-geo.json'
import profile from '../../data/qinling-route.json'
import type {StoryProps} from '../types'

export type FrameProps = StoryProps & {step: number; visible: boolean; prepare: boolean}

export function choice(params: URLSearchParams, key: string, fallback: number, max: number, min = 0) {
  const raw = params.get(key)
  if (!raw || !/^\d{1,5}$/.test(raw)) return fallback
  const value = Number(raw)
  return value >= min && value <= max ? value : fallback
}

export const pickLatitude = (params: URLSearchParams) => choice(params, 'pick', 5, geo.climate.plain.length - 1)
export const hasPick = (params: URLSearchParams) => choice(params, 'pick', -1, geo.climate.plain.length - 1) !== -1
export const peak = profile.samples.reduce((max, point, i) => point.elevation > profile.samples[max].elevation ? i : max, 0)
export const sample = (params: URLSearchParams) => choice(params, 'at', peak, profile.samples.length - 1)
export const guessed = (params: URLSearchParams) => choice(params, 'guess', sample(params), profile.samples.length - 1)
export const flow = (params: URLSearchParams) => choice(params, 'flow', 50, 100)
export const month = (params: URLSearchParams) => choice(params, 'month', 1, 12, 1)
export const mark = (params: URLSearchParams) => choice(params, 'mark', 1, 2)
export const comparison = [
  {first:1, text:'一月 0°C', name:'一月均温'},
  {first:4, text:'年降水 800 毫米', name:'年降水量'},
  {first:7, text:'淮河干流', name:'淮河'}
]

export const stageOptions = ['俯视', '立体', '剖开']
export const camera = (params: URLSearchParams) => choice(params,'camera',1,stageOptions.length - 1)

export const storyFields = ['at','pick','guess','shown','flow','branch','month','metric','mark','camera']
