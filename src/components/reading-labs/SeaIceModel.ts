import ice from '../../../data/reading/explore/sea-ice.json'

export type Observation=number|null
export type IceKind='polar-ice'|'arctic-trend'
export const {first,last,north,south,normal,unit}=ice.series
export const years=Array.from({length:last-first+1},(_,i)=>first+i)
export const months=Array.from({length:12},(_,i)=>i+1)
const number=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1})
export const print=(n:Observation)=>n===null?'缺测':number.format(n)
export const reading=(n:Observation)=>n===null?'缺测':print(n)+' '+unit
export const difference=(n:number)=>n>0?'多 '+print(n):n<0?'少 '+print(-n):'相同'

function mean(values:Observation[]){
  const data=values.filter((n):n is number=>n!==null)
  return data.reduce((a,b)=>a+b,0)/data.length
}
const baseline=(values:Observation[])=>mean(values.slice(normal[0]-first,normal[1]-first+1))

export function cycle(data:Observation[][],year:number|null) {
  return data.map(values=>year===null?baseline(values):values[year-first])
}

export function trend(month:number){
  const values=north[month-1]
  const reference=baseline(values)
  const anomalies=values.map(n=>n===null?null:n-reference)
  // Preserve elapsed calendar years across the two gaps. Neither a missing
  // range nor a hole in the observation record is a measured zero.
  const times=years.filter((_,i)=>values[i]!==null)
  const centre=mean(times)
  const average=mean(values)
  let covariance=0,spread=0
  for(const year of times){
    const elapsed=year-centre
    covariance+=elapsed*(values[year-first]!-average)
    spread+=elapsed*elapsed
  }
  const slope=covariance/spread
  const predicted=(year:number)=>average-reference+(year-centre)*slope
  const start=predicted(first),end=predicted(last)
  const ceiling=Math.ceil(Math.max(...anomalies.map(n=>Math.abs(n??0)),Math.abs(start),Math.abs(end))/50)*50
  return {
    count:times.length,slope,start,end,reference,anomalies,values,ceiling,
    early:mean(values.slice(0,10)),late:mean(values.slice(-10)),
  }
}
