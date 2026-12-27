import samples from './samples.json' with {type:'json'}

export const width=1440,height=720,missing=-30,validCount=691150
export const months=Array.from({length:12},(_,i)=>i+1)
export type Pair=keyof typeof samples
export type Cells=[number,number]
export type Target=0|1
export const pairs=Object.keys(samples) as Pair[]
export const defaults:Record<Pair,number>={pacific:9,atlantic:1,japan:8,yellow:1,indian:8,chile:8}
export const latitude=(cell:number)=>89.875-Math.floor(cell/width)/4
export const longitude=(cell:number)=>cell%width/4-179.875
export const latLabel=(cell:number)=>Math.abs(latitude(cell))+'°'+(latitude(cell)<0?'S':'N')
export const lonLabel=(cell:number)=>Math.abs(longitude(cell))+'°'+(longitude(cell)<0?'W':'E')
export const display=(tenths:number)=>(tenths/10).toFixed(1).replace('-','−')
export const profile=(cell:number)=>Object.values(samples).flat().find(s=>s.cell===cell)?.series
export const preset=(pair:Pair)=>samples[pair].map(p=>p.cell) as Cells
export const along=(cell:number,base:number)=>cell%width+base-base%width
export function move(cell:number,dx:number,dy:number){
  const row=Math.max(0,Math.min(height-1,Math.floor(cell/width)+dy))
  return row*width+(cell%width+dx+width)%width
}
export function position(cell:number,pacific:boolean){
  return [((cell+(pacific?width/2:0))%width+.5)/width,(Math.floor(cell/width)+.5)/height]
}
export function cellAt(x:number,y:number,pacific:boolean){
  const index=(fraction:number,size:number)=>Math.min(size-1,Math.max(0,Math.floor(fraction*size)))
  return index(y,height)*width+(index(x,width)+(pacific?width/2:0))%width
}
export function view(params:URLSearchParams,mask?:Int16Array){
  const pair=pairs.find(p=>p===params.get('pair'))??'pacific'
  const m=params.get('month')||''
  const month=/^(?:[1-9]|1[012])$/.test(m)?Number(m):defaults[pair]
  const center=params.get('center')
  const pacific=center==='pacific'||(center!=='atlantic'&&pair!=='atlantic'&&pair!=='indian')
  const custom=params.has('a')||params.has('b')
  const requested=['a','b'].map(key=>{
    const n=params.get(key)||''
    return /^\d{1,7}$/.test(n)?Number(n):-1
  }) as Cells
  const invalid=custom&&(requested[0]===requested[1]||requested.some(c=>c<0||c>=width*height||mask?.[c]===missing))
  const cells=custom&&!invalid?requested:preset(pair)
  const lock=params.get('lock')==='1'&&latitude(cells[0])===latitude(cells[1])
  return {pair,month,pacific,custom:custom&&!invalid,cells,invalid,lock}
}

// Also verify a server-decoded response, where there is no gzip checksum
// left in the body. Web Crypto is unavailable on insecure LAN previews.
export async function verifyGrid(buffer:ArrayBuffer,expected:string){
  if(!globalThis.crypto?.subtle)return
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))
  const value=Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')
  if(value!==expected)throw Error('Inconsistent SST file')
}

// SST1. Each row starts at zero. A signed -128 switches to an absolute
// 16-bit word in the tail. Values include a bias of 30 and zero means land.
export function decode(buffer:ArrayBuffer,month:number){
  const count=width*height, data=new DataView(buffer)
  let cursor=16+count
  if(buffer.byteLength<cursor||data.getUint32(0)!==0x53535431||!months.includes(month)||
    data.getUint16(4,true)!==month||data.getUint16(6,true)!==width||data.getUint16(8,true)!==height||
    data.getUint16(10,true)!==10||data.getUint32(12,true)!==validCount)throw Error('Unexpected SST grid')
  const deltas=new Int8Array(buffer,16,count)
  const field=new Int16Array(count)
  let valid=0
  for(let start=0;start<count;start+=width){
    let value=0
    for(let i=start;i<start+width;i++){
      if(deltas[i]===-128){
        value=data.getUint16(cursor,true)
        cursor+=2
      }else value+=deltas[i]
      if(value!==0){
        if(value<10||value>380)throw Error('Invalid temperature')
        valid++
      }
      field[i]=value+missing
    }
  }
  if(cursor!==buffer.byteLength||valid!==validCount)throw Error('Unexpected SST mask')
  for(const sample of Object.values(samples).flat()){
    if(field[sample.cell]!==sample.series[month-1])throw Error('Inconsistent SST sample')
  }
  return field
}
