import data from '../../../data/reading/explore/atlantic-winter.json'

export type Site=typeof data.sites[number]
export type Comparison={row:number;peer:number;month:number;wind:number}
export const initial:Comparison={row:0,peer:1,month:1,wind:3}
export const rows=[data.sites.slice(0,5),data.sites.slice(5)]
export const name=(site:Site)=>site.name==='欢乐湾—古斯贝'?'古斯贝':site.name
export const range=(site:Site)=>Math.max(...site.temp)-Math.min(...site.temp)
export const degrees=(n:number)=>n.toFixed(1).replace('-','−')+'℃'
export const longitude=(n:number)=>n===0?'0°':(n<0?'西经 ':'东经 ')+Math.abs(n)+'°'
const integer=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max
export function valid(s:Comparison){
  return typeof s==='object'&&s!==null&&Object.keys(s).length===4&&
    integer(s.row,0,1)&&integer(s.peer,1,4)&&integer(s.month,1,12)&&integer(s.wind,0,data.wind.length-1)
}

const rad=Math.PI/180
const mercator=(lat:number)=>Math.asinh(Math.tan(lat*rad))/rad
export const x=(lon:number)=>8*(lon+77)
export const y=(lat:number)=>150-8*(mercator(lat)-mercator(50))
export function vector(i:number,month:number){
  const {longitude:lon,u,v}=data.wind[i]
  const east=u[month-1],north=v[month-1]
  const weak=Math.hypot(east,north)<.1
  const part=(n:number,positive:string,negative:string)=>(n<0?negative:positive)+' '+Math.abs(n).toFixed(2)
  const word=weak?'平均风矢量很小':part(east,'向东','向西')+'、'+part(north,'向北','向南')+' 米/秒'
  // Angles are in screen coordinates. Positive V points up on the map.
  return {lon,weak,word,rotation:Math.atan2(-north,east)/rad}
}

export function compare({row,peer,month}:Comparison){
  const coast=rows[row][0],other=rows[row][peer]
  const gap=coast.temp.map((t,i)=>t-other.temp[i])
  const current=gap[month-1]
  const connector=name(other).startsWith('比')?'较':'比'
  const sentence=name(coast)+connector+name(other)+(current>=0?'高':'低')+' '+degrees(Math.abs(current))
  const high=Math.ceil(Math.max(...gap)),low=Math.min(0,Math.floor(Math.min(...gap)))
  const position=(n:number)=>100*(high-n)/(high-low)
  return {coast,other,gap,high,low,position,sentence}
}
