import text from '../../../data/reading/explore/provinces.json' with {type:'json'}
import captions from '../../../data/reading/province-relief-captions.json' with {type:'json'}
import profiles from './profiles.json' with {type:'json'}
import type {StoryProps} from '../types'

export type Region = typeof text.items[number]
export type View = ReturnType<typeof read>
export type Controls = {view:View; update:StoryProps['update']}
export type Profile = {points:number[][]; meters:number[]; heights:(number|null)[]}

const lookup = (id:string|null) => text.items.find(r=>r.id===id)
export const relief = (r:Region) => 'media/reading/relief-'+r.id+'.svg'
export const caption = (r:Region) => captions[r.id as keyof typeof captions]
export const sample = (r:Region):Profile => profiles[r.id as keyof typeof profiles]
export const km = (meters:number) => (meters/1000).toFixed(meters>100000 ? 0 : 1)
export const pct = (v:number) => v*100+'%'
export const levels = (regions: Region[]) => {
  const max = Math.max(...regions.flatMap(r=>sample(r).heights.map(h=>h??0)))
  return [20,50,100,200,500,1000,1500,2000,3000,4000,5000,6000,7000].find(n=>n>=max) || 8000
}

function valid(v:string|null, min:number, max:number, fallback:number) {
  return v && /^\d{1,4}$/.test(v) && Number(v)>=min && Number(v)<=max ? Number(v) : fallback
}
export function read(params:URLSearchParams) {
  const pair = params.get('mode')==='pair'
  const round = valid(params.get('round'),1,text.order.length,1)
  const region = lookup(text.order[round-1])!
  const choices = region.choices.map(id=>lookup(id)!)
  // Keep plausible alternatives in a stable order for reloads and shared links.
  choices.splice((round*7+Math.floor(round/3))%4,0,region)
  const picked = choices.find(item=>item.id===params.get('pick'))
  const shown = picked===region || params.get('show')==='1'
  const hint = valid(params.get('hint'),0,2,0)
  const first = lookup(params.get('a')) ?? region
  const second = lookup(params.get('b')) ?? (picked && picked!==region ? picked : lookup(first.choices[0])!)
  const other = second===first ? lookup(first.choices[0])! : second
  const match = text.pairs.find(group=>group.ids.includes(first.id)&&group.ids.includes(other.id))
  const active = pair ? params.get('profile')!=='0' : params.get('profile')==='1'
  const at = valid(params.get('at'),0,1000,500)
  return {pair,round,region,choices,picked,shown,hint,first,other,match,active,at}
}

/** Use the nearest sampled point, never interpolate height across water. */
export function locate(profile:Profile, at:number) {
  const {meters,heights,points:[a,b]} = profile
  const length = meters[meters.length-1]
  const goal = length*at/1000
  let i=meters.findIndex(m=>m>=goal)
  if (i>0 && meters[i]-goal>goal-meters[i-1]) i--
  const t = i/(meters.length-1)
  return {
    index:i, meters:meters[i], height:heights[i], length, fraction:meters[i]/length,
    x:a[0]+(b[0]-a[0])*t, y:a[1]+(b[1]-a[1])*t,
  }
}
