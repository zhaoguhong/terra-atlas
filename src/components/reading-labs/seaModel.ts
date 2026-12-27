import data from './seafloor.json' with {type:'json'}

export const lines=data.lines
export type Profile=typeof lines.east
export type ProfileKey=keyof typeof lines
export const clamp=(n:number,max:number)=>Math.max(0,Math.min(max,Math.round(n)))
export const fmt=(n:number)=>Math.round(n).toLocaleString('zh-CN')
export const distance=(line:Profile,index:number)=>fmt(index*line.stepKm)+' 公里'
export const atLongitude=(line:Profile,index:number)=>line.west+index/60
export const lengthOf=(line:Profile)=>distance(line,line.heights.length-1)
export const longitude=(n:number)=>(n<0?'西经 ':'东经 ')+Math.abs(n).toFixed(2)+'°'
export const latitude=(line:Profile)=>'北纬 '+line.lat.toFixed(3).replace(/0$/,'')+'°'
export const nearest=(line:Profile,pct:number)=>clamp(pct*(line.heights.length-1),line.heights.length-1)
export function firstReach(line:Profile,depth:number){
  return line.heights.findIndex(h=>-h>=depth)
}
export function extremes(line:Profile){
  const low=Math.min(...line.heights),high=Math.max(...line.heights)
  return {deepest:line.heights.indexOf(low),highest:line.heights.indexOf(high)}
}

const island=lines.taiwan.heights
const firstLand=island.findIndex(h=>h>=0)
const lastLand=island.length-1-[...island].reverse().findIndex(h=>h>=0)
export const offshoreMax=Math.min(firstLand,island.length-1-lastLand)-1
export const offshorePosition=(km:number)=>clamp(km/lines.taiwan.stepKm-.5,offshoreMax)
export function offshore(n:number){
  const offset=clamp(n,offshoreMax)
  return {west:firstLand-1-offset,east:lastLand+1+offset,km:(offset+.5)*lines.taiwan.stepKm}
}
export function shoreOffset(index:number){
  return clamp(Math.max(firstLand-1-index,index-lastLand-1),offshoreMax)
}

export function geography(strait:boolean){
  const bounds=strait?[116.5,21,124.2,26]:[106,14,133,42]
  const [west,south,east,north]=bounds
  const x=(lon:number)=>+(300*(lon-west)/(east-west)).toFixed(1)
  const ratio=300/(east-west)/Math.cos((south+north)*Math.PI/360)
  const y=(lat:number)=>+((north-lat)*ratio).toFixed(1)
  const d=(strait?data.strait:data.coast).map(ring=>'M'+ring.map(p=>x(p[0])+','+y(p[1])).join('L')+'Z').join('')
  return {x,y,d,height:y(south)}
}
