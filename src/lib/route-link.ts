import {maxWaypoints,nearestRouteSample,sampleRoute,validRoutePoint,type RoutePoint,type RouteSample} from './route-profile.ts'
import {validRouteKm} from './route-data.ts'

type Draft = (RoutePoint|null)[]

export function routeQuery(points:Draft,samples:RouteSample[],pinned:number[]){
  const query=new URLSearchParams({points:JSON.stringify(points)})
  // Keep distances in selection order, never a snapshot of the elevation data.
  if(pinned.length)query.set('km',JSON.stringify(pinned.map(i=>samples[i].km)))
  return query.toString()
}

export function restorePins(samples:RouteSample[],km:unknown):number[]{
  const last=samples.at(-1)
  if(!last||!validRouteKm(km,last.km))return []
  const pinned=km.map(d=>nearestRouteSample(samples,d))
  return new Set(pinned).size===pinned.length?pinned:[]
}

export function parseRouteQuery(query:string):{points:Draft;pinned:number[]}{
  const empty={points:[null,null],pinned:[]}
  const params=new URLSearchParams(query)
  let points:Draft
  try{
    // Earlier embedded sessions stored the point array without a query string.
    const value=JSON.parse(query.startsWith('[')?query:params.get('points')||'null')
    if(!Array.isArray(value)||value.length<2||value.length>maxWaypoints+2||
      !value.every(item=>item===null||validRoutePoint(item)))return empty
    points=value.map(p=>p&&({name:p.name,coordinate:p.coordinate}))
  }catch{return empty}
  const plain={points,pinned:[]}
  if(!params.has('km')||!points.every((point):point is RoutePoint=>point!==null))return plain
  try{
    const km=JSON.parse(params.get('km')!)
    if(!Array.isArray(km)||km.length<1||km.length>2)return plain
    const samples=sampleRoute(points.map(p=>p.coordinate))
    return {points,pinned:restorePins(samples,km)}
  }catch{return plain}
}
