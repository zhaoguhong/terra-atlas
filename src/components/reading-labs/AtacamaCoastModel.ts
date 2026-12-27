import data from '../../../data/reading/explore/atacama-coast.json' with {type:'json'}

const sum=(n:number[])=>n.reduce((s,v)=>s+v,0)
export const cells=13
export const samples=30
export const width=cells*samples
export const mm=(n:number)=>Math.round(n)+' 毫米'
export const heightY=(metres:number)=>55-metres/100
export const rainY=(amount:number)=>218-amount/12
export const indexAt=(fraction:number)=>Math.max(0,Math.min(cells-1,Math.floor(fraction*cells)))

function rain(months:number[]|null){
  if(!months)return null
  // Round only after summing. The austral summer spans the ends of the year.
  const year=sum(months),summer=sum([months[11],months[0],months[1]])
  return {year,summer,winter:sum(months.slice(5,8)),share:Math.round(100*summer/year)}
}

export const rows=data.rows.map(({latitude,station,stationIndex,months,heights})=>({
  latitude:-latitude,station,stationIndex,
  line:heights.map((z,i)=>(i?'L':'M')+(i+.5)+' '+heightY(z).toFixed(3)).join(''),
  cells:months.map((m,i)=>{
    const segment=heights.slice(samples*i,samples*(i+1))
    return {
      index:i,lon:70.75-i*.5,low:Math.round(Math.min(...segment)),
      high:Math.round(Math.max(...segment)),rain:rain(m),
    }
  }),
}))
export type Section=typeof rows[number]
export type Sample=Section['cells'][number]
export const initial={row:0,cell:rows[0].stationIndex}
export function valid(s:typeof initial){
  return !!s&&Number.isInteger(s.row)&&s.row>=0&&s.row<rows.length&&
    Number.isInteger(s.cell)&&s.cell>=0&&s.cell<cells
}

const metres=(n:number)=>n<0?'−'+Math.abs(n):String(n)
export const elevations=(s:Sample)=>metres(s.low)+' 至 '+metres(s.high)+' 米'
export const description=(s:Sample)=>'西经 '+s.lon+'°，沿线高程 '+elevations(s)+'，'+
  (s.rain?'年降水约 '+mm(s.rain.year)+'，夏季约 '+mm(s.rain.summer):'该格缺少降水资料')
