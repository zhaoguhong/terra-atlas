// Rain depths are in mm over the same unit area. Use the single-event,
// no-evaporation case of a deficit followed by a constant loss rate.
export const rainDepth=60
export const durations=[.5,1,2,4,6]
export const surfaces=[
  {name:'较干的草坡',space:20,limit:10},
  {name:'雨后的耕地',space:5,limit:5},
  {name:'裂隙上的薄土',space:5,limit:30},
  {name:'不透水路面',space:0,limit:0},
]
export type RainInput={hours:number; space:number; limit:number}
export function isRain(input:RainInput){
  return durations.includes(input.hours)&&[input.space,input.limit].every(n=>Number.isInteger(n)&&n>=0&&n<=60&&n%5===0)
}
export function balance({hours,space,limit}:RainInput){
  const rate=rainDepth/hours
  const stored=Math.min(space,rainDepth)
  const remaining=rainDepth-stored
  const drainage=remaining*Math.min(rate,limit)/rate
  const runoff=remaining-drainage
  const firstMinute=runoff>0?stored*hours*60/rainDepth:null
  return {rate,stored,drainage,runoff,firstMinute}
}

// A freely draining linear store. Difference successive volumes to obtain
// the discharge over a whole day, not the instantaneous rate at its end.
export const initialVolume=1000
export const halves=[3,12]
export const lastDay=60
export function release(day:number,half:number){
  const left=initialVolume*2**(-day/half)
  const today=day>0?initialVolume*2**(-(day-1)/half)-left:0
  return {left,today,total:initialVolume-left}
}

export const lastYear=50
// Million m³ and tonnes. Evaporation removes water only. Fresh inflow
// mixes with the lake before a well-mixed fraction leaves at year end.
export const lakeVolume=100
export const inflow=20
export const inputSalt=4000
export const initialSalt=20000
export function lakeHistory(percent:number){
  const evaporated=inflow*percent/100
  const outlet=inflow-evaporated
  const states=[{year:0,mass:initialSalt,saltOut:0,concentration:initialSalt/lakeVolume/1000}]
  for(let year=1;year<=lastYear;year++){
    const before=states[year-1].mass+inputSalt
    const saltOut=before*outlet/(lakeVolume+outlet)
    const mass=before-saltOut
    states.push({year,mass,saltOut,concentration:mass/lakeVolume/1000})
  }
  return {evaporated,outlet,states}
}
