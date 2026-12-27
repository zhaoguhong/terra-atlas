import {solarPosition,standardTilt,year} from '../../explore/seasons/solar'
import {solarTimeOffsetMinutes} from '../../lib/earth'

export {year}
const rad=Math.PI/180
const integer=(value:number,lo:number,hi:number)=>Number.isInteger(value)&&value>=lo&&value<=hi
const dayInYear=(day:number)=>integer(day,1,365)
export const shadowStart={lat:3990,day:172}
export const clockStart={a:12017,b:10655,day:42,minute:720}
export type ShadowState=typeof shadowStart
export type ClockState=typeof clockStart
export const validShadow=(s:ShadowState)=>s!=null&&typeof s==='object'&&Object.keys(s).length===2
  &&integer(s.lat,-8900,8900)&&dayInYear(s.day)
export const validClock=(s:ClockState)=>s!=null&&typeof s==='object'&&Object.keys(s).length===4
  &&integer(s.a,7000,14000)&&integer(s.b,7000,14000)&&dayInYear(s.day)&&integer(s.minute,0,1439)

export const sampleLatitudes=[
  {lat:3990,name:'北京'},{lat:2003,name:'海口'},{lat:-3781,name:'墨尔本'},
  {lat:0,name:'赤道'},{lat:2344,name:'北回归线'},{lat:6656,name:'北极圈'},
]
export const latName=(v:number)=>v===0?'赤道':(v>0?'北纬 ':'南纬 ')+Number(Math.abs(v).toFixed(2))+'°'
export const lonName=(n:number)=>'东经 '+n/100+'°'
export function angle(d:number){
  const abs=Number(Math.abs(d).toFixed(2))
  if(Math.abs(d)<1e-8)return '0°'
  if(abs===0)return d<0?'略低于 0°':'略高于 0°'
  return (d<0?'−':'')+abs+'°'
}
export function length(m:number){
  if(!m)return '0 米'
  if(m<.001)return '不足 1 毫米'
  if(m<.01)return (m*1000).toFixed(1)+' 毫米'
  if(m<1)return (m*100).toFixed(1)+' 厘米'
  if(m>=1000)return '至少 1 千米'
  return m.toFixed(m<10?2:m<100?1:0)+' 米'
}

// The altitude and the side of the meridian must come from the same
// unrounded declination. A zero-length footprint and no sunlight differ.
export function measure({lat,day}:ShadowState){
  const {declination}=solarPosition(year[day-1],standardTilt)
  const difference=lat/100-declination
  const height=90-Math.abs(difference)
  const horizon=Math.abs(height)<1e-8
  const zenith=Math.abs(difference)<1e-8
  const visible=height>1e-8
  const sign=zenith?0:Math.sign(difference)
  const size=visible?(zenith?0:Math.tan(Math.abs(difference)*rad)):null
  const direction=horizon?'贴地平线':!visible?'极夜':zenith?'直射':sign>0?'影朝北':'影朝南'
  const word=size===null?horizon?'无有限影长':'无阳光':length(size)
  return {declination,difference,height,horizon,zenith,visible,size,direction,word,sign}
}
export type Reading=ReturnType<typeof measure>

export const pairs=[
  {a:12017,b:10655,name:'杭州与重庆'},
  {a:11641,b:8762,name:'北京与乌鲁木齐'},
  {a:12000,b:10500,name:'相隔 15°'},
]
const cities:Record<number,string>={12017:'杭州',10655:'重庆',11641:'北京',8762:'乌鲁木齐'}
export const dateKeys=[42,105,307]
const reference=Date.UTC(2025,0,1)-Date.UTC(2000,0,1,12)

// USNO: E = q/15 − RA in hours. Wrap the angular difference before
// converting to minutes; q counts several full revolutions since J2000.
export function equation(day:number,minute:number){
  const d=reference/86400000+day-1+(minute-480)/1440
  const g=(357.529+.98560028*d)*rad
  const q=280.459+.98564736*d
  const l=(q+1.915*Math.sin(g)+.020*Math.sin(2*g))*rad
  const e=(23.439-.00000036*d)*rad
  const ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l))/rad
  return ((q-ra+180)%360-180)*4
}

const pad=(v:number)=>String(v).padStart(2,'0')
export const hm=(minute:number)=>pad(Math.floor(minute/60))+':'+pad(minute%60)
export function span(seconds:number){
  const m=Math.floor(seconds/60),s=seconds%60
  return [m>=60?Math.floor(m/60)+' 小时':'',m%60?m%60+' 分':'',s?s+' 秒':''].filter(Boolean).join(' ')
}
export function local(lon:number,day:number,minute:number){
  const offset=solarTimeOffsetMinutes(lon/100-120)
  const seconds=Math.round((minute+offset)*60)
  const total=(seconds+86400)%86400
  const date=seconds<0?'前一天':seconds>=86400?'后一天':'当天'
  const time=hm(Math.floor(total/60))+':'+pad(total%60)
  // Solve t + longitude correction + equation of time(t) = 12:00.
  let noon=720-offset
  for(let i=0;i<3;i++)noon=720-offset-equation(day,noon)
  return {city:cities[lon],lon,offset,seconds,total,date,time,noon:Math.round(noon)}
}
export type PlaceTime=ReturnType<typeof local>
