// Beck et al. (2023), Table 1, with the corrected seasonal cutoff in V3.
// https://github.com/hylken/Koppen-Geiger_maps/blob/V3/tools.py
// This is a teaching calculation on monthly means. The official map uses
// the mode of classified ensemble members and majority spatial resampling.
const sum=(values:number[])=>values.reduce((total,value)=>total+value,0)
const half=(values:number[],april:boolean)=>april?values.slice(3,9):[...values.slice(9),...values.slice(0,3)]
// Temperatures and monthly amounts have three decimals in the local series.
// Keep comparisons exact at the boundaries even after scaling the rain.
const milli=(value:number)=>Math.round(value*1000)
export function climateClass(temperature:number[],precipitation:number[],shift=0,rainPercent=100){
  if(temperature.length!==12||precipitation.length!==12||
    !temperature.every(Number.isFinite)||!precipitation.every(p=>Number.isFinite(p)&&p>=0)||
    !Number.isInteger(shift*2)||Math.abs(shift)>10||!Number.isInteger(rainPercent)||rainPercent<0||rainPercent>200)
    throw new RangeError('Expected twelve monthly means and valid climate controls')
  const t=temperature.map(n=>milli(n+shift)),p=precipitation.map(n=>milli(n)*rainPercent)
  const april=sum(half(t,true))>sum(half(t,false))
  const summer=half(p,april),winter=half(p,!april)
  const ps=sum(summer),pw=sum(winter),total=ps+pw
  const cold=Math.min(...t),hot=Math.max(...t),months=t.filter(n=>n>10000).length
  // The V3 implementation uses a strict ratio of 2.333, approximately 70%.
  const bonus=ps*1000>pw*2333?280:pw*1000>ps*2333?0:140
  // Rain units are 1/100000 mm. Compare 12 × MAP with 12 × the
  // threshold, avoiding division by twelve for the temperature mean.
  const threshold12=sum(t)*2000+bonus*1200000
  const isDry=12*total<threshold12
  function classify(){
    if(isDry)return (24*total<threshold12?'BW':'BS')+(sum(t)>=216000?'h':'k')
    if(cold>=18000){
      if(Math.min(...p)>=6000000)return 'Af'
      return 25*Math.min(...p)+total>=250000000?'Am':'Aw'
    }
    if(hot<=10000)return hot>0?'ET':'EF'
    const drySummer=Math.min(...summer)<4000000&&3*Math.min(...summer)<Math.max(...winter)
    const dryWinter=10*Math.min(...winter)<Math.max(...summer)
    const moisture=drySummer&&(!dryWinter||ps<=pw)?'s':dryWinter?'w':'f'
    const heat=hot>=22000?'a':months>=4?'b':cold< -38000?'d':'c'
    return (cold<=0?'D':'C')+moisture+heat
  }
  return {
    code:classify(),april,months,bonus,isDry,annual:total/100000,mean:sum(t)/12000,
    cold:cold/1000,hot:hot/1000,threshold:threshold12/1200000,
    warmRain:ps/100000,coolRain:pw/100000,driest:Math.min(...p)/100000,
    warmMin:Math.min(...summer)/100000,warmMax:Math.max(...summer)/100000,
    coolMin:Math.min(...winter)/100000,coolMax:Math.max(...winter)/100000,
  }
}
