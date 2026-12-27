import {useEffect,useRef,useState} from 'react'
import {decodedSha256} from '../../../data/reading/explore/ocean-sources.json'
import {decode,height,missing,months,verifyGrid,width,type Cells} from './model'

const urls=import.meta.glob<string>('./grids/*.bin.gz',{eager:true,query:'?url',import:'default'})
export async function fetchMonth(month:number,signal:AbortSignal){
  const path='./grids/sst-'+String(month).padStart(2,'0')+'.bin.gz'
  const response=await fetch(urls[path],{signal})
  if(!response.ok)throw Error('SST grid unavailable')
  let buffer=await response.arrayBuffer()
  if(new DataView(buffer).getUint16(0)===0x1f8b){
    const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
    buffer=await new Response(stream).arrayBuffer()
  }
  await verifyGrid(buffer,decodedSha256[month-1])
  if(signal.aborted)throw Error('Cancelled')
  return decode(buffer,month)
}
export type Fields=Partial<Record<number,Int16Array|null>>

/** No year download on a preset or a map tap. With the full year requested,
 * reserve the first slot for the selected month and fill gaps in the background. */
export function useGrids(month:number,annual?:Cells){
  const [fields,set]=useState<Fields>({})
  const mask=fields[month]||Object.values(fields).find(f=>f!=null)
  const year=!!mask&&!!annual&&annual.every(c=>mask[c]!==missing)
  const pending=useRef(new Map<number,AbortController>())
  useEffect(()=>{
    const tasks=pending.current
    return ()=>{for(const task of tasks.values())task.abort();tasks.clear()}
  },[])
  useEffect(()=>{
    const tasks=pending.current
    for(const [m,task] of tasks){
      if(fields[m]!==undefined)tasks.delete(m)
      else if(!year&&m!==month){task.abort();tasks.delete(m)}
    }
    function request(m:number){
      if(fields[m]!==undefined||tasks.has(m))return
      const controller=new AbortController()
      tasks.set(m,controller)
      const done=(field:Int16Array|null)=>{
        if(tasks.get(m)!==controller)return
        // Retain the slot until React has committed this result. The effect
        // for an earlier response can run after this callback, with older fields.
        set(prev=>({...prev,[m]:field}))
      }
      void fetchMonth(m,controller.signal).then(done,()=>done(null))
    }
    request(month)
    if(year&&fields[month])for(const m of months){
      if(tasks.size>=2)break
      request(m)
    }
  },[fields,month,year])
  const retry=()=>set(prev=>Object.fromEntries(Object.entries(prev).filter(([,field])=>field)))
  return {fields,field:fields[month],mask,retry}
}

export const stops:[number,string][]=[
  [-2,'#332963'],[0,'#413e89'],[5,'#295d9e'],[10,'#227fa8'],[15,'#21a1a5'],
  [20,'#71cdb6'],[23,'#d6dd97'],[25,'#f7cd70'],[28,'#f48745'],[30,'#ce4532'],[35,'#680e3d'],
]
export const gradient='linear-gradient(to right,'+stops.map(([v,color])=>color+' '+(v+2)/37*100+'%').join(',')+')'
function makePalette(){
  const rgba=new Uint8ClampedArray(381*4)
  const rgb=stops.map(([,hex])=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)))
  for(let i=1;i<stops.length;i++){
    const start=stops[i-1][0]*10,end=stops[i][0]*10
    for(let j=start;j<=end;j++){
      const at=(j-missing)*4,ratio=(j-start)/(end-start)
      for(let c=0;c<3;c++)rgba[at+c]=rgb[i-1][c]*(1-ratio)+rgb[i][c]*ratio
      rgba[at+3]=255
    }
  }
  return new Uint32Array(rgba.buffer)
}
const palette=makePalette()
export function paint(ctx:CanvasRenderingContext2D,field:Int16Array,pacific:boolean){
  const img=ctx.createImageData(width,height)
  const pixels=new Uint32Array(img.data.buffer)
  const split=pacific?width/2:0
  for(let row=0;row<height;row++){
    const start=row*width
    let src=start+split
    for(let k=start;k<start+width-split;k++)pixels[k]=palette[field[src++]-missing]
    src=start
    for(let k=start+width-split;k<start+width;k++)pixels[k]=palette[field[src++]-missing]
  }
  ctx.putImageData(img,0,0)
}
