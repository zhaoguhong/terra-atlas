import text from '../../../data/reading/explore/satellite.json' with {type:'json'}
import type {StoryProps} from '../types'

export type Site = typeof text.sites[number]
export type Frame = Site['frames'][number]
export type Point = {x:number; y:number}
export type View = ReturnType<typeof read>
export type Props = {view: View; update: StoryProps['update']}
export const split = 60
export const pct = (value: number) => value * 100 + '%'
export const clamp = (n:number, low:number, high:number) => Math.min(high,Math.max(low,n))
export const dateText = (date:string) => date.replaceAll('-','.')
export const label = (site: Site, frame: Frame) => site.id === 'tarim' ?
  Number(frame.date.slice(5,7)) + ' 月' : frame.date.slice(0,4)
export const url = (frame: Frame) => import.meta.env.BASE_URL + frame.path
export const centre = (site: Site, side: number, p: Point) => ({
  x:clamp(Math.round(p.x),side/2,site.width-side/2),
  y:clamp(Math.round(p.y),side/2,site.height-side/2),
})
export const bounds = (site: Site, zoom: number) => Math.round(site.lens * (zoom === 1 ? .6 : zoom === -1 ? 1.5 : 1) / 2) * 2
export const encode = ({x,y}: Point) => x + '_' + y

/** Both the square and its two enlargements use the same integer boundaries
 * in the shipped images. A shared crop is independent of device and CSS size. */
export function read(params: URLSearchParams) {
  const site = text.sites.find(s=>s.id===params.get('site')) ?? text.sites[0]
  const frames = site.frames
  const before = frames[0]
  const after = frames.find((f,i)=>i>0 && f.date === params.get('date')) ?? frames[frames.length - 1]
  const spot = site.spots.find((_,i)=>String(i+1) === params.get('spot')) ?? site.spots[0]
  const amount = params.get('cut')
  const cut = amount && /^(?:\d{1,2}|100)$/.test(amount) ? Number(amount) : split
  const zoom = params.get('zoom') === '1' ? 1 : params.get('zoom') === '-1' ? -1 : 0
  const side = bounds(site,zoom)
  const match = /^(\d{1,4})_(\d{1,4})$/.exec(params.get('window') || '')
  const point = match && +match[1] <= site.width && +match[2] <= site.height ? {x:+match[1],y:+match[2]} : spot
  const target = centre(site,side,point)
  const moved = encode(target) !== encode(centre(site,side,spot))
  return {site,before,after,spot,cut,zoom,side,target,moved}
}
