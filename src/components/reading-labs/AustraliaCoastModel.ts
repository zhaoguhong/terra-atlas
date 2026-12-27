import data from '../../../data/reading/explore/australia-coast.json' with {type:'json'}

export const {cities,widths,picture,radius}=data
export const count=data.groups.length-1
export const all=(1<<count)-1
export type Settings={km:number;omit:number;dry:boolean}
export const defaults:Settings={km:50,omit:0,dry:false}
export const valid=(s:Settings)=>!!s&&widths.includes(s.km)&&Number.isInteger(s.omit)&&s.omit>=0&&s.omit<=all&&typeof s.dry==='boolean'

// The first group is everything outside the five circles. Distance bands
// are disjoint and end with a catch-all beyond the largest threshold.
const groups=data.groups.map(series=>series.map(values=>{
  let running=0
  return values.map(value=>(running+=value))
}))
export function estimate(km:number,omit=0){
  const index=widths.indexOf(km)
  function sum(field:number){
    let coast=0,total=0
    groups.forEach((series,i)=>{
      if(i&&omit&(1<<(i-1)))return
      coast+=series[field][index]
      total+=series[field][widths.length]
    })
    return {coast,total,share:coast/total}
  }
  return {people:sum(0),surface:sum(1)}
}
export function decode(){
  const encoded=atob(picture.runs)
  const cells=new Uint8Array(picture.height*picture.width)
  let index=0
  for(let i=0;i<encoded.length;i+=2){
    const end=index+encoded.charCodeAt(i)
    cells.fill(encoded.charCodeAt(i+1),index,end)
    index=end
  }
  return cells
}
