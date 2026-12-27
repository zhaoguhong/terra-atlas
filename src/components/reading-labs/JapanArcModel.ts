import data from '../../../data/reading/explore/japan-arc.json' with {type:'json'}

const [west,south,east,north]=data.bounds
export const width=450
export const height=width*(north-south)/((east-west)*Math.cos((north+south)*Math.PI/360))
const x=(lon:number)=>width*(lon-west)/(east-west)
const y=(lat:number)=>height*(north-lat)/(north-south)
export const sites=data.sites.map(({name,xy:[lon,lat],trench:[tx,ty,depth,km]},index)=>({
  name,index,lon,lat,depth,km,x:x(lon),y:y(lat),end:x(tx),row:y(ty),
}))
export type Site=typeof sites[number]
export const epicentre=sites.length-1
export const initial={point:2,other:1}
export function valid(state:typeof initial){
  return !!state&&[state.point,state.other].every(i=>Number.isInteger(i)&&i>=0&&i<sites.length)
}
export function closest(px:number,py:number){
  const d=(s:Site)=>(s.x-px)**2+(s.y-py)**2
  return sites.reduce((best,s)=>d(s)<d(best)?s:best)
}
