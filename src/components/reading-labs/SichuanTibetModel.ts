import terrain from './SichuanTibetData.json'
import {chuanzang} from '../../data/route-examples.json'

export const {stops,heights,rivers,bend}=terrain
export const last=heights.length-1
export const km=new Float64Array(heights.length)
export const limits=[2,5,10,20,40]
export type Choice={base:number;reach:number;pick:number}
export type Span={east:number;west:number}
export const full={east:0,west:last}
for(let k=1;k<stops.length;k++){
  const a=stops[k-1],b=stops[k]
  for(let i=a.index;i<b.index;i++)km[i]=a.km+(b.km-a.km)*(i-a.index)/(b.index-a.index)
}
km[last]=stops[stops.length-1].km

export const presets=[
  ...stops.map(p=>({index:p.index,name:p.id==='zhubalong'?'竹巴龙 · 金沙江':p.name})),
  ...rivers.filter(r=>!stops.some(p=>p.index===r.index)).map(r=>({index:r.index,name:r.name+'谷地'})),
  {index:bend.low,name:'大拐弯附近低点'},{index:bend.high,name:'全线最高样点'},
].sort((a,b)=>a.index-b.index)
export const routeUrl=import.meta.env.BASE_URL+'routes/#'+new URLSearchParams({
  points:JSON.stringify([{name:'成都',coordinate:stops[0].point},...chuanzang]),
})
export const metres=(v:number)=>v.toLocaleString('zh-CN')+' 米'
export const mark=(i:number)=>'距成都 '+km[i].toFixed(1)+' 千米，海拔 '+metres(heights[i])
export const gap=(v:number)=>v===0?'等高':(v>0?'高 ':'低 ')+metres(Math.abs(v))

function firstAt(distance:number) {
  let lo=0,hi=km.length
  while(lo<hi){
    const m=(lo+hi)>>1
    if(km[m]<distance)lo=m+1
    else hi=m
  }
  return lo
}
export function spanAt(index:number,reach:number):Span{
  return {east:firstAt(km[index]-reach),west:firstAt(km[index]+reach+1e-8)-1}
}
export function valid(s:Choice){
  if(!s||typeof s!=='object'||Object.keys(s).length!==3||!Number.isInteger(s.base)||s.base<0||s.base>last||
    !Number.isInteger(s.pick)||!limits.includes(s.reach))return false
  const span=spanAt(s.base,s.reach)
  return s.pick>=span.east&&s.pick<=span.west
}
export function highest(base:number,end:number){
  if(end===base)return null
  const step=end>base?1:-1
  let peak=base+step
  for(let j=base+step;j!==end+step;j+=step)if(heights[j]>heights[peak])peak=j
  return peak
}
export function lowest({east,west}:Span){
  let low=east
  for(let i=east+1;i<=west;i++)if(heights[i]<heights[low])low=i
  return low
}
export function select(base:number,reach:number,west=false):Choice{
  const span=spanAt(base,reach)
  const end=(west&&base!==last)||base===0?span.west:span.east
  return {base,reach,pick:highest(base,end)!}
}
export const initial=select(stops[3].index,5)
export function atFraction(span:Span,f:number) {
  const {east,west}=span
  const d=km[west]-f*(km[west]-km[east])
  const n=firstAt(d)
  if(n>=west+1)return west
  if(n<=east)return east
  return km[n]-d<d-km[n-1]?n:n-1
}
export const left=(span:Span,i:number)=>(km[span.west]-km[i])/(km[span.west]-km[span.east])*100

// The same great-circle segments as the build step, interpolated on the
// unit sphere for coordinates. Heights always come from the original samples.
const rad=Math.PI/180
function xyz([lon,lat]:number[]){
  return [Math.cos(lat*rad)*Math.cos(lon*rad),Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad)]
}
export function coordinate(i:number) {
  const end=stops.findIndex(s=>s.index>=i)
  const b=stops[end]
  if(i===b.index)return b.point
  const a=stops[end-1],t=(i-a.index)/(b.index-a.index)
  const start=xyz(a.point),finish=xyz(b.point)
  const angle=Math.acos(start.reduce((n,v,j)=>n+v*finish[j],0))
  const [x,y,z]=start.map((v,j)=>v*Math.sin((1-t)*angle)+finish[j]*Math.sin(t*angle))
  return [Math.atan2(y,x)/rad,Math.atan2(z,Math.hypot(x,y))/rad]
}
export function mapXY(i:number) {
  const [lon,lat]=coordinate(i)
  return [(lon-91+.5/1200)/14,(31+.5/1200-lat)/2]
}
export function onMap(x:number){
  let lo=0,hi=last
  while(lo<hi){
    const mid=(lo+hi)>>1
    if(mapXY(mid)[0]>x)lo=mid+1
    else hi=mid
  }
  if(!lo)return 0
  return x-mapXY(lo)[0]<mapXY(lo-1)[0]-x?lo:lo-1
}
export const coordinates=(i:number)=>coordinate(i).map((v,j)=>v.toFixed(4)+(j?'°N':'°E')).join(' · ')
export function mapUrl(i:number){
  const [lng,lat]=coordinate(i)
  return import.meta.env.BASE_URL+'#'+new URLSearchParams({
    view:'china',lng:lng.toFixed(6),lat:lat.toFixed(6),z:'9',layers:'terrain,borders,provinces,rivers,lakes',
  })
}

export function curve(span:Span,low:number,high:number,stride=1) {
  const {east,west}=span
  const parts:string[]=[]
  const append=(n:number)=>parts.push((10*left(span,n)).toFixed(2)+','+((high-heights[n])/(high-low)*200).toFixed(2))
  append(east)
  for(let i=east+1;i<west;i+=stride){
    let min=i,max=i
    for(let j=i+1;j<i+stride&&j<west;j++){
      if(heights[j]<heights[min])min=j
      if(heights[j]>heights[max])max=j
    }
    append(Math.min(min,max))
    if(min!==max)append(Math.max(min,max))
  }
  append(west)
  return 'M'+parts.join(' ')
}
export const overview=curve(full,0,7000,25)
export function profile(span:Span) {
  const values=heights.slice(span.east,span.west+1)
  const low=Math.min(...values),high=Math.max(...values)
  const step=[100,200,500,1000,1500,2000].find(s=>Math.ceil(high/s)-Math.floor(low/s)<=5)!
  const min=Math.floor(low/step)*step
  const max=Math.max(Math.ceil(high/step)*step,min+step)
  const ticks=Array.from({length:(max-min)/step+1},(_,i)=>min+i*step)
  return {min,max,ticks,path:curve(span,min,max)}
}
