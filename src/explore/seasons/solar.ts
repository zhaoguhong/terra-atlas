import {daylightHours} from '../../lib/earth.ts'

const rad = Math.PI / 180
export const standardTilt = 23.44
const noon = Date.UTC(2025,0,1,12)
const j2000 = Date.UTC(2000,0,1,12)
const dayMs = 86400000
const limit = (v: number) => Math.max(-1,Math.min(1,v))
export const landmarks = [
  {day:79,name:'春分',longitude:0},
  {day:172,name:'夏至',longitude:90},
  {day:265,name:'秋分',longitude:180},
  {day:355,name:'冬至',longitude:270},
]

// USNO approximate solar coordinates. For the four landmark dates, use the
// exact equinox or solstice position instead of the 12 UT approximation.
export const year = Array.from({length:365},(_,i) => {
  const d = (noon-j2000)/dayMs+i
  const g = (357.529+.98560028*d)*rad
  const q = 280.459+.98564736*d
  const event = landmarks.find(a=>a.day===i+1)
  const longitude = event?.longitude ?? (q+1.915*Math.sin(g)+.020*Math.sin(2*g))%360
  const time = new Date(noon+i*dayMs)
  const date = time.toISOString().slice(5,10)
  const name = (time.getUTCMonth()+1)+' 月 '+time.getUTCDate()+' 日'
  return {day:i+1,date,name,event,longitude}
})
export type SolarDate = typeof year[number]
export const monthStarts = year.filter(day=>day.date.endsWith('-01'))

// City reference coordinates from the atlas monthly climate site list.
export const locations = [
  {id:'beijing',label:'北京',lat:39.9042,lon:116.4074},
  {id:'harbin',label:'哈尔滨',lat:45.7569,lon:126.6424},
  {id:'xian',label:'西安',lat:34.3416,lon:108.9398},
  {id:'shanghai',label:'上海',lat:31.2304,lon:121.4737},
  {id:'wuhan',label:'武汉',lat:30.5928,lon:114.3055},
  {id:'guangzhou',label:'广州',lat:23.1291,lon:113.2644},
  {id:'haikou',label:'海口',lat:20.031,lon:110.3312},
  {id:'reykjavik',label:'雷克雅未克',lat:64.1466,lon:-21.9426},
  {id:'oslo',label:'奥斯陆',lat:59.9139,lon:10.7522},
  {id:'london',label:'伦敦',lat:51.5074,lon:-.1276},
  {id:'tokyo',label:'东京',lat:35.6895,lon:139.6917},
  {id:'singapore',label:'新加坡',lat:1.3521,lon:103.8198},
  {id:'nairobi',label:'内罗毕',lat:-1.2921,lon:36.8219},
  {id:'sydney',label:'悉尼',lat:-33.8688,lon:151.2093},
  {id:'cape-town',label:'开普敦',lat:-33.9249,lon:18.4241},
  {id:'melbourne',label:'墨尔本',lat:-37.8136,lon:144.9631},
  {id:'vostok',label:'东方站',lat:-78.46628,lon:106.80003},
]
export const parallels = [
  {id:'north',label:'北极',lat:90},
  {id:'arctic',label:'北极圈',lat:66.56},
  {id:'cancer',label:'北回归线',lat:23.44},
  {id:'equator',label:'赤道',lat:0},
  {id:'capricorn',label:'南回归线',lat:-23.44},
  {id:'antarctic',label:'南极圈',lat:-66.56},
  {id:'south',label:'南极',lat:-90},
]
function numeric(value: string|null,min: number,max: number) {
  if (!value || !/^-?\d+(?:\.\d+)?$/.test(value)) return null
  const n = Number(value)
  return n>=min && n<=max ? Number(n.toFixed(2)) : null
}
export function readSeason(params: URLSearchParams) {
  const date = year.find(d=>d.date===params.get('date')) ?? year[171]
  const tilt = numeric(params.get('tilt'),0,45) ?? standardTilt
  const custom = numeric(params.get('lat'),-90,90)
  const id = params.get('place')
  const city = locations.find(site=>site.id===id)
  const place = city ?? parallels.find(site=>site.id===id) ?? locations[0]
  return {date,tilt,place:custom===null ? place : null,lat:custom ?? place.lat,lon:city?.lon ?? locations[0].lon}
}
export const latitude = (v: number) => Math.abs(v)<1e-6 ? '赤道' : (v>0 ? '北纬 ' : '南纬 ')+degrees(Math.abs(v),2)
export function degrees(v: number,precision=1) {
  const n = Number(v.toFixed(precision))
  return (n<0?'−':'')+Math.abs(n)+'°'
}
export function solarPosition(date: SolarDate,tilt: number) {
  const lambda = date.longitude*rad, obliquity = tilt*rad
  const sin = Math.sin(obliquity)
  const dec = Math.asin(limit(sin*Math.sin(lambda)))/rad
  // View the Earth along its terminator, with the Sun on the left and
  // orbital north up. The spin axis in this frame has components
  // (-sin(e)*sin(lambda), cos(e), sin(e)*cos(lambda)).
  const viewLat = Math.asin(limit(sin*Math.cos(lambda)))/rad
  const rotation = Math.atan2(-sin*Math.sin(lambda),Math.cos(obliquity))/rad
  return {declination:Math.abs(dec)<1e-9?0:dec,viewLat,rotation}
}

export function sunlight(lat: number,dec: number) {
  const pole = Math.abs(lat)===90
  const noon = 90-Math.abs(lat-dec)
  // At a pole on the equinox the Sun is on the ideal horizon all day.
  const hours = pole && dec===0 ? null : noon<=1e-9 ? 0 :
    Math.abs(lat+dec)>=90-1e-9 ? 24 : daylightHours(lat,dec)
  const state = hours===null?'地平线上':hours===24?'极昼':hours===0?'极夜':''
  return {noon,hours,pole,state}
}
export type Daylight = ReturnType<typeof sunlight>
export function duration(hours: number|null) {
  if (hours===null) return '全天在地平线上'
  const n = Math.round(hours*60)
  if (n===1440 && hours<24) return '接近 24 小时'
  if (!n && hours>0) return '不足 1 分钟'
  return (n>=60 || n===0 ? Math.floor(n/60)+' 小时':'')+(n%60 ? (n>=60?' ':'')+n%60+' 分':'')
}
export function localTime(hours: number) {
  const mins = Math.round(hours*60)
  return String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0')
}
export function sunTimes(v: Daylight) {
  if (v.hours===null) return '太阳中心贴着地平线'
  if (v.hours===24) return '极昼，全天有阳光'
  if (v.hours===0) return '极夜，太阳没有升起'
  return localTime(12-v.hours/2)+' 日出　'+localTime(12+v.hours/2)+' 日落'
}
