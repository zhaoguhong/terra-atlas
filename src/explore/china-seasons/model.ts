import data from '../../../data/reading/explore/china-seasons.json'

export const {places}=data
export const months=Array.from({length:12},(_,i)=>i+1)
export type Mode='temp'|'rain'
export type City=typeof places[number]
export type Sample=Pick<City,'index'|'temp'|'rain'>
export type Choose=(place:City|number,month?:number,mode?:Mode)=>void
export const scales={
  temp:{title:'月均温',unit:'℃',cuts:[-20,-10,0,10,20,25,30],
    paint:['#37346c','#395696','#5785b2','#aacadc','#f3e4af','#f7b566','#d87541','#9c3830']},
  rain:{title:'月降水量',unit:'毫米',cuts:[10,25,50,100,150,200,300],
    paint:['#f2dfb7','#e8efcd','#bde2c7','#87cbbd','#47adaf','#257f9f','#205b85','#203964']},
}
export const display=(value:number)=>value.toFixed(1).replace('-','−')
export const level=(mode:Mode,value:number)=>scales[mode].cuts.filter(x=>x<=value).length
export function peak(list:number[]){
  const high=Math.max(...list)
  return months.filter(m=>list[m-1]===high)
}

const [west,south,east,north]=data.bounds
export const width=(east-west)*2,height=(north-south)*2
export const center=(index:number)=>[west+index%width/2+.25,north-Math.floor(index/width)/2-.25]
export const label=([lon,lat]:number[])=>lon.toFixed(2)+'°E · '+lat.toFixed(2)+'°N'
export const xy=([lon,lat]:number[])=>[(lon-west)*20,(north-lat)*24]
export const cityAt=(index:number)=>places.find(p=>p.index===index)
export const cards:Record<string,string>={
  mohe:'mohe',harbin:'harbin',beijing:'beijing',wuhan:'wuhan',guangzhou:'guangzhou',sanya:'sanya',
}

export function mapLink(index:number,city?:City){
  const [lng,lat]=city?.point||center(index)
  const params=new URLSearchParams({view:'china',lng:String(lng),lat:String(lat),z:'6.5'})
  if(city){
    params.set('place',cards[city.id]||city.ref)
    if(cards[city.id])params.set('topic','china-seasons')
  }
  return import.meta.env.BASE_URL+'#'+params
}

// TAC1 stores the validity mask once. Each valid grid cell has 12 consecutive
// unsigned big-endian words of 24 bits, with no placeholders for the ocean.
export function decode(buffer:ArrayBuffer) {
  const raw=new Uint8Array(buffer),header=new DataView(buffer)
  const cells=width*height
  let start=12+Math.ceil(cells/8)
  if(raw.length!==start+36*data.count||header.getUint32(0)!==0x54414331||
    header.getUint16(4)!==width||header.getUint16(6)!==height||header.getUint32(8)!==data.count)
    throw Error('Unsupported monthly grids')
  const offsets=new Int32Array(cells).fill(-1)
  for(let i=0;i<cells;i++)if(raw[12+(i>>3)]&(1<<(i&7))){
    offsets[i]=start
    start+=36
  }
  if(start!==raw.length)throw Error('Unexpected climate mask')
  const valid=(i:number)=>Number.isInteger(i)&&offsets[i]>=0
  function read(i:number,m:number,mode:Mode){
    const k=offsets[i]+(m-1)*3
    const word=(raw[k]<<16)|(raw[k+1]<<8)|raw[k+2]
    return (mode==='rain'?word&16383:(word>>14)-512)/16
  }
  function sample(index:number):Sample{
    if(!valid(index))throw Error('Outside the climate grid')
    return {index,temp:months.map(m=>read(index,m,'temp')),rain:months.map(m=>read(index,m,'rain'))}
  }
  for(const p of places)for(const m of months){
    if(!valid(p.index)||read(p.index,m,'temp')!==p.temp[m-1]||read(p.index,m,'rain')!==p.rain[m-1])
      throw Error('Climate grids do not match the city records')
  }
  return {valid,sample,read}
}
export type Field=ReturnType<typeof decode>

export function readView(params:URLSearchParams,field?:Field){
  const m=params.get('month')||'',id=params.get('cell')||''
  const month=/^(?:[1-9]|1[0-2])$/.test(m)?Number(m):9
  const mode:Mode=params.get('mode')==='temp'?'temp':'rain'
  const index=/^(0|[1-9]\d{0,3})$/.test(id)&&Number(id)<width*height?Number(id):undefined
  const focused=index!==undefined&&field?.valid(index)
  const city=focused?cityAt(index):places.find(p=>p.id===params.get('city'))||places[places.length-1]
  const sample=city||field!.sample(index!)
  return {city,sample,month,mode,pendingIndex:field?undefined:index,invalid:index!==undefined&&!!field&&!focused}
}

export function neighbour(field:Field|undefined,index:number,dx:number,dy:number){
  const col=index%width+dx,next=index+dy*width+dx
  return col>=0&&col<width&&field?.valid(next)?next:null
}

// Merge adjacent grid cells. The map needs just eight painted paths and
// selecting another grid cell never rebuilds the paths for that month.
export function paths(field:Field,month:number,mode:Mode){
  const result=scales[mode].paint.map(()=>'')
  for(let row=0;row<height;row++){
    let previous=-1,first=0
    for(let col=0;col<=width;col++){
      const i=row*width+col
      const shade=col===width||!field.valid(i)?-1:level(mode,field.read(i,month,mode))
      if(shade===previous)continue
      if(previous!==-1)result[previous]+='M'+(first*10)+','+(row*12)+'h'+((col-first)*10)+'v12H'+first*10+'Z'
      first=col
      previous=shade
    }
  }
  return result
}
