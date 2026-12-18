import {abortReason} from './abort.ts'

// Only these two immutable, always-used geometries survive map unmount. Set a
// decoded-input budget per entry and cancel a shared transfer when its last map leaves.
const byteLimit = 1_048_576
type Entry = {controller:AbortController; users:number; promise:Promise<unknown>; retained:boolean}
const cache = new Map<string,Entry>()

export function readBaseGeometry(path:string, signal:AbortSignal, read:(signal:AbortSignal, size:(bytes:number)=>void)=>Promise<unknown>):Promise<unknown> {
  if(signal.aborted)throw abortReason(signal)
  if(path!=='land.geojson' && path!=='countries.geojson')return read(signal,()=>{})
  let entry=cache.get(path)
  if (!entry) {
    const controller=new AbortController()
    const next:Entry={controller,users:0,retained:false,promise:Promise.resolve()}
    let bytes=Infinity
    next.promise=read(controller.signal,n=>{bytes=n}).then(value=>{
      if (bytes<=byteLimit) next.retained=true
      return value
    }).finally(()=>{if (!next.retained && cache.get(path)===next) cache.delete(path)})
    cache.set(path,next); entry=next
  }
  if (entry.retained) return entry.promise
  const active=entry
  active.users++
  return new Promise((resolve,reject)=>{
    let finished=false
    function release() {
      if (finished) return
      finished=true; signal.removeEventListener('abort',cancel)
      if (--active.users===0 && !active.retained) {
        if(cache.get(path)===active)cache.delete(path)
        active.controller.abort()
      }
    }
    function cancel(){release();reject(abortReason(signal))}
    signal.addEventListener('abort',cancel,{once:true})
    active.promise.then(value=>{release();resolve(value)},reason=>{release();reject(reason)})
  })
}
