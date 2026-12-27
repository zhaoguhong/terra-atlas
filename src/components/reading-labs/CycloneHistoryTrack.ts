import data from './CycloneHistoryData.json'

const rad=Math.PI/180
function distance(a:number,b:number,c:number,d:number){
  const h=Math.sin((c-a)*rad/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2
  return 12742*Math.asin(Math.sqrt(h))
}

function stage(code:string,knots:number){
  if(code==='TD')return '热带低压'
  if(code==='TS')return '热带风暴'
  if(code==='EX')return '温带气旋'
  const level=[83,96,113,137,Infinity].findIndex(k=>knots<k)
  return '一二三四五'[level]+'级飓风'
}

export const coast=data.coast
const [west,south,east,north]=data.bounds
const pad=(v:number)=>String(v).padStart(2,'0')
export const track=data.rows.map((row,i)=>{
  const [day,hour,lat,lon,knots,pressure]=row.slice(0,6).map(Number)
  const prev=data.rows[i-1]
  const interval=prev?(day-Number(prev[0]))*24+hour-Number(prev[1]):0
  const km=prev?distance(Number(prev[2]),Number(prev[3]),lat,lon):0
  const phase=stage(String(row[6]),knots)
  const wind=knots*1.852
  const speed=interval?km/interval:null
  const t=((day-6)*24+hour)/(14*24)
  const position=lat.toFixed(1)+'°N　'+(-lon).toFixed(1)+'°W'
  const date='9 月 '+day+' 日 '+pad(hour)+':00'
  const iso='2003-09-'+pad(day)+'T'+pad(hour)+':00:00Z'
  const label=date+' UTC，'+phase+(row[7]==='L'?'，登陆':'')+'，北纬 '+lat+' 度，西经 '+(-lon)+' 度，'+
    '最大持续风速每小时 '+Math.round(wind)+' 千米，中心气压 '+pressure+' 百帕，'+
    (speed===null?'首条记录，无此前移速':'此前 '+interval+' 小时中心移速每小时约 '+Math.round(speed)+' 千米')
  return {i,day,t,iso,date,label,wind,speed,pressure,knots,phase,km,interval,position,
    x:(lon-west)/(east-west),y:(north-lat)/(north-south),landfall:row[7]==='L'}
})
export type RecordPoint=(typeof track)[number]
export const last=track.length-1
export const photo=track.filter(q=>q.day===10)
export const peak=track.reduce((a,b)=>b.wind>a.wind?b:a)
export const land=track.find(q=>q.landfall)!
export const extra=track.find(q=>q.phase==='温带气旋')!
