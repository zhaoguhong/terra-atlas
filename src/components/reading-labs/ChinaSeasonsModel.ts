import data from '../../../data/reading/explore/china-seasons.json'

export const places=data.places
export const pairs=data.pairs.map(([a,la,ma,b,lb,mb])=>[
  {name:String(a),longitude:Number(la),month:Number(ma)},
  {name:String(b),longitude:Number(lb),month:Number(mb)},
])
export const initial={city:'beijing',pair:1}
export type Choice=typeof initial
export function valid(s:Choice){
  return !!s&&typeof s==='object'&&Object.keys(s).length===2&&places.some(p=>p.id===s.city)&&
    Number.isInteger(s.pair)&&s.pair>=0&&s.pair<pairs.length
}

const rad=Math.PI/180
export const tilt=23.44
export const declination=(longitude:number)=>Math.asin(Math.sin(tilt*rad)*Math.sin(longitude*rad))/rad
export const angle=(n:number)=>n.toFixed(1).replace('-','−')+'°'
export const temperature=(n:number)=>n.toFixed(1).replace('-','−')+'℃'
export function calculate({city,pair}:Choice){
  const place=places.find(s=>s.id===city)!
  const delta=declination(pairs[pair][0].longitude)
  const terms=pairs[pair].map(s=>({...s,temp:place.temp[s.month-1]}))
  const latitude=place.point[1]
  const minutes=Math.round(8*Math.acos(-Math.tan(latitude*rad)*Math.tan(delta*rad))/rad)
  const duration=Math.floor(minutes/60)+' 小时 '+String(minutes%60).padStart(2,'0')+' 分'
  const elevation=90-Math.abs(latitude-delta)
  const gap=terms[1].temp-terms[0].temp
  const difference=gap===0?'两个月均温相同':Math.abs(gap)<.1?'两个月均温相差不到 0.1℃':terms[1].month+' 月比 '+terms[0].month+' 月'+
    (gap>0?'暖':'冷')+' '+temperature(Math.abs(gap))
  return {place,terms,delta,duration,elevation,difference,gap}
}
