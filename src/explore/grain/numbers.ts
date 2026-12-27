const formats=[0,1,2].map(digits=>new Intl.NumberFormat('zh-CN',{maximumFractionDigits:digits,minimumFractionDigits:digits}))
export function number(value:number,year:number){return formats[year===2020?0:1].format(value)}
export function decimal(value:number){return formats[1].format(value)}
export function percent(value:number){return formats[2].format(100*value)+'%'}
