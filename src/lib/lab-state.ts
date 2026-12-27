import {createContext,useCallback,useContext,useLayoutEffect,useRef,useState,type Dispatch,type SetStateAction} from 'react'
import {pageHistory} from './page-history'
import type {LabScope} from './lab-link'

export const ExperimentScope=createContext<LabScope|null>(null)

const key='terra-atlas-lab-state-v1'
const count=48
type Saved=[string,string]
function entries():Saved[]{
  try{
    const all=JSON.parse(sessionStorage.getItem(key)||'[]')
    if(Array.isArray(all))return all.slice(-count).filter(x=>Array.isArray(x)&&x.length===2&&
      typeof x[0]==='string'&&x[0].length<=240&&typeof x[1]==='string'&&x[1].length<=2048)
  }catch{/* A private session can have storage disabled. */}
  return []
}
function keyFor(name:string,create=false){
  if(typeof window==='undefined')return
  const entry=pageHistory.state
  // Returning through a map creates a new history entry, but it continues
  // the same experiment, even if that map itself has been reloaded.
  const id=entry?.terraAtlasArticleSource?.entryId??entry?.terraAtlasEntryId
  if(!id&&create){
    const fresh=crypto.getRandomValues(new Uint32Array(4)).join('-')
    pageHistory.remember({...entry,terraAtlasEntryId:fresh,terraAtlasUrl:location.href})
    return fresh+'/'+name
  }
  return typeof id==='string'&&id?id+'/'+name:undefined
}

function read<T>(name:string,initial:T,valid:(x:T)=>boolean){
  const id=keyFor(name)
  if(!id)return initial
  try{
    const stored=entries().find(([k])=>k===id)
    if(stored){
      const parsed=JSON.parse(stored[1])
      if(valid(parsed))return parsed as T
    }
  }catch{/* Keep the default for obsolete or malformed controls. */}
  return initial
}

/** Local controls belong to one browser history entry. Reopening a URL in
 * another tab or following a shared chapter must start with its own defaults.
 * Persist small control values only, never loaded maps or article data. */
export function useLabState<T>(name:string,initial:T,valid:(value:T)=>boolean):[T,Dispatch<SetStateAction<T>>]{
  const scope=useContext(ExperimentScope)
  const [state,setState]=useState<T>(()=>{
    // A link describes controls, never whether their surrounding article
    // panel was collapsed on another device. Record keys are fixed by the
    // control's initial value. Don't carry arbitrary extra fields into a
    // second share or persist them after editing one of the sliders.
    const accepted=(value:T)=>{
      if(initial&&typeof initial==='object'&&!Array.isArray(initial)){
        if(!value||typeof value!=='object'||Array.isArray(value))return false
        if(Object.keys(value).some(key=>!Object.prototype.hasOwnProperty.call(initial,key)))return false
      }
      return valid(value)
    }
    const offered=scope?.shared[name] as T
    let fallback=initial
    try{if(offered!==undefined&&!name.startsWith('show-')&&accepted(offered))fallback=offered}catch{/* Ignore stale links. */}
    return read(name,fallback,accepted)
  })
  const defaults=useRef(initial)
  useLayoutEffect(()=>{
    if(!scope||name.startsWith('show-')||Object.is(state,defaults.current)||JSON.stringify(state)===JSON.stringify(defaults.current))return
    scope.values.set(name,state)
    return ()=>{scope.values.delete(name)}
  },[scope,name,state])
  const previous=useRef(state)
  const pending=useRef<{id:string;state:T}|null>(null)
  const flush=useCallback(()=>{
    const item=pending.current
    if(!item)return
    pending.current=null
    try{
      const value=JSON.stringify(item.state)
      if(value.length>2048)return
      const next=entries().filter(([id])=>id!==item.id)
      next.push([item.id,value])
      sessionStorage.setItem(key,JSON.stringify(next.slice(-count)))
    }catch{/* The experiment remains usable without persistence. */}
  },[])
  useLayoutEffect(()=>{
    const hidden=()=>{if(document.hidden)flush()}
    window.addEventListener('pagehide',flush)
    document.addEventListener('visibilitychange',hidden)
    return ()=>{
      window.removeEventListener('pagehide',flush)
      document.removeEventListener('visibilitychange',hidden)
      flush()
    }
  },[])
  useLayoutEffect(()=>{
    if(Object.is(previous.current,state))return
    previous.current=state
    const id=keyFor(name,true)
    if(!id)return
    pending.current={id,state}
    // Coalesce pointer moves. On navigation the cleanup above saves even the
    // last point of a drag with the entry ID captured before the page changed.
    const timer=setTimeout(flush,160)
    return ()=>clearTimeout(timer)
  },[name,state,flush])
  return [state,setState]
}
