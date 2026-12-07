import {greatCircleDistance,type Coordinate} from './measure.ts'

export type ShapeSource='countries'|'lakes'|'learning-provinces'
export interface Outline {
  id:string
  name:string
  source:ShapeSource
  featureId:string
  // A point on the named island selects its exact polygon within an archipelago.
  interior?:Coordinate
}
const island=(id:string,name:string,featureId:string,interior:Coordinate):Outline=>({id,name,source:'countries',featureId,interior})
const lake=(id:string,name:string):Outline=>({id,name,source:'lakes',featureId:id})
const province=(code:string,name:string):Outline=>({id:'province-cn-'+code,name,source:'learning-provinces',featureId:'province-cn-'+code})
export const outlines:Outline[]=[
  island('honshu','本州岛','country-jpn',[138.0,36.0]),
  island('hokkaido','北海道岛','country-jpn',[142.7,43.4]),
  island('kyushu','九州岛','country-jpn',[130.9,32.7]),
  island('great-britain','大不列颠岛','country-gbr',[-2,54]),
  island('iceland','冰岛本岛','country-isl',[-18.5,65]),
  island('madagascar','马达加斯加岛','country-mdg',[47,-19]),
  island('tasmania','塔斯马尼亚岛','country-aus',[146.8,-42]),
  island('greenland','格陵兰岛','country-grl',[-42,72]),
  island('australian-mainland','澳大利亚大陆','country-aus',[134,-25]),
  island('taiwan-island','台湾岛','country-twn',[121,23.7]),
  island('hainan-island','海南岛','country-chn',[109.7,19.1]),
  province('65','新疆维吾尔自治区'),province('54','西藏自治区'),province('63','青海省'),
  lake('lake-1159112991','苏必利尔湖'),lake('lake-1159113005','密歇根湖'),
  lake('lake-1159113127','贝加尔湖'),lake('lake-1159113191','维多利亚湖'),
  lake('lake-1159126725','青海湖'),lake('lake-1159113611','太湖'),
  province('11','北京市'),province('32','江苏省'),province('33','浙江省'),
  province('37','山东省'),province('41','河南省'),province('51','四川省'),
]

type Rings=number[][][]
interface PolygonFeature {
  properties:{id:string}
  geometry:{type:'Polygon';coordinates:Rings}|{type:'MultiPolygon';coordinates:Rings[]}
}
export type ShapeCollection={features:PolygonFeature[]}
const rad=Math.PI/180
const radius=6371.0088
function contains(ring:number[][],[x,y]:Coordinate){
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside
  }
  return inside
}
export function outlineGeometry(shape:Outline,collection:ShapeCollection){
  const feature=collection.features.find(f=>f.properties.id===shape.featureId)
  if(!feature)return null
  const polygons=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates
  const selected=shape.interior?polygons.filter(p=>contains(p[0],shape.interior!)&&!p.slice(1).some(hole=>contains(hole,shape.interior!))):polygons
  if(!selected.length||shape.interior&&selected.length!==1)return null
  const rings=selected.flat() as Coordinate[][]
  const points=rings.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const center:Coordinate=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2]
  const extentKm=Math.max(...points.map(point=>greatCircleDistance(center,point)))
  return {rings,center,extentKm}
}

// Offset each vertex in a spherical frame around its original centre. Rotating
// every bearing and relocating that frame is one rigid rotation of the globe.
export function polarOffset(origin:Coordinate,vertex:Coordinate){
  const deltaLon=(vertex[0]-origin[0])*rad,lat=vertex[1]*rad,base=origin[1]*rad
  const bearing=Math.atan2(Math.sin(deltaLon)*Math.cos(lat),Math.cos(base)*Math.sin(lat)-Math.sin(base)*Math.cos(lat)*Math.cos(deltaLon))
  const arc=greatCircleDistance(origin,vertex)/radius
  return {bearing,sin:Math.sin(arc),cos:Math.cos(arc)}
}
export function placeOffset(offset:ReturnType<typeof polarOffset>,center:Coordinate,angle:number):Coordinate{
  const lat=center[1]*rad,bearing=offset.bearing+angle*rad
  const sinLat=Math.sin(lat)*offset.cos+Math.cos(lat)*offset.sin*Math.cos(bearing)
  const dLon=Math.atan2(Math.sin(bearing)*offset.sin*Math.cos(lat),offset.cos-Math.sin(lat)*sinLat)
  return [center[0]+dLon/rad,Math.asin(Math.max(-1,Math.min(1,sinLat)))/rad]
}
export const mercatorX=(lon:number)=>(lon+180)/360
export function mercatorY(lat:number){
  return (1-Math.asinh(Math.tan(Math.min(85.0511,Math.max(-85.0511,lat))*rad))/Math.PI)/2
}
export const unproject=(x:number,y:number):Coordinate=>[x*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y)))/rad]
