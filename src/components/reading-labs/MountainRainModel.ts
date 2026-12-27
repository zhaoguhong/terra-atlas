import data from '../../../data/reading/explore/mountain-rain.json' with {type:'json'}

export const {grid,cells,sites}=data
export const seasons=[
  {name:'全年',months:[0,1,2,3,4,5,6,7,8,9,10,11]},
  {name:'夏季 · 12 至 2 月',months:[11,0,1]},
  {name:'秋季 · 3 至 5 月',months:[2,3,4]},
  {name:'冬季 · 6 至 8 月',months:[5,6,7]},
  {name:'春季 · 9 至 11 月',months:[8,9,10]},
]
export const pairs=['山谷与盆地','东西两座机场']
export const initial={pair:0,season:0,gridded:false}
export type Choice=typeof initial
export function valid(v:Choice){
  return !!v&&Number.isInteger(v.pair)&&v.pair>=0&&v.pair<pairs.length&&
    Number.isInteger(v.season)&&v.season>=0&&v.season<seasons.length&&typeof v.gridded==='boolean'
}

const total=(values:number[],season:number)=>seasons[season].months.reduce((n,i)=>n+values[i],0)
export const millimetres=(x:number)=>x.toFixed(1)+' 毫米'
export const days=(x:number)=>x.toFixed(1)+' 天'
export const limits=(season:number)=>season?[0,150,300,600,900]:[0,600,1200,2400,3600]
export const region=(cell:number)=>({
  lat:grid.north-(Math.floor(cell/grid.width)+.5)*grid.interval,
  lon:grid.west+(cell%grid.width+.5)*grid.interval,
})
export function rainfall(i:number,season:number){
  const row=cells[i].rain
  return row===null?null:total(row,season)
}
export function comparison({pair,season}:Choice){
  return sites.slice(pair*2,pair*2+2).map(site=>{
    const lon=(site.lon-grid.west)/grid.interval
    const lat=(grid.north-site.lat)/grid.interval
    return {
      ...site, x:lon/grid.width, y:lat/grid.height,
      depth:season?total(site.rain,season):site.yearRain,
      wet:season?total(site.days,season):site.yearDays,
      estimate:rainfall(site.cell,season),
    }
  })
}
export type Station=ReturnType<typeof comparison>[number]

const ratio=(x:number,y:number)=>(x/y).toFixed(1)
export function insight({pair,season,gridded}:Choice,[a,b]:Station[]){
  if(gridded){
    if(a.estimate===null||b.estimate===null)
      return '霍基蒂卡机场离格子的东边界不到 2 千米。机场有实测记录，它所在的沿海格却缺少降水估计。'
    return '换成半度格，两地的雨量比从测站的 '+ratio(a.depth,b.depth)+' 倍变成约 '+
      ratio(a.estimate,b.estimate)+' 倍。库克山站所在格包含了山谷和高山。'
  }
  const rain=ratio(a.depth,b.depth)
  const count=ratio(a.wet,b.wet)
  return a.name+'的雨量约为'+b.name+'的 '+rain+' 倍，降水日数约为 '+count+' 倍。'+
    (season===0?'雨日较多，还解释不了全部差距。':
      pair?'两座机场中，西边的霍基蒂卡在四季里都下了更多的雨。':
      '两站海拔只差 32 米，库克山站更靠近主山脊。')
}
