import data from '../../../data/reading/explore/sahara-amazon.json' with {type:'json'}

export const sites=data.sites
export type Site=typeof sites[number]
export const measures=['rain','water','omega'] as const
export type Measure=typeof measures[number]
export type Season={month:number;measure:Measure}
export const initial:Season={month:3,measure:'rain'}
export function valid(s:Season){
  return !!s&&Number.isInteger(s.month)&&s.month>=1&&s.month<=12&&measures.includes(s.measure)
}
export const monthAt=(ratio:number)=>Math.min(12,Math.max(1,Math.floor(12*ratio)+1))
export const labels={rain:'月降水',water:'整层水汽',omega:'中层升降'}
export const thresholds={rain:[0,1,10,50,100,200],water:[0,10,20,30,40,50]}
export function level(key:Measure,value:number){
  if(key==='omega')return value<0?'up':'down'
  return thresholds[key].filter(threshold=>value>=threshold).length-1
}
export function cell(n:number){
  return n===0?'0':n<10?n.toFixed(1):String(Math.round(n))
}
export function value(key:Measure,n:number){
  if(key==='omega')return (n<0?'上升 −':'下沉 +')+Math.abs(n).toFixed(3)+' 帕/秒'
  return n.toFixed(1)+' 毫米'
}
export function position([lon,lat]:number[]){
  return (lat<0?'南纬':'北纬')+' '+Math.abs(lat)+'°，'+(lon<0?'西经':'东经')+' '+Math.abs(lon)+'°'
}
export const summary=({month,measure}:Season)=>month+' 月，'+labels[measure]+'。'+sites.map(
  site=>site.name+' '+value(measure,site[measure][month-1])).join('，')

// The notes link different variables at the same time of year. No conversion
// between column water, pressure velocity and surface precipitation is implied.
export function note({month,measure}:Season){
  const [desert,sahel,forest]=sites
  const gap=Math.abs(forest.rain[month-1]-sahel.rain[month-1]).toFixed(1)
  if(measure==='omega'){
    if(month===7)return '尼亚美的雨量已超过马瑙斯，中层空气的上升却比马瑙斯弱。光凭一个高度的空气升降，很难猜出雨量。'
    if(month===8)return '尼亚美的中层空气从 7 月起转为上升，8 月升得最快。马瑙斯全年都偏上升，这个月的上升最弱。'
    if(month===9)return '尼亚美和马瑙斯的中层空气都偏上升。尼亚美已过了升得最快的 8 月，马瑙斯的上升又开始增强。'
    if(month!==6&&month!==10)return '因萨拉赫和尼亚美中层空气平均下沉，马瑙斯偏上升。尼亚美的箭头到了 7 月会转向。'
  }
  if(measure==='water'){
    if(month===7)return '尼亚美上空的水汽量已和马瑙斯相差不到 1 毫米，月降水却多了 '+gap+' 毫米。'
    if(month===8)return '尼亚美到了全年水汽最多的月份，马瑙斯却到了全年最少的时候。两地的水汽相差约 4 毫米，雨量却相差约 91 毫米。'
    if(month===6)return '尼亚美上空的水汽已接近 40 毫米。即使这个月的中层空气平均偏下沉，仍有约 62 毫米降水。'
  }
  switch(month){
    case 1:case 2:case 11:case 12:
      return '尼亚美的降水格点值为零，中层空气平均下沉。马瑙斯上空的水汽仍超过尼亚美的两倍。'
    case 3:
      return '马瑙斯上空常有约 '+Math.round(forest.water[2])+' 毫米水汽，当月却下了约 '+Math.round(forest.rain[2])+' 毫米雨。风和地表蒸发不断补进水汽。'
    case 4:case 5:
      return '尼亚美上空的水汽已经超过 1 月的两倍。中层空气仍偏下沉，雨量远低于盛夏。'
    case 6:
      return '尼亚美中层空气平均下沉，地面仍收到约 '+Math.round(sahel.rain[5])+' 毫米雨。大片地区的月平均值会掩盖局地雷雨里的强烈上升。'
    case 7:case 8:
      return '尼亚美比马瑙斯多下了 '+gap+' 毫米。两地的中层空气都偏上升，因萨拉赫仍偏下沉。'
    case 9:
      return '马瑙斯又比尼亚美多下了 '+gap+' 毫米。因萨拉赫上空的水汽达到全年最多，月降水却只有 '+desert.rain[8].toFixed(1)+' 毫米。'
    default:
      return '尼亚美的月降水已不到 10 毫米。中层空气还有微弱的上升趋势，单看升降方向猜不出雨量。'
  }
}
