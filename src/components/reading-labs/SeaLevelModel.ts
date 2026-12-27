import data from '../../../data/reading/explore/sea-level.json' with {type:'json'}

export const {year,hours,referenceCm}=data
export const reference=referenceCm*10 // All comparisons use integer millimetres.
export const days=hours/24
export const sources=data.sources
const jan1=Date.UTC(year,0,1)

function unpack(encoded:string){
  const raw=atob(encoded)
  if(raw.length!==2*hours)throw new Error('Incomplete tide series')
  const values=new Int16Array(hours)
  for(let i=0;i<hours;i++)values[i]=raw.charCodeAt(2*i)|(raw.charCodeAt(2*i+1)<<8)
  return values
}

export function counts(observed:Int16Array){
  // A reading 1 to 10 mm short first qualifies at 1 to 2 cm of lift,
  // respectively. An exact tie must wait for the next centimetre.
  const totals=new Uint16Array(101)
  for(const height of observed){
    const first=Math.max(0,Math.floor((reference-height)/10)+1)
    if(first<=100)totals[first]++
  }
  for(let i=1;i<totals.length;i++)totals[i]+=totals[i-1]
  return totals
}

export const stations=data.stations.map(({number,name,observed,predicted})=>{
  const heights=unpack(observed)
  return {number,name,heights,predicted:unpack(predicted),totals:counts(heights)}
})
export type Station=typeof stations[number]
export type Scene={cm:number;station:number;at:number}
export const examples=[
  {title:'恰好碰线',at:1880,station:0}, // 20 March, 08:00 GMT at +40 cm
  {title:'低潮附近',at:691,station:1}, // 29 January, 19:00 GMT
  {title:'高潮附近',at:8559,station:1}, // 23 December, 15:00 GMT
]
export const initial:Scene={cm:40,station:0,at:examples[0].at}
const index=(n:number,limit:number)=>Number.isInteger(n)&&n>=0&&n<limit
export const valid=(s:Scene)=>!!s&&index(s.station,stations.length)&&index(s.at,hours)&&index(s.cm,101)
export function dateAt(at:number){
  const date=new Date(jan1+at*3600000)
  return (date.getUTCMonth()+1)+' 月 '+date.getUTCDate()+' 日'
}
export const hourAt=(at:number)=>String(at%24).padStart(2,'0')+':00'
export const heightText=(mm:number)=>(mm>0?'+':mm<0?'−':'')+(Math.abs(mm)/10).toFixed(1)
export const relation=(v:number)=>v===reference?'恰好碰线，不计入':v>reference?'高于参考线，计入':'低于参考线，不计入'

// Visit the observations newly counted in the last centimetre, wrapping
// once around the calendar. At zero lift visit the original exceedances.
export function nextHour(site:Station,cm:number,at:number){
  const line=reference-10*cm
  for(let delta=1;delta<=hours;delta++){
    const i=(at+delta)%hours
    const value=site.heights[i]
    if(value>line&&(cm===0||value<=line+10))return i
  }
  return at
}
