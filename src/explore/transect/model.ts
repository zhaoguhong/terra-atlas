import story from '../../../data/reading/explore/transect.json'
import climateLegend from '../../../public/data/climate-legend.json'

export type Cell = {jan:number|null;jul:number|null;rain:number|null;population:number|null;climate:number|null}
export type Reach = {name:string;start:number;end:number}
export type Crossing = {lon:number;name:string;id:string}
export type Band = {
  lat:number
  kmPerDegree:number
  heights:(number|null)[]
  cells:Cell[]
  water:Reach[]
  regions:Reach[]
  rivers:Crossing[]
}
export type Dataset = {
  extent:[number,number,number,number]
  lines:Band[]
  cities:{name:string;lon:number;lat:number}[]
  bend:[number,number][]
}
export const scales = [1,3,6] as const
export const west = 90, east = 123, count = (east-west)*100
export const clamp = (n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n))
export const position = (lon:number)=>Math.round((lon-west)*100)
export const meridian = (index:number)=>(index+west*100)/100
export const toDegrees = (index:number)=>meridian(index).toFixed(2)+'°E'
export const toLatitude = (lat:number)=>lat+'°N'
export const layers = [
  {id:'jan',name:'1 月均温',unit:'°C',low:-20,high:10},
  {id:'jul',name:'7 月均温',unit:'°C',low:0,high:32},
  {id:'rain',name:'年降水量',unit:'毫米',low:0,high:2200},
  {id:'population',name:'人口密度',unit:'人/km²',low:0,high:3000},
] as const
export type Metric = typeof layers[number]
export const chapterList = story.scenes

export const meanRadius = (band:Band)=>Math.round(5000/band.kmPerDegree)

/** Centre an approximately 100 km line segment on each point. Skip incomplete
 * segments even when just one elevation is missing at a lake or coast. */
export function meanProfile(band:Band) {
  const {heights}=band
  const radius=meanRadius(band)
  const window=2*radius+1
  let sum=0,present=0
  const result=new Array<number|null>(heights.length).fill(null)
  heights.forEach((value,i)=>{
    if(value!==null){sum+=value;present++}
    const outgoing=heights[i-window]
    if(outgoing!=null){sum-=outgoing;present--}
    if(present===window)result[i-radius]=Math.round(sum/window)
  })
  return result
}

export function metricValue(value:number|null|undefined,id:Metric['id']) {
  if (value==null) return '—'
  if (id==='population' && value>0 && value<.1) return '<0.1'
  const letters = id==='rain' || id==='population' && value>=10 ? Math.round(value).toString() : value.toFixed(1)
  return letters.replace('-','−')
}
export function climateName(cell?:Cell) {
  const item = climateLegend.find(t=>t.value===cell?.climate)
  return item ? item.code+' · '+item.name : '暂无分类'
}
export const placed = (band:Band,index:number) => {
  const lon = meridian(index)
  const contains = (p:Reach)=>lon>=p.start && lon<=p.end
  const water = band.water.find(contains)?.name
  const near = band.rivers.find(r=>position(r.lon)===index)
  const area = band.regions.filter(contains).map(p=>p.name).join('、')
  const height = band.heights[index]
  return {
    band,index,lon,water,near,area,height,
    region:water || area || '陆地',
    elevation:height===null ? (water || '未取样') : height+' 米',
    latitude:toLatitude(band.lat),
    longitude:toDegrees(index),
    cell:band.cells[Math.floor(index/50)] as Cell|undefined,
  }
}
export type Site = ReturnType<typeof placed>
export type Window = {start:number;end:number;span:number;zoom:number}
export function frameAt(index:number,zoom:number):Window {
  const span = count/zoom
  const start = Math.round(clamp(index-span/2,0,count-span))
  return {start,end:start+span,span,zoom}
}
export const xCoord = (w:Window,i:number)=>(i-w.start)/w.span*100
export const visible = (w:Window,index:number)=>index>=w.start && index<=w.end

function valid(raw:string|null,min:number,max:number) {
  if (!raw || !/^\d+(\.\d+)?$/.test(raw)) return null
  const n = Number(raw)
  return n>=min && n<=max ? n:null
}
export function route(data:Dataset,params:URLSearchParams) {
  const scene = chapterList.find((_,i)=>String(i+1)===params.get('scene')) ?? chapterList[2]
  const lat = Number(params.get('lat'))
  const requestedBand = data.lines.find(l=>l.lat===lat)
  const band = requestedBand ?? data.lines[1]
  const lon = valid(params.get('lon'),west,east)
  const index = position(lon ?? scene.lon)
  const metric = layers.find(item=>item.id===params.get('metric')) ?? layers.find(item=>item.id===scene.metric)!
  const zoom = scales.find(s=>s===Number(params.get('zoom'))) ?? scene.zoom
  const center = valid(params.get('center'),west,east)
  const requested = frameAt(center===null ? index : position(center),zoom)
  const frame = visible(requested,index) ? requested : frameAt(index,zoom)
  const pin = params.get('pin') ?? (lon!==null || requestedBand ? '' : scene.pair.join(','))
  const [pinLat,pinLon,extra] = pin.split(',')
  const reference = data.lines.find(item=>item.lat===Number(pinLat))
  const pinIndex = valid(pinLon,west,east)
  const anchor = reference && pinIndex!==null && extra===undefined ? placed(reference,position(pinIndex)) : null
  const stacked = params.has('compare') ? params.get('compare')==='1' : scene.pair[0]!==31
  return {site:placed(band,index),frame,scene,anchor,stacked,metric}
}
export function mapLink(site:Site) {
  return import.meta.env.BASE_URL+'#'+new URLSearchParams({
    view:'china',lng:String(site.lon),lat:String(site.band.lat),z:'7',topic:'china-terrain',layers:'terrain,rivers,lakes,borders',
  })
}
