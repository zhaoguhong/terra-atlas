import {maxRouteLatitude,terrainCellMeters,terrainCredit,terrainSource,type RouteSample,type routeStops} from './route-profile.ts'
import {greatCircleRoute,routeDistance} from './measure.ts'
import {maxWaypoints,parseRouteData,type RouteData} from './route-data.ts'

export function routeGeoJson({points,km}:RouteData){
  const coordinates=points.map(p=>p.coordinate)
  const properties={name:points.map(p=>p.name).join(' — '),distanceKm:routeDistance(coordinates),...(km.length?{pinnedKm:km}:{})}
  const line={type:'Feature',properties,geometry:{type:'MultiLineString',coordinates:greatCircleRoute(coordinates)}}
  const stops=points.map(({name,coordinate},i)=>({type:'Feature',properties:{name,order:i+1},geometry:{type:'Point',coordinates:coordinate}}))
  return JSON.stringify({type:'FeatureCollection',features:[line,...stops]})
}

// Use the original numbered stops, never the interpolated vertices of the
// line. Older exports have the same stop features without a pinnedKm field.
export function parseRouteGeoJson(text:string):RouteData|null{
  try{
    const file=JSON.parse(text)
    const features=file?.features
    if(file?.type!=='FeatureCollection'||!Array.isArray(features)||
      features.length<3||features.length>maxWaypoints+3)return null
    const lines=features.filter(f=>f?.type==='Feature'&&f.geometry?.type==='MultiLineString')
    if(lines.length!==1)return null
    const line=lines[0]
    const stops=features.filter(f=>f!==line).sort((a,b)=>a?.properties?.order-b?.properties?.order)
    if(!stops.every((f,i)=>f?.type==='Feature'&&f.geometry?.type==='Point'&&f.properties?.order===i+1))return null
    const points=stops.map(f=>({name:f.properties.name,coordinate:f.geometry.coordinates}))
    return parseRouteData(points,line.properties?.pinnedKm===undefined?[]:line.properties.pinnedKm)
  }catch{return null}
}

// Use stop numbers, never names entered by a reader or received in a link.
// All cells are numbers or fixed strings without CSV delimiters.
export function routeSampleCsv(samples:RouteSample[],stops:ReturnType<typeof routeStops>,pinned:number[],zoom:number){
  const rows=['样点序号,球面里程（公里）,经度,纬度,Terrarium 高程（米）,高程状态,选点,路线点序号,瓦片级别,像元宽度约（米）,高程来源,来源说明']
  samples.forEach(({km,coordinate:[lng,lat],elevation},index)=>{
    const outside=Math.abs(lat)>maxRouteLatitude
    const station=stops.flatMap(({sampleIndex},i)=>sampleIndex===index?[i+1]:[]).join('、')
    const pin=pinned[0]===index?'甲':pinned[1]===index?'乙':''
    rows.push([index,km,lng,lat,elevation??'',outside?'超出覆盖范围':elevation===null?'缺测':'有数据',
      pin,station,outside?'':zoom,outside?'':terrainCellMeters(zoom,lat),terrainCredit,terrainSource].join(','))
  })
  return '\uFEFF'+rows.join('\r\n')+'\r\n'
}

export function downloadRoute(name:string,contents:string,type:string){
  const url=URL.createObjectURL(new Blob([contents],{type}))
  const link=document.createElement('a')
  link.href=url
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
