import {greatCircleDistance, greatCircleSampler, type Coordinate} from './measure.ts'
import {abortReason} from './abort.ts'

export type RoutePoint = {name:string; coordinate:Coordinate}
export type RouteSample = {km:number; coordinate:Coordinate; elevation:number|null}
export const maxRouteLatitude = 85.05112878
export const maxWaypoints = 8
const tileSize = 256
const maxTiles = 32
// Keep short profiles interactive and bound the work for intercontinental arcs.
const targetSpacingKm = 0.4
const maxIntervals = 800
export const terrainCredit = 'Mapzen / Tilezen · USGS · NOAA'
export const terrainSource = 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'

export function validRoutePoint(point: unknown): point is RoutePoint {
  const value = point as RoutePoint | null
  return !!value && typeof value.name === 'string' && value.name.length <= 100 &&
    Array.isArray(value.coordinate) && value.coordinate.length === 2 &&
    value.coordinate.every(Number.isFinite) && Math.abs(value.coordinate[0]) <= 180 &&
    Math.abs(value.coordinate[1]) <= maxRouteLatitude
}
export function coordinateLabel([lon,lat]:Coordinate) {
  return `${lon.toFixed(4)}, ${lat.toFixed(4)}`
}
export function parseRouteCoordinate(text: string): Coordinate | null {
  const match = text.trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*[,， ]\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/)
  if (!match) return null
  const point: RoutePoint = {name:'',coordinate:[Number(match[1]),Number(match[2])]}
  return validRoutePoint(point) ? point.coordinate : null
}

export function sampleRoute(points: Coordinate[], sampling: 'adaptive' | 'legacy' = 'adaptive'): RouteSample[] {
  const result: RouteSample[] = []
  const legs = points.slice(1).map((end,index)=>({
    start:points[index],end,km:greatCircleDistance(points[index],end),
  })).filter(leg=>leg.km>1e-7)
  const distance = legs.reduce((sum,leg)=>sum+leg.km,0)
  const intervals = sampling === 'legacy' ? 200 : Math.min(maxIntervals, Math.max(200, Math.ceil(distance / targetSpacingKm)))
  let km = 0
  for (const {start,end,km:length} of legs) {
    const position = greatCircleSampler(start,end)
    const steps = Math.max(1,Math.round(intervals*length/distance))
    for(let i=result.length?1:0;i<=steps;i++) {
      result.push({km:km+length*i/steps,coordinate:position(i/steps),elevation:null})
    }
    km += length
  }
  return result
}

export function formatRouteKm(km:number) {
  return km.toLocaleString('zh-CN',{maximumFractionDigits:km<10?2:1})
}

export function terrainSummary(samples:RouteSample[]) {
  let highest=-1,lowest=-1,gain=0,loss=0,valid=0,maxStepKm=0,coveredKm=0
  for(const [index,sample] of samples.entries()){
    const step=index>0 ? sample.km-samples[index-1].km : 0
    maxStepKm=Math.max(maxStepKm,step)
    if(sample.elevation===null)continue
    valid++
    if(highest<0||sample.elevation>samples[highest].elevation!)highest=index
    if(lowest<0||sample.elevation<samples[lowest].elevation!)lowest=index
    const previous=samples[index-1]?.elevation
    if(previous===null||previous===undefined)continue
    coveredKm+=step
    const change=sample.elevation-previous
    gain+=Math.max(0,change)
    loss+=Math.max(0,-change)
  }
  return {highest,lowest,gain,loss,valid,maxStepKm,coveredKm}
}

function pixels([lon,lat]:Coordinate, zoom:number) {
  const scale = 2 ** zoom * tileSize
  const longitude = ((lon+180)%360+360)%360
  const x = Math.floor(scale*longitude/360)
  const y = Math.max(0,Math.min(scale-1,Math.floor(scale*(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2)))
  return {tile:`${zoom}/${Math.floor(x/tileSize)}/${Math.floor(y/tileSize)}`,x:x%tileSize,y:y%tileSize}
}

// 32 decoded 256×256 RGBA tiles occupy at most 8 MiB. Only successful
// reads survive an edit. Missing tiles can be fetched again on explicit retry.
const terrainTiles=new Map<string,Uint8ClampedArray>()
// Keep the deadline active until the body is read, including in WebViews
// that have AbortController but lack AbortSignal.any() and timeout().
async function fetchTile(tile:string, signal:AbortSignal) {
  if(signal.aborted)throw abortReason(signal)
  const request=new AbortController()
  const cancel=()=>request.abort()
  signal.addEventListener('abort',cancel,{once:true})
  const timeout=setTimeout(cancel,12000)
  try {
    const response=await fetch(`https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${tile}.png`,{signal:request.signal})
    if(!response.ok) throw Error('Elevation tile unavailable')
    return await response.blob()
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort',cancel)
  }
}

async function loadTile(tile:string, signal:AbortSignal) {
  const cached=terrainTiles.get(tile)
  if(cached){
    terrainTiles.delete(tile)
    terrainTiles.set(tile,cached)
    return cached
  }
  const bitmap=await createImageBitmap(await fetchTile(tile,signal),{colorSpaceConversion:'none'})
  try {
    if(bitmap.width!==tileSize||bitmap.height!==tileSize) throw Error('Invalid elevation tile')
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=tileSize
    const context=canvas.getContext('2d')!
    context.drawImage(bitmap,0,0)
    const pixels=context.getImageData(0,0,tileSize,tileSize).data
    if(signal.aborted)throw abortReason(signal)
    terrainTiles.set(tile,pixels)
    if(terrainTiles.size>maxTiles)terrainTiles.delete(terrainTiles.keys().next().value!)
    return pixels
  } finally {bitmap.close()}
}

export async function readRouteTerrain(samples:RouteSample[],signal:AbortSignal) {
  const coverage=samples.filter(sample=>Math.abs(sample.coordinate[1])<=maxRouteLatitude)
  let zoom=12
  let locations=coverage.map(sample=>pixels(sample.coordinate,zoom))
  while (new Set(locations.map(location=>location.tile)).size>maxTiles) {
    zoom--
    locations=coverage.map(sample=>pixels(sample.coordinate,zoom))
  }
  const groups=new Map<string,number[]>()
  locations.forEach(({tile},i)=>{
    if(coverage[i].elevation!==null)return
    const group=groups.get(tile)
    if(group)group.push(i)
    else groups.set(tile,[i])
  })
  const queue=[...groups]
  const result=new Map<RouteSample,number>()
  let next=0
  await Promise.all(Array.from({length:Math.min(queue.length,6)},async()=>{
    while(next<queue.length&&!signal.aborted){
      const [tile,indices]=queue[next++]
      let rgb:Uint8ClampedArray
      try {rgb=await loadTile(tile,signal)} catch {continue}
      for (const i of indices) {
        const {x,y}=locations[i], offset=(y*tileSize+x)*4
        if(rgb[offset+3]!==0)result.set(coverage[i],rgb[offset]*256+rgb[offset+1]+rgb[offset+2]/256-32768)
      }
    }
  }))
  if(signal.aborted)throw abortReason(signal)
  return samples.map(sample=>({...sample,elevation:sample.elevation??result.get(sample)??null}))
}
