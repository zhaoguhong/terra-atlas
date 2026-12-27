import {greatCircleDistance,type Coordinate} from './measure.ts'

// This small part of the route format is also needed by the atlas backup
// reader. Reading a collection should never load the planner or terrain code.
export type RoutePoint = {name:string; coordinate:Coordinate}
export type RouteData = {points:RoutePoint[]; km:number[]}
export type SavedRoute = RouteData & {id:string; name:string}
export const maxRouteLatitude = 85.05112878
export const maxWaypoints = 8
export const minLegKm = 1e-7

export function validRoutePoint(point: unknown): point is RoutePoint {
  const value = point as RoutePoint | null
  return !!value && typeof value.name === 'string' && value.name.length <= 100 &&
    Array.isArray(value.coordinate) && value.coordinate.length === 2 &&
    value.coordinate.every(Number.isFinite) && Math.abs(value.coordinate[0]) <= 180 &&
    Math.abs(value.coordinate[1]) <= maxRouteLatitude
}

// Distances are in selection order (甲 may be farther along than 乙).
// Allow a millimetre of floating-point variation at the last stop.
export function validRouteKm(km:unknown,length:number):km is number[]{
  return Array.isArray(km)&&km.length<=2&&new Set(km).size===km.length&&
    km.every(d=>Number.isFinite(d)&&d>=0&&d<=length+1e-6)
}

export function parseRouteData(points:unknown,km:unknown):RouteData|null{
  if(!Array.isArray(points)||points.length<2||points.length>maxWaypoints+2||!points.every(validRoutePoint))return null
  let length=0
  for(let i=1;i<points.length;i++){
    const leg=greatCircleDistance(points[i-1].coordinate,points[i].coordinate)
    if(leg>minLegKm)length+=leg
  }
  if(!length||!validRouteKm(km,length))return null
  return {points:points.map(({name,coordinate})=>({name,coordinate})),km}
}

export function parseSavedRoute(value:unknown):SavedRoute|null{
  const v=value as Partial<SavedRoute>|null
  if(!v||typeof v.id!=='string'||!v.id||v.id.length>=200||Object.hasOwn(Object.prototype,v.id)||
    typeof v.name!=='string'||!v.name.trim()||v.name.length>80)return null
  const route=parseRouteData(v.points,v.km)
  return route&&{id:v.id,name:v.name.trim(),...route}
}
