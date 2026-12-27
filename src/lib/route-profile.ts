import {greatCircleDistance, greatCircleSampler, type Coordinate} from './measure.ts'
import {abortReason} from './abort.ts'
import {maxRouteLatitude,minLegKm,validRoutePoint,type RoutePoint} from './route-data.ts'
export {maxRouteLatitude,maxWaypoints,validRoutePoint,type RoutePoint} from './route-data.ts'

export type RouteSample = {km:number; coordinate:Coordinate; elevation:number|null}
export const tileSize = 256
const maxTiles = 32
// Keep short profiles interactive and bound the work for intercontinental arcs.
const targetSpacingKm = 0.4
const maxIntervals = 800
export const terrainCredit = 'Mapzen / Tilezen · USGS · NOAA'
export const terrainSource = 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'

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
  })).filter(leg=>leg.km>minLegKm)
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

export function nearestRouteSample(samples:RouteSample[],km:number) {
  const right=samples.findIndex(sample=>sample.km>=km)
  if(right<0)return samples.length-1
  return right>0&&samples[right].km-km>km-samples[right-1].km?right-1:right
}

export function routeStops(points:RoutePoint[],samples:RouteSample[]){
  let total=0
  return points.map((point,index)=>{
    const leg=index===0?0:greatCircleDistance(points[index-1].coordinate,point.coordinate)
    total+=leg
    return {point,leg,sampleIndex:nearestRouteSample(samples,total)}
  })
}

// A route can cross itself or the antimeridian. Only consider samples from
// the rendered leg that was tapped, keeping stops exact at either end.
export function nearestLegSample(samples:RouteSample[],from:number,to:number,at:Coordinate){
  let best=from,distance=Infinity
  for(let i=from;i<=to;i++){
    const candidate=greatCircleDistance(samples[i].coordinate,at)
    if(candidate<distance){best=i;distance=candidate}
  }
  return best
}

export function routeInterval(samples:RouteSample[],first:number,second:number) {
  const a=samples[first],b=samples[second]
  const start=Math.min(first,second)
  const part=samples.slice(start,Math.max(first,second)+1)
  const summary=terrainSummary(part)
  const missing=part.length-summary.valid
  return {
    km:Math.abs(b.km-a.km),
    change:a.elevation===null||b.elevation===null?null:b.elevation-a.elevation,
    missing,
    relief:missing?null:{
      highest:start+summary.highest,lowest:start+summary.lowest,
      gain:first<second?summary.gain:summary.loss,loss:first<second?summary.loss:summary.gain,
    },
  }
}

// Keep intervening waypoints, including when the reader picked downstream first.
export function pinnedRoute(points:RoutePoint[],samples:RouteSample[],pinned:number[]):RoutePoint[]{
  if(!pinned.length)return []
  const [first,second]=pinned
  const a={name:'甲',coordinate:samples[first].coordinate}
  if(second===undefined)return [a]
  const between=routeStops(points,samples)
    .filter(({sampleIndex})=>sampleIndex>Math.min(first,second)&&sampleIndex<Math.max(first,second))
    .map(({point})=>point)
  return [a,...(first>second?between.reverse():between),{name:'乙',coordinate:samples[second].coordinate}]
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
export const cachedTerrainTile=(key:string):Readonly<Uint8ClampedArray>|undefined=>terrainTiles.get(key)

export function terrainHeight(rgb:Readonly<Uint8ClampedArray>,offset:number){
  return rgb[offset+3]===255?rgb[offset]*256+rgb[offset+1]+rgb[offset+2]/256-32768:null
}

// Keep the deadline active until the body is read, including in WebViews
// that have AbortController but lack AbortSignal.any() and timeout().
async function fetchTile(tile:string, signal:AbortSignal) {
  if(signal.aborted)throw abortReason(signal)
  const request=new AbortController()
  const cancel=()=>request.abort()
  signal.addEventListener('abort',cancel,{once:true})
  const timeout=setTimeout(cancel,12000)
  const url=`https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${tile}.png`
  const fetchResponse=async(cache:RequestCache)=>{
    const response=await fetch(url,{signal:request.signal,cache})
    if(!response.ok)throw Error('Elevation tile unavailable')
    return response
  }
  try {
    const response=await fetchResponse('default')
    try {return await response.blob()}
    catch(error){
      // Only retry a body interrupted after success headers. Both attempts
      // share the deadline. Offline, HTTP and decode failures stay manual.
      if(request.signal.aborted||!(error instanceof TypeError))throw error
      const replacement=await fetchResponse('reload')
      return await replacement.blob()
    }
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort',cancel)
  }
}

// Workers may download and decode concurrently. The canvas draw and read are
// synchronous, and getImageData returns a new buffer for each cached tile.
function tileReader(){
  let context:CanvasRenderingContext2D|null=null
  return (bitmap:ImageBitmap)=>{
    if(!context){
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=tileSize
      context=canvas.getContext('2d',{willReadFrequently:true})
      if(!context)throw Error('Missing terrain canvas')
    }
    // A transparent cell must never inherit the previous tile's elevation.
    context.clearRect(0,0,tileSize,tileSize)
    context.drawImage(bitmap,0,0)
    return context.getImageData(0,0,tileSize,tileSize).data
  }
}

async function loadTile(tile:string, signal:AbortSignal, readPixels:ReturnType<typeof tileReader>) {
  const cached=terrainTiles.get(tile)
  if(cached){
    terrainTiles.delete(tile)
    terrainTiles.set(tile,cached)
    return cached
  }
  const bitmap=await createImageBitmap(await fetchTile(tile,signal),{colorSpaceConversion:'none'})
  try {
    if(bitmap.width!==tileSize||bitmap.height!==tileSize) throw Error('Invalid elevation tile')
    if(signal.aborted)throw abortReason(signal)
    const pixels=readPixels(bitmap)
    terrainTiles.set(tile,pixels)
    if(terrainTiles.size>maxTiles)terrainTiles.delete(terrainTiles.keys().next().value!)
    return pixels
  } finally {bitmap.close()}
}

// Resolve one consistent zoom for the entire route. A partial retry must
// keep that resolution even when it needs just one tile.
export function planRouteTerrain(samples:RouteSample[]){
  const inside=samples.flatMap(({coordinate},index)=>Math.abs(coordinate[1])<=maxRouteLatitude?[index]:[])
  for(let zoom=12;;zoom--){
    const groups=new Map<string,{index:number;offset:number}[]>()
    for(const index of inside){
      const {tile,x,y}=pixels(samples[index].coordinate,zoom)
      const cell={index,offset:(y*tileSize+x)*4}
      const group=groups.get(tile)
      if(group)group.push(cell)
      else groups.set(tile,[cell])
      if(groups.size>maxTiles)break
    }
    if(groups.size<=maxTiles)return {zoom,groups,outside:samples.length-inside.length}
  }
}

export function terrainCellMeters(zoom:number,latitude:number){
  return Math.round(2*Math.PI*6378137*Math.cos(latitude*Math.PI/180)/(tileSize*2**zoom))
}

export function missingSections(samples:RouteSample[]){
  const gaps:{start:number;end:number}[]=[]
  samples.forEach(({elevation},index)=>{
    if(elevation!==null)return
    const last=gaps.at(-1)
    if(last&&last.end===index-1)last.end=index
    else gaps.push({start:index,end:index})
  })
  return gaps
}

export async function readRouteTerrain(samples:RouteSample[],signal:AbortSignal,
  plan=planRouteTerrain(samples),onPartial?:(snapshot:RouteSample[])=>void){
  const queue=[...plan.groups].filter(([,cells])=>cells.some(({index})=>samples[index].elevation===null))
  const result=samples.slice()
  const readPixels=tileReader()
  let next=0
  let pending:ReturnType<typeof setTimeout>|undefined
  async function worker(){
    while(next<queue.length&&!signal.aborted){
      const [tile,cells]=queue[next++]
      let rgb:Uint8ClampedArray
      try {rgb=await loadTile(tile,signal,readPixels)} catch {continue}
      for(const {index,offset} of cells){
        if(samples[index].elevation!==null)continue
        const elevation=terrainHeight(rgb,offset)
        if(elevation!==null){
          result[index]={...samples[index],elevation}
        }else if(terrainTiles.get(tile)===rgb){
          // Only opaque pixels encode valid heights. Retry a missing cell.
          terrainTiles.delete(tile)
        }
      }
      // Fast loads publish just the final profile. Coalesce slow replies and
      // copy the array so a later worker cannot mutate a rendered snapshot.
      if(onPartial&&!pending&&!signal.aborted)pending=setTimeout(()=>{
        pending=undefined
        if(!signal.aborted)onPartial(result.slice())
      },160)
    }
  }
  try{
    await Promise.all(Array.from({length:Math.min(queue.length,6)},worker))
    if(signal.aborted)throw abortReason(signal)
    return result
  } finally {clearTimeout(pending)}
}
