import {greatCircleDistance, greatCircleSampler, type Coordinate} from './measure.ts'

export type RoutePoint = {name:string; coordinate:Coordinate}
export type RouteSample = {km:number; coordinate:Coordinate; elevation:number|null}
export const maxRouteLatitude = 85.05112878
export const maxWaypoints = 8
const tileSize = 256
const maxTiles = 32
const sampleCount = 201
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

export function sampleRoute(points: Coordinate[]): RouteSample[] {
  const result: RouteSample[] = []
  const legs = points.slice(1).map((end,index)=>({
    start:points[index],end,km:greatCircleDistance(points[index],end),
  })).filter(leg=>leg.km>1e-7)
  const distance = legs.reduce((sum,leg)=>sum+leg.km,0)
  let km = 0
  for (const {start,end,km:length} of legs) {
    const position = greatCircleSampler(start,end)
    const steps = Math.max(1,Math.round((sampleCount-1)*length/distance))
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
  let highest=-1,lowest=-1,gain=0,loss=0,valid=0
  for(const [index,sample] of samples.entries()){
    if(sample.elevation===null)continue
    valid++
    if(highest<0||sample.elevation>samples[highest].elevation!)highest=index
    if(lowest<0||sample.elevation<samples[lowest].elevation!)lowest=index
    const previous=samples[index-1]?.elevation
    if(previous===null||previous===undefined)continue
    const change=sample.elevation-previous
    gain+=Math.max(0,change)
    loss+=Math.max(0,-change)
  }
  return {highest,lowest,gain,loss,valid}
}

function pixels([lon,lat]:Coordinate, zoom:number) {
  const scale = 2 ** zoom * tileSize
  const longitude = ((lon+180)%360+360)%360
  const x = Math.floor(scale*longitude/360)
  const y = Math.max(0,Math.min(scale-1,Math.floor(scale*(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2)))
  return {tile:`${zoom}/${Math.floor(x/tileSize)}/${Math.floor(y/tileSize)}`,x:x%tileSize,y:y%tileSize}
}

async function loadTile(tile:string, signal:AbortSignal) {
  const response = await fetch(`https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${tile}.png`, {
    signal:AbortSignal.any([signal,AbortSignal.timeout(12000)]),
  })
  if(!response.ok) throw Error('Elevation tile unavailable')
  const bitmap=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'})
  try {
    if(bitmap.width!==tileSize||bitmap.height!==tileSize) throw Error('Invalid elevation tile')
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=tileSize
    const context=canvas.getContext('2d')!
    context.drawImage(bitmap,0,0)
    return context.getImageData(0,0,tileSize,tileSize).data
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
  signal.throwIfAborted()
  return samples.map(sample=>({...sample,elevation:result.get(sample)??null}))
}
