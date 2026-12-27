import data from '../../../data/reading/explore/coast-measure.json' with {type:'json'}

export const {title,lead,scales,coasts,length,sources}=data
export type Coast=typeof coasts[number]
export type Scene={coast:string;km:number;reverse:boolean;step:number;circle:boolean}
export const initial:Scene={coast:'east',km:40,reverse:false,step:-1,circle:true}
export const kmText=(metres:number)=>(metres/1000).toFixed(1)
export const results=(coast:Coast,km:number,reverse:boolean)=>{
  const {marks,tail}=(reverse?coast.fromB:coast.fromA)[scales.indexOf(km)]
  return {marks,tail,total:marks.length*km*1000+tail}
}
export function valid(s:Scene){
  const coast=coasts.find(c=>c.id===s?.coast)
  return !!coast&&scales.includes(s.km)&&typeof s.reverse==='boolean'&&typeof s.circle==='boolean'&&
    Number.isInteger(s.step)&&s.step>=-1&&s.step<=results(coast,s.km,s.reverse).marks.length
}

// Projected coordinates are only for the drawing. All distances, including
// the last partial step, come from the ellipsoidal measurements.
export function trace(coast:Coast,km:number,reverse:boolean){
  const {marks,tail,total}=results(coast,km,reverse)
  const scale=400/coast.width
  const xy=([x,y]:number[])=>[x*scale,y*scale]
  const line=coast.line.map(point=>[...xy(point),point[2]])
  const at=(distance:number)=>{
    const position=reverse?length-distance:distance
    const i=line.findIndex(p=>p[2]>=position)
    if(i===0)return line[0].slice(0,2)
    const a=line[i-1],b=line[i]
    const t=(position-a[2])/(b[2]-a[2])
    return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]
  }
  const chain=[0,...marks,length]
  const points=chain.map(at)
  const legs=chain.slice(1).map((end,i)=>{
    const start=chain[i]
    const along=end-start
    const span=i===marks.length?tail:km*1000
    const middle=line.filter(p=>{
      const offset=reverse?length-p[2]:p[2]
      return offset>start&&offset<end
    }).map(p=>p.slice(0,2))
    if(reverse)middle.reverse()
    return {along,span,arc:[points[i],...middle,points[i+1]],loss:along-span}
  })
  const largest=legs.reduce((best,item,i)=>item.loss>legs[best].loss?i:best,0)
  return {coast,points,legs,largest,total,tail,scale,km,reverse}
}
export type Trace=ReturnType<typeof trace>
export const vertices=(points:number[][])=>points.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join(' ')
