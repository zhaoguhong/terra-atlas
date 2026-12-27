import {packedPath,unpackJson} from './packed-json.ts'
import { useEffect, useState } from 'react'
// WebKit can flush React effects after pagehide while the document still
// looks visible. Don't start new requests on a departing page. A page in
// the back-forward cache can resume its mounted activities on pageshow.
let pageHidden=false
if(typeof window!=='undefined'){
  window.addEventListener('pagehide',()=>{pageHidden=true})
  window.addEventListener('pageshow',()=>{pageHidden=false})
}

const cache = new Map<string, Promise<unknown>>()
export function readLocalJson<T>(path: string): Promise<T> {
  if(cache.has(path)){const recent=cache.get(path)!;cache.delete(path);cache.set(path,recent)}
  if(!cache.has(path)){
    const request:Promise<unknown>=fetch(`${import.meta.env.BASE_URL}${packedPath(path)}`).then(async response=>{
      if(!response.ok)throw new Error('这份资料暂时未能加载，请重试。')
      return packedPath(path).endsWith('.gz')?unpackJson(response):response.json()
    }).catch(error=>{if(cache.get(path)===request)cache.delete(path);throw error})
    cache.set(path,request)
  }
  const result=cache.get(path) as Promise<T>
  while(cache.size>24)cache.delete(cache.keys().next().value!)
  return result
}
export function useLocalJson<T>(path: string|null,initial?:T){
  const [data,setData]=useState<T|null>(initial??null)
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{
    let active=true
    if(initial){setData(initial);return}
    setData(null);setError('')
    if(!path)return
    const load=()=>readLocalJson<T>(path).then(v=>{if(active)setData(v)}).catch(e=>{if(active)setError(e.message)})
    // WebKit also runs passive effects while committing a navigation,
    // immediately before pagehide. Start work on the next live frame.
    // A background tab may not receive frames, so let it load normally.
    let frame:number|undefined
    const start=()=>{
      if(pageHidden)window.addEventListener('pageshow',load,{once:true})
      else void load()
    }
    if(pageHidden||document.hidden)start()
    else frame=requestAnimationFrame(start)
    return()=>{
      active=false
      if(frame!==undefined)cancelAnimationFrame(frame)
      window.removeEventListener('pageshow',load)
    }
  },[path,attempt,initial])
  return {data,error,retry:()=>{if(path)cache.delete(path);setAttempt(v=>v+1)}}
}
