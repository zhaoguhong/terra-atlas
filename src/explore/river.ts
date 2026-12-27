import type {FeatureCollection,LineString} from 'geojson'
import terrain from '../../data/reading/explore/terrain.json' with {type:'json'}
import copy from '../../data/reading/explore/yangtze.json' with {type:'json'}

export const relief=terrain.maps['yangtze.webp']
const [left,top,right,bottom]=relief.extent
const rad=Math.PI/180
const radius=6371.0088
export type Branch='main'|'han'
export type Stop=keyof typeof copy.stations
export type Reaches=FeatureCollection<LineString,{branch:Branch;from:Stop;to:Stop;km:number}>
type Planar={x:number;y:number}
type Sample=Planar&{lon:number;lat:number;km:number;px:number}
type Reach=Reaches['features'][number]
export type Channel=ReturnType<typeof channel>
export type Waterways=ReturnType<typeof waterways>
export type Marker=Channel['markers'][number]

export function project(lon:number,lat:number):Planar{
  return {
    x:((lon+180)/360-left)/(right-left)*relief.width,
    y:((1-Math.asinh(Math.tan(lat*rad))/Math.PI)/2-top)/(bottom-top)*relief.height
  }
}
export function surfaceDistance(a:{lon:number;lat:number},b:{lon:number;lat:number}){
  const chord=Math.sin(rad*(b.lat-a.lat)/2)**2+Math.cos(rad*a.lat)*Math.cos(rad*b.lat)*Math.sin(rad*(b.lon-a.lon)/2)**2
  return 2*radius*Math.asin(Math.sqrt(Math.min(1,chord)))
}

// Use centre-line distances from the unsimplified input for station
// totals. Interpolate between the displayed vertices within each reach.
function channel(reaches:Reach[]){
  const points:Sample[]=[]
  const markers:(Sample&{id:Stop})[]=[]
  let total=0,px=0
  for(const {geometry,properties:{from,to,km}} of reaches){
    let span=0
    const segment:Sample[]=[]
    for(const [lon,lat] of geometry.coordinates){
      const {x,y}=project(lon,lat)
      const prev=segment.at(-1)
      if(prev){
        span+=surfaceDistance(prev,{lon,lat})
        px+=Math.hypot(x-prev.x,y-prev.y)
      }
      segment.push({x,y,lon,lat,px,km:span})
    }
    if(!span||!(km>0))throw new Error('这段河道缺少长度')
    markers.push({...segment[0],id:from,km:total})
    for(let i=points.length?1:0;i<segment.length;i++){
      const p=segment[i]
      points.push({...p,km:total+km*p.km/span})
    }
    total+=km
    points.at(-1)!.km=total
    if(reaches.at(-1)!.properties.to===to)markers.push({...points.at(-1)!,id:to})
  }
  const path='M'+points.map(p=>p.x.toFixed(2)+' '+p.y.toFixed(2)).join('L')
  return {points,markers,path,total,px}
}

export function waterways(input:Reaches){
  const trunk=input.features.filter(f=>f.properties.branch==='main')
  const tributary=input.features.filter(f=>f.properties.branch==='han')
  const confluence=trunk.findIndex(f=>f.properties.from==='wuhan')
  if(confluence<1||!tributary.length)throw new Error('没有找到两河交点')
  const main=channel(trunk)
  const han=channel([...tributary,...trunk.slice(confluence)])
  const junction=main.markers[confluence]
  return {main,han,junction,markers:[...main.markers,...han.markers.slice(0,tributary.length)]}
}

export function position(route:Channel,km:number) {
  const samples=route.points
  if(km<=0)return samples[0]
  if(km>=route.total)return samples.at(-1)!
  let lo=0,hi=samples.length-1
  while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(samples[mid].km<=km)lo=mid
    else hi=mid
  }
  const a=samples[lo],b=samples[hi]
  const t=(km-a.km)/(b.km-a.km)
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,px:a.px+(b.px-a.px)*t,
    lon:a.lon+(b.lon-a.lon)*t,lat:a.lat+(b.lat-a.lat)*t,km}
}

export function resolveView(collection:Waterways,params:URLSearchParams){
  const id=params.get('stop')
  const branch:Branch=params.get('route')==='han'||id&&!collection.main.markers.some(m=>m.id===id)&&collection.han.markers.some(m=>m.id===id)?'han':'main'
  const path=collection[branch]
  let km=path.markers.find(m=>m.id===id)?.km??0
  const progress=params.get('km')
  if(progress&&Number.isFinite(Number(progress)))km=Math.min(path.total,Math.max(0,Number(progress)))
  const index=Math.max(0,path.markers.filter(m=>m.km<=km).length-1)
  return {branch,path,km,index,station:path.markers[index],point:position(path,km)}
}

export function downstream(collection:Waterways,from:Stop,to:Stop){
  for(const branch of ['main','han'] as const){
    const {markers}=collection[branch]
    const start=markers.findIndex(s=>s.id===from)
    const end=markers.findIndex(s=>s.id===to)
    if(start!==-1&&end>start)return {branch,km:markers[end].km-markers[start].km,markers:markers.slice(start,end+1)}
  }
  return null
}

/** Answers form a continuous prefix of the route questions. A link can
 * revisit any answered question or continue at the first unanswered one. */
export function riverQuiz(params:URLSearchParams) {
  const raw=params.get('answers')||''
  const answers=raw.length<=copy.challenges.length&&/^[yn]*$/.test(raw)?raw:''
  const requested=params.get('question')||''
  const index=/^[1-9]\d?$/.test(requested)?Number(requested)-1:0
  return {answers,index:Math.min(index,answers.length,copy.challenges.length-1)}
}

// For a map click, measure from the segment itself. A river bend can be much
// longer than the distance between two stations on the screen.
export function closestReach(route:Channel,target:Planar){
  let distance=Infinity,km=0
  for(let i=1;i<route.points.length;i++){
    const a=route.points[i-1],b=route.points[i]
    const dx=b.x-a.x,dy=b.y-a.y
    const u=Math.min(1,Math.max(0,((target.x-a.x)*dx+(target.y-a.y)*dy)/(dx*dx+dy*dy||1)))
    const d=(target.x-a.x-dx*u)**2+(target.y-a.y-dy*u)**2
    if(d<distance){distance=d;km=a.km+(b.km-a.km)*u}
  }
  return {km,distance:Math.sqrt(distance)}
}
