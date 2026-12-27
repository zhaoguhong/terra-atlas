import coast from './WorldGlobeCoasts.json'

export type Point = {lat:number;lon:number}
export type Kind = 'continent-globe'|'ocean-globe'
export const radians=Math.PI/180
export const best=coast.best
export const {rows,latStep,lonScale}=coast
const circle=360*lonScale
export const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
export const wrap=(angle:number)=>((angle+180)%360+360)%360-180
export const parallel=(lat:number)=>clamp(Math.round((lat+90)/latStep)-1,0,rows.length-1)
export const latitude=(lat:number)=>Math.abs(lat)+'°'+(lat>0?'N':lat<0?'S':'')
export function longitude(lon:number) {
  const n=Math.round(lon*100)/100
  return Math.abs(n)+'°'+(!n||Math.abs(n)===180?'':n>0?'E':'W')
}
export const coordinates=({lat,lon}:Point)=>latitude(lat)+' · '+longitude(lon)
export const kilometres=(km:number)=>km>0&&km<.5?'<1 千米':Math.round(km).toLocaleString('zh-CN')+' 千米'
export const percent=(fraction:number)=>fraction>0 && fraction<.0005?'<0.1%':
  fraction>.9995 && fraction<1?'>99.9%':(fraction*100).toFixed(1)+'%'
export const opposite=({lat,lon}:Point)=>({lat:-lat,lon:wrap(lon+180)})
export const poleView=({lat,lon}:Point)=>({lat:lat<0?-90:90,lon:wrap(lon-90)})

const bands=rows.map((cuts,i)=>{
  const phi=latStep*(i+1)-90
  const north=i===rows.length-1?90:phi+latStep/2
  const south=i===0?-90:phi-latStep/2
  const scale=(Math.sin(north*radians)-Math.sin(south*radians))/circle
  let length=0
  for(let j=0;j<cuts.length;j+=2)length+=cuts[j+1]-cuts[j]
  return {cuts,scale,length,tangent:Math.tan(phi*radians)}
})
const earthInHemispheres=bands.reduce((sum,b)=>sum+b.length*b.scale,0)

function overlap(cuts:number[],start:number,end:number) {
  let sum=0
  for(let i=0;i<cuts.length && cuts[i]<end;i+=2){
    if(cuts[i+1]>start)sum+=Math.min(cuts[i+1],end)-Math.max(cuts[i],start)
  }
  return sum
}

/** Integrate the part of each coastal scan facing the observer. In a latitude
 * strip only cos(lon - centre) >= -tan(lat) * tan(centreLat) is visible.
 * The weights integrate spherical area, independent of the globe image. */
export function hemispheres({lat,lon}:Point) {
  const tangent=Math.tan(lat*radians)
  const mid=(180+lon)*lonScale
  let front=0
  for(const band of bands) {
    const {cuts,scale,length}=band
    if(!length)continue
    if(Math.abs(lat)===90 && !band.tangent){front+=length*scale/2;continue}
    const limit=-band.tangent*tangent
    if(limit>=1)continue
    if(limit<=-1){front+=length*scale;continue}
    const half=Math.acos(limit)/radians*lonScale
    const left=mid-half,right=mid+half
    let visible=overlap(cuts,left,right)
    if(left<0)visible+=overlap(cuts,left+circle,circle)
    else if(right>circle)visible+=overlap(cuts,0,right-circle)
    front+=visible*scale
  }
  return {front,back:earthInHemispheres-front}
}

/** Continuous water intervals can cross the 180° seam. */
export function ring(lat:number) {
  const cuts=rows[parallel(lat)]
  const full=2*Math.PI*coast.radius*Math.cos(lat*radians)
  const land:{from:number;to:number}[]=[]
  let dry=0,longest=cuts.length?0:360
  for(let i=0;i<cuts.length;i+=2) {
    const from=(cuts[i]-circle/2)/lonScale,to=(cuts[i+1]-circle/2)/lonScale
    const next=(i+2===cuts.length?cuts[0]+circle:cuts[i+2])/lonScale-180
    dry+=cuts[i+1]-cuts[i]
    longest=Math.max(longest,next-to)
    land.push({from,to})
  }
  return {land,full,sea:full*(1-dry/circle),span:full*longest/360}
}

export function position(line:ReturnType<typeof ring>,lon:number) {
  const x=lon===180?-180:lon
  const land=line.land.some(p=>x>=p.from && x<p.to)
  const edges=line.land.flatMap(p=>[p.from,p.to])
  // A land segment may also wrap over the seam, e.g. in Siberia.
  if(edges[0]===-180 && edges[edges.length-1]===180){edges.pop();edges.shift()}
  if(!edges.length)return {land,distance:null,other:null}
  const next=edges.findIndex(p=>p>x)
  const i=next===-1?0:next
  const start=edges[i],end=edges[i+1]??edges[0]+360
  const other=wrap(start+Math.floor((end-start)*50)/100)
  return {land,distance:line.full*((start-x+360)%360)/360,other}
}

export function unproject(view:Point,x:number,y:number) {
  const z=Math.sqrt(Math.max(0,1-x*x-y*y))
  const s=Math.sin(view.lat*radians),c=Math.cos(view.lat*radians)
  const lat=Math.asin(clamp(c*y+s*z,-1,1))/radians
  const lon=wrap(view.lon+Math.atan2(x,c*z-s*y)/radians)
  return {lat,lon}
}
