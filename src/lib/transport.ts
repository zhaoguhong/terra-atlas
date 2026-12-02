import {transportClasses} from './transport-style'
export {transportClasses,transportKinds} from './transport-style'
import type {GeoProperties,Selection,TransportRoute} from '../types'
import {readLocalJson} from './learning'

export const transportIndexPath = 'data/transport/routes.json.gz'
export function transportSelection(route:TransportRoute, coordinates = route.center):Selection {
  return {
    featureId:route.id, source:'transport', geographic:true, transport:route,
    card:{id:route.id, name:route.name, englishName:route.ref||'', aliases:route.aliases||[], category:'human',
      coordinates, region:'china', geometryType:'MultiLineString', summary:'', location:'', formation:'', connections:[], facts:[], sources:[]},
  }
}

export async function resolveTransport(id:string, coordinates?:[number,number]) {
  const routes = await readLocalJson<TransportRoute[]>(transportIndexPath)
  const route = routes.find(record=>record.id===id)
  return route ? transportSelection(route,coordinates) : null
}

export function transportSearchFeature(route:TransportRoute):GeoProperties {
  return {id:route.id,name:route.name,nameEn:[transportClasses[route.kind].label,route.ref,route.region].filter(Boolean).join(' · '),
    aliases:[...(route.aliases||[]),...(route.ref?[route.ref]:[])],geometryType:'MultiLineString',center:route.center}
}
