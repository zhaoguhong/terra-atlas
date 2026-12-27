import data from '../../../data/reading/explore/nile-desert.json'

export const gauges=data.stations
export const views=['青白两河','干流两站','阿斯旺前后']
export const before=Array.from({length:10},(_,i)=>1954+i)
export const after=Array.from({length:10},(_,i)=>1973+i)
export const oldMean=-1,newMean=0
export const initial={view:0,record:newMean,month:8}
export type Choice=typeof initial
export type Patch=(next:Partial<Choice>)=>void

export function valid(s:Choice){
  return !!s&&typeof s==='object'&&Object.keys(s).length===3&&[0,1,2].includes(s.view)&&
    Number.isInteger(s.month)&&s.month>=1&&s.month<=12&&
    (s.record===newMean||s.view!==2&&after.includes(s.record)||
      s.view===1&&(s.record===oldMean||before.includes(s.record)))
}
export function switchView(s:Choice,view:number){
  const next={...s,view}
  return valid(next)?next:{...next,record:newMean}
}

type Gauge=keyof typeof gauges
export const label=(year:number)=>year===oldMean?'1954—1963 同月均值':year===newMean?'1973—1982 同月均值':year+' 年'
export const format=(v:number)=>{
  const [whole,fraction]=v.toFixed(2).split('.')
  const decimals=fraction.replace(/0+$/,'')
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(decimals?'.'+decimals:'')
}

// RivDIS stores tenths of a cubic metre per second. Sum those integers so
// that the ten-year values and any tied peak months are reproducible.
function series(id:Gauge,record:number){
  const table:Record<string,number[]>=gauges[id].years
  if(record>0)return table[record]
  const keys=record===oldMean?before:after
  return table[keys[0]].map((_,i)=>keys.reduce((s,y)=>s+Math.round(10*table[y][i]),0)/100)
}
export function comparison({view,record,month}:Choice){
  const side=(id:Gauge,title:string,note:string,key=record)=>{
    const values=series(id,key),peak=Math.max(...values)
    const peaks=values.map((v,i)=>v===peak?i+1:0).filter(Boolean)
    return {id,title,note,values,peaks,value:values[month-1]}
  }
  const pair=view===0?[side('blue','青尼罗河','喀土穆站'),side('white','白尼罗河','杰贝勒奥利亚坝站')]:
    view===1?[side('dongola','栋古拉','苏丹 · 栋古拉站'),side('aswan','阿斯旺','埃及 · 阿斯旺坝站')]:
    [side('aswan','高坝蓄水前','1954—1963 年',oldMean),side('aswan','高坝蓄水后','1973—1982 年',newMean)]
  const [a,b]=pair
  const high=view===0?8000:12000
  const reading=pair.map(s=>s.title+' '+format(s.value)).join('，')+' 立方米/秒'
  return {pair,high,reading,delta:a.value-b.value}
}
export type Compared=ReturnType<typeof comparison>
