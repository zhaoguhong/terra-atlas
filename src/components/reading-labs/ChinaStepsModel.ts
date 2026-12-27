// Integer offsets from 90°E keep the two plots, keyboard stops and shared
// position on the same 0.01° samples as the full transect.
export const last=3300, span=200
export const stations=[
  {id:'step1',stage:'一级',name:'青藏高原',index:383,other:584,destination:'怒江附近',scene:1,
    note:'青藏高原平均海拔在 4,000 米以上，盛夏高处依然凉。长江和黄河都发源于高原。昆仑山在高原北缘，祁连山在东北缘，东边有龙门山，东南一带是横断山区。'},
  {id:'step2',stage:'二级',name:'四川盆地',index:1525,other:2080,destination:'三峡山地',scene:4,
    note:'第二级阶梯上的高原多在 1,000 到 2,000 米之间。四川盆地底部却大多只有 250 到 700 米，夏天比同纬度的青藏高原热得多。河水从四周汇入长江。长江穿过巫山，纬线却要从谷底翻上山脊。'},
  {id:'step3',stage:'三级',name:'湖北低地',index:2350,other:2612,destination:'大别山',scene:6,
    note:'从大兴安岭、太行山、巫山、雪峰山一线往东，地面大多低于 500 米。长江和汉江带来的泥沙在湖北堆积成江汉平原。夏季风带来丰沛的水汽，入汛后平原上低洼的田地常要排水。'},
] as const
export type Station=typeof stations[number]
export type Band={
  lat:number
  kmPerDegree:number
  heights:(number|null)[]
  cells:{jul:number|null}[]
  water:{name:string;start:number;end:number}[]
}
export type Samples={extent:number[];spacing:number;lines:Band[]}
export type View={start:number;at:number}
export const initial:View={start:-1,at:-1}
export const valid=(v:View)=>!!v&&(v.start===-1&&v.at===-1||
  Number.isInteger(v.start)&&v.start>=0&&v.start+span<=last&&
  Number.isInteger(v.at)&&v.at>=v.start&&v.at<=v.start+span)
export const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
export const centered=(at:number):View=>({start:clamp(at-span/2,0,last-span),at})
export const longitude=(index:number)=>((9000+index)/100).toFixed(2)
const digits=new Intl.NumberFormat('zh-CN')
export const metres=(n:number)=>digits.format(n)+' 米'

export function readBand(data:Samples|null){
  if(!data||data.extent?.[0]!==90||data.extent?.[2]!==123||data.spacing!==.01||
    !Array.isArray(data.lines))return
  const b=data.lines.find(line=>line?.lat===31)
  if(!b||!Array.isArray(b.heights)||b.heights.length!==last+1||
    !b.heights.every(n=>n===null||Number.isInteger(n)&&n>=0&&n<=6000)||
    !Number.isFinite(b.kmPerDegree)||b.kmPerDegree<95||b.kmPerDegree>96||
    !Array.isArray(b.water)||!b.water.every(w=>w&&typeof w.name==='string'&&Number.isFinite(w.start)&&Number.isFinite(w.end))||
    !stations.every(s=>b.heights[s.index]!==null&&b.heights[s.other]!==null&&
      Number.isFinite(b.cells?.[Math.floor(s.index/50)]?.jul)))return
  return b
}
export function waterAt(b:Band,index:number){
  const lon=(index+9000)/100
  return b.water.find(w=>w.start<=lon&&lon<=w.end)?.name
}
export function elevation(b:Band,index:number){
  const h=b.heights[index]
  return h===null?(waterAt(b,index)||'无读数'):metres(h)
}
export function measure(b:Band,start:number){
  let count=0,low=-1,high=-1,below=0,above=0
  for(let i=start;i<=start+span;i++){
    const h=b.heights[i]
    if(h===null)continue
    count++
    if(h<500)below++
    if(h>=4000)above++
    if(low===-1||h<b.heights[low]!)low=i
    if(high===-1||h>b.heights[high]!)high=i
  }
  const peak=b.heights[high]??0
  const ceiling=[100,200,500,1000,2000,3000,4000,5000,6000].find(h=>h>=peak)??6000
  return {count,low,high,below,above,ceiling}
}

export function silhouette(b:Band,start:number,end:number,top:number){
  let fill='',line='',gap=true
  // Break the ridge and close the filled land polygon independently at
  // each missing sample. Water has no assigned altitude in this dataset.
  for(let i=start;i<=end;i++){
    const z=b.heights[i]
    if(z===null)continue
    const x=i-start
    const point=x+' '+(top-z)
    if(gap)fill+='M'+x+' '+top
    line+=(gap?'M':'L')+point
    fill+='L'+point
    gap=i===end||b.heights[i+1]===null
    if(gap)fill+='L'+x+' '+top+'Z'
  }
  return {fill,line}
}
