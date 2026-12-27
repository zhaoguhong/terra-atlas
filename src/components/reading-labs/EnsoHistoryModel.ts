import data from './EnsoHistoryData.json'
import article from '../../../data/reading/explore/enso-history.json'

export const {first,last,index:oni,monthly}=data
export const count=oni.length
export const years=Array.from({length:last-first},(_,i)=>first+i)
export const date=(i:number)=>({year:first+Math.floor(i/12),month:(12+i%12)%12+1})
export const stamp=(i:number)=>date(i).year+'.'+String(date(i).month).padStart(2,'0')
export const period=(i:number)=>stamp(i-1)+' – '+stamp(i+1)
export const center=(i:number)=>date(i).year+' 年 '+date(i).month+' 月'
export const initial={start:1997,peer:2015,step:11}
export type Pair=typeof initial
export const valid=(s:Pair)=>s!=null&&typeof s==='object'&&Object.keys(s).length===3&&years.includes(s.start)&&years.includes(s.peer)
  &&s.start!==s.peer&&Number.isInteger(s.step)&&s.step>=0&&s.step<24

export const presets=[
  {label:'两次暖峰',state:initial},
  {label:'次年 7 月',state:{...initial,step:18}},
  {label:'一冷一暖',state:{...initial,start:1973}},
  {label:'持续偏冷',state:{start:1998,peer:2021,step:11}},
]

export const at=(year:number,step:number)=>(year-first)*12+step
export function replaceYear(s:Pair,key:'start'|'peer',value:number){
  const other=key==='start'?'peer':'start'
  return {...s,[key]:value,[other]:s[other]===value?s[key]:s[other]}
}
export function move(s:Pair,to:number):Pair{
  const i=Math.min(count-1,Math.max(0,to))
  const year=date(i).year
  // Keep the comparison in place when the pointer passes its starting year.
  const start=year===s.start+1||year===s.peer&&year>first?year-1:Math.min(year,last-1)
  return {...replaceYear(s,'start',start),step:i-at(start,0)}
}

export function anomaly(cents:number,n=2){
  return (cents>0?'+':cents<0?'−':'')+(Math.abs(cents)/100).toFixed(n)+'℃'
}
export const average=(i:number)=>Math.round((monthly[i]+monthly[i+1]+monthly[i+2])/3)
export function baseline(i:number){
  const y=date(i).year
  const from=Math.max(1936,Math.min(1996,Math.floor((y-1)/5)*5-14))
  return from+'—'+(from+29)
}

export const episodes=Array.from(data.phase,(tag,i)=>{
  const value=anomaly(data.labels[i]*10,1)
  if(tag==='.')return {tag,value,note:'未列入冷暖期'}
  let begin=i,end=i
  while(data.phase[begin-1]===tag)begin--
  while(data.phase[end+1]===tag)end++
  const type=tag==='W'?'暖期':'冷期'
  return {tag,value,note:type+' · 第 '+(i-begin+1)+' / '+(end-begin+1)+' 期'}
})

export function insight(s:Pair){
  const i=at(s.start,s.step)
  if(i>=count-3)return article.short
  if(s.start===1997&&s.peer===2015)return s.step<17?article.peaks:article.summer
  if(s.start===1973&&s.peer===2015)return article.cold
  if(s.start===1998&&s.peer===2021)return article.longCold
  return article.window
}
export function info(i:number){
  return center(i)+'为中间月，ONI '+anomaly(oni[i])+'，'+episodes[i].note
}
