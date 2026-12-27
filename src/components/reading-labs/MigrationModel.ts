import data from '../../../data/reading/explore/migration.json'

type RecordRow=typeof data.places[number]
export type Flows=Pick<RecordRow,'id'|'arrivals'|'departures'>
export const limit=800
const count=(n:number)=>Number.isInteger(n)&&n>=0&&n<=limit
export function validFlows(value:Flows){
  return value!==null&&typeof value==='object'&&Object.keys(value).length===3&&
    data.places.some(p=>p.id===value.id)&&count(value.arrivals)&&count(value.departures)
}
export function observed({id,arrivals,departures}:RecordRow):Flows{
  return {id,arrivals,departures}
}
export const initialFlows=observed(data.places[0])

export function balance({id,arrivals,departures}:Flows){
  const place=data.places.find(p=>p.id===id)!
  const natural=place.births-place.deaths
  // Always derive net migration from reported flows, never from two population stocks.
  const gross=arrivals+departures,net=arrivals-departures
  const growth=net+natural
  // Keep departures unchanged when possible. Near the slider limits move
  // both controls just enough to offset natural change without clipping.
  const out=Math.max(natural,Math.min(limit,limit+natural,departures))
  return {
    place,natural,net,gross,growth,end:place.start+growth,
    changed:place.arrivals!==arrivals||place.departures!==departures,
    steady:{id,departures:out,arrivals:out-natural},
  }
}
