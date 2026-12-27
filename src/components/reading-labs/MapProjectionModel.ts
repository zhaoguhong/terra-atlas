export type Projection='mercator'|'lambert'
export type Condition='angles'|'area'
export type Settings={lat:number;projection:Projection;hold:Condition}
export const defaults:Settings={lat:60,projection:'mercator',hold:'angles'}
export const rad=Math.PI/180
export const radius=6371
export const centre=105
export const maxLat=70
export const mapLimit=80

export function valid(s:Settings) {
  return !!s&&Number.isInteger(s.lat)&&Math.abs(s.lat)<=maxLat&&
    (s.projection==='mercator'||s.projection==='lambert')&&(s.hold==='angles'||s.hold==='area')
}
export const clampLat=(v:number)=>Math.min(maxLat,Math.max(-maxLat,Math.round(v)))||0
export const latitude=(v:number)=>v===0?'赤道':(v>0?'北纬 ':'南纬 ')+Math.abs(v)+'°'

// Distances in units of one sphere radius. The standard parallel is the
// equator, so x is the longitude difference in radians for either map.
export function northing(lat:number,projection:Projection){
  const phi=lat*rad
  return projection==='mercator'?Math.asinh(Math.tan(phi)):Math.sin(phi)
}
export function invert(y:number,projection:Projection){
  return (projection==='mercator'?Math.atan(Math.sinh(y)):Math.asin(Math.max(-1,Math.min(1,y))))/rad
}
export function mapAspect(projection:Projection){
  return Math.PI/northing(mapLimit,projection)
}

function box(lat:number,offset:number,span:number,height:number,projection:Projection){
  const north=lat+height/2,south=lat-height/2
  const band=Math.sin(north*rad)-Math.sin(south*rad)
  const rise=northing(north,projection)-northing(south,projection)
  const width=span*rad
  return {
    lat,offset,span,north,south,width,rise,
    west:offset-span/2,east:offset+span/2,
    midLength:radius*width*Math.cos(lat*rad),
    surface:radius*radius*width*band,
    factor:rise/band,
  }
}
export type Box=ReturnType<typeof box>

// The integral over a latitude band is 2 cos(phi) sin(height/2).
// Holding height fixed, widening by sec(phi) therefore matches the area
// exactly, even for a large patch. Neither calculation uses screen pixels.
export function compare({lat,projection,hold}:Settings){
  const c=Math.cos(lat*rad)
  const parallel=1/c,meridian=projection==='mercator'?1/c:c
  const reference=box(0,-20,20,20,projection)
  const target=box(lat,20,hold==='angles'?20:20/c,20,projection)
  const widthRatio=target.width/reference.width,heightRatio=target.rise/reference.rise
  return {reference,target,degree:radius*rad*c,surfaceRatio:target.surface/reference.surface,
    widthRatio,heightRatio,mapRatio:widthRatio*heightRatio,
    parallel,meridian,local:parallel*meridian,small:box(lat,20,2,2,projection).factor}
}
export type Comparison=ReturnType<typeof compare>
