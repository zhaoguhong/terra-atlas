import {addProtocol} from 'maplibre-gl'
import type {Protocol} from 'pmtiles'

let registered = false
let loading:Promise<Protocol>|undefined
let replaceArchive:((url:string)=>void)|undefined

export function registerTransportProtocol() {
  if (registered) return
  addProtocol('pmtiles',async (request,controller)=>{
    loading ??= import('pmtiles').then(({Protocol,PMTiles})=>{
      const protocol = new Protocol()
      replaceArchive=url=>protocol.add(new PMTiles(url))
      return protocol
    }).catch(error=>{loading=undefined; throw error})
    return (await loading).tile(request,controller)
  })
  registered = true
}

// PMTiles' shared directory cache retains a rejected fetch. A user retry needs
// a fresh archive instance under the same URL, including when a layer reopens.
export function resetTransportArchive(url:string) {
  replaceArchive?.(url)
}
