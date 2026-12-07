import packedDatasets from '../data/packed-datasets.json' with {type:'json'}

/** Production geography is stored losslessly compressed; development uses source JSON.
 * Some hosts decode .gz automatically, so accept both decoded and gzip responses.
 */
export function packedPath(path:string){
  const file=path.replace(/^data\//,'')
  return import.meta.env.PROD&&!file.includes('/')&&(file.endsWith('.geojson')||packedDatasets.includes(file))?path+'.gz':path
}
export async function unpackJson(response:Response, decodedSize?:(bytes:number)=>void):Promise<any>{
  const bytes=new Uint8Array(await response.arrayBuffer())
  if(bytes[0]===0x1f&&bytes[1]===0x8b){
    // The gzip trailer stores the original size of these single-member build artifacts.
    decodedSize?.(new DataView(bytes.buffer).getUint32(bytes.length-4,true))
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream).json()
  }
  decodedSize?.(bytes.length)
  return JSON.parse(new TextDecoder().decode(bytes))
}
