// Inputs describe two independent teaching scenarios. Time is in minutes,
// discharge in m³/s, depths in mm, areas in m² and volumes in m³.
export const rainfall = 50
export const catchment = 1_000_000
export const directVolume = rainfall / 1000 * catchment * .5
export const travelLimit = 120
export const durations = [30,60,120,240] as const
export type Duration = typeof durations[number]
export const lastMinute = travelLimit + durations[durations.length-1]

const clamp = (x: number, limit: number) => Math.min(limit,Math.max(0,x))

// Continuous time-area curve in the HEC-HMS Clark reference, using √2
// instead of its rounded decimal to meet exactly at half the area. This
// experiment isolates translation and omits reservoir attenuation.
export function travelShare(minutes: number) {
  const x = clamp(minutes/travelLimit,1)
  return x<=.5 ? Math.SQRT2*x**1.5 : 1-Math.SQRT2*(1-x)**1.5
}

// Integral of travelShare, including its constant tail beyond travelLimit.
// This closes the water budget independently of display sampling intervals.
function elapsedArea(minutes: number) {
  if (minutes<=0) return 0
  if (minutes>=travelLimit) return minutes-travelLimit/2
  const x = minutes/travelLimit
  const coefficient = Math.SQRT2/2.5
  return travelLimit * (x<=.5 ? coefficient*x**2.5 : x-.5+coefficient*(1-x)**2.5)
}

export function flow(duration: Duration, minute: number) {
  return directVolume/(duration*60) * (travelShare(minute)-travelShare(minute-duration))
}

export function stormPeak(duration: Duration) {
  // A shorter moving window peaks at the centre of the symmetric distribution.
  // A longer one covers the full catchment from travelLimit until rain stops.
  const start = Math.min(travelLimit,(duration+travelLimit)/2)
  return {start, end:Math.max(start,duration), discharge:flow(duration,start), intensity:rainfall*60/duration}
}

export function stormAt(duration: Duration, minute: number) {
  const time = clamp(minute, duration+travelLimit)
  const produced = directVolume*clamp(time/duration,1)
  const arrived = directVolume/duration*(elapsedArea(time)-elapsedArea(time-duration))
  return {
    flow: flow(duration,time),
    arrived, travelling: produced-arrived, remaining: directVolume-produced,
  }
}

// A 100 m × 100 m block with twenty equal parcels. The tank holds water
// through the event. No sewer flow rate or flooded depth is inferred.
export const blockArea = 10_000
export const parcelCount = 20
export const blockRain = rainfall/1000*blockArea
const perviousDepth = 30
export const maxStorage = 300
export function districtBalance(paved: number, capacity: number) {
  const hard = clamp(Math.round(paved),parcelCount)
  const space = clamp(capacity,maxStorage)
  const absorbed = (parcelCount-hard) * (blockArea/parcelCount)*perviousDepth/1000
  const runoff = blockRain-absorbed
  const stored = Math.min(runoff,space)
  return {hard, absorbed, runoff, stored, unused:space-stored, demand:runoff-stored}
}
