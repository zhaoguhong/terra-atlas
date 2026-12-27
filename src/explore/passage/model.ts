import text from '../../../data/reading/explore/passage.json'
import data from '../../../data/reading/explore/passage-routes.json'

export type Port = typeof text.ports[number]
export type Site = typeof text.places[number]
export type Branch = 'suez' | 'cape'
export type Filter = 'both' | Branch
export type Frame = {bounds: number[]; width: number; height: number}
export type MapPoint = {x: number; y: number}

const numbers = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:0})
export const miles = (n: number, metric: boolean) => numbers.format(metric ? n * 1.852 : n)
export const days = (n: number, speed: number) => (n / (speed * 24)).toFixed(1)
export const unit = (metric: boolean) => metric ? '公里' : '海里'
export const asset = (name: string) => import.meta.env.BASE_URL + 'explore-data/passage/' + name + '.webp'

function number(params: URLSearchParams, key: string, fallback: number, min: number, max: number) {
  const raw = params.get(key)
  if (!raw || !/^\d{1,5}$/.test(raw)) return fallback
  const n = Number(raw)
  return n >= min && n <= max ? n : fallback
}

export function parse(params: URLSearchParams) {
  const port = text.ports.find(item => item.id===params.get('port')) || text.ports[0]
  const speed = number(params,'speed',16,10,24)
  const sailed = number(params,'sailed',0,0,port.cape)
  const spot = number(params,'spot',44,0,100)
  const site = text.places.find(place=>place.id===params.get('detail')) || text.places[0]
  const raw = params.get('show')
  const show: Filter = raw==='suez' || raw==='cape' ? raw : 'both'
  return {port,speed,sailed,site,spot,show,metric:params.get('unit')==='km'}
}

function mercator(lat: number) { return Math.asinh(Math.tan(lat * Math.PI / 180)) }

export function project(frame: Frame, lon: number, lat: number): MapPoint {
  const [west,south,east,north] = frame.bounds
  const y = 'route' in frame ? (mercator(north)-mercator(lat))/(mercator(north)-mercator(south)) :
    (north-lat)/(north-south)
  return {x: (lon - west) / (east - west) * frame.width, y: y * frame.height}
}

export function position(frame: Frame, point: MapPoint) {
  return {left:point.x*100/frame.width+'%',top:point.y*100/frame.height+'%'}
}
export const coord = (p: MapPoint) => p.x.toFixed(3) + ' ' + p.y.toFixed(3)

export function sharedWater(port: Port) {
  const paths = data.routes[port.id as keyof typeof data.routes]
  return paths.suez.filter(leg => paths.cape.includes(leg)).map(name =>
    'M'+data.legs[name as keyof typeof data.legs].map(([lon,lat])=>coord(project(data.world,lon,lat))).join('L')
  ).join('')
}

export function detailShip(frame: Frame & {route: number[][]}, spot: number) {
  const route = frame.route.map(([lon,lat])=>project(frame,lon,lat))
  const sections = route.slice(1).map((to,i) => {
    const from = route[i]
    const dx = to.x - from.x, dy = to.y - from.y
    return {from,dx,dy,distance:Math.hypot(dx,dy)}
  }).filter(s => s.distance>0)
  let remaining = sections.reduce((sum,s)=>sum+s.distance,0)*spot/100
  let i=0
  while (i<sections.length-1 && remaining>sections[i].distance) {
    remaining -= sections[i].distance
    i++
  }
  const {from,dx,dy,distance} = sections[i]
  return {
    point:{x:from.x+dx*remaining/distance,y:from.y+dy*remaining/distance},
    bearing:Math.atan2(dx,-dy)
  }
}

/** Uniform progress refers to WGS84 distance along the illustration.
 * The authoritative port-to-port mileage drives elapsed time separately. */
export function track(port: Port, branch: Branch) {
  const sequence = data.routes[port.id as keyof typeof data.routes][branch]
  const points: (MapPoint & {meters: number; end: number})[] = []
  let total = 0
  let path = ''
  for (const name of sequence) {
    const reverse = name.startsWith('-')
    const src = data.legs[name.replace('-','') as keyof typeof data.legs]
    const legLength = src[src.length-1][2]
    for (const [i,[lon,lat,meters]] of (reverse?[...src].reverse():src).entries()) {
      if (i===0 && points.length>0) continue
      const location = project(data.world,lon,lat)
      path += (path?'L':'M') + coord(location)
      points.push({...location,meters:total+(reverse?legLength-meters:meters),end:path.length})
    }
    total += legLength
  }
  function at(sailed: number) {
    const travelled = Math.min(1,sailed/port[branch])*total
    let lo = 0, hi = points.length-1
    while (hi-lo>1) {
      const mid = (lo+hi)>>1
      if (points[mid].meters < travelled) lo = mid
      else hi = mid
    }
    const start = points[lo], end = points[hi]
    const t = (travelled-start.meters)/(end.meters-start.meters)
    const dx = end.x-start.x, dy = end.y-start.y
    const head = {x:start.x+t*dx,y:start.y+t*dy}
    return {head,bearing:Math.atan2(dx,-dy),progress:path.slice(0,start.end)+'L'+coord(head)}
  }
  return {path,at}
}
