import {useEffect,useState} from 'react'
import {stories,storyPath} from './stories'

const key='terra-atlas-exploration-v1'
const onReload='terra-atlas-explore-reload-v1'

let pendingView=false
export function saveStoryView(id:string,hash:string,entryId:unknown){
  try {
    if(typeof entryId!=='string'||hash.length>2048||location.hash.slice(1)===hash){
      if(pendingView)sessionStorage.removeItem(onReload)
      pendingView=false
      return
    }
    sessionStorage.setItem(onReload,JSON.stringify({entryId,id,hash,href:location.href}))
    pendingView=true
  } catch { /* Some browsers disable session storage. */ }
}

/** The return shortcut belongs to this tab and requires an explicit click. */
export function rememberExploration(id:string,hash:string){
  if(!hash||hash.length>2048)return
  try {
    sessionStorage.setItem(key,JSON.stringify({id,hash}))
  } catch { /* Optional. */ }
}

// A throttled replaceState may complete AFTER the reload request but BEFORE
// pagehide. The old URL then travels with the reload, even though the new URL
// is already visible to the departing document and no writes are pending.
export function lastStoryView(id:string,entryId:unknown){
  try {
    const saved=sessionStorage.getItem(onReload)
    if(!saved)return
    sessionStorage.removeItem(onReload)
    if((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type!=='reload')return
    const previous=JSON.parse(saved)
    if(previous?.id!==id||typeof previous.entryId!=='string'||typeof previous.href!=='string')return
    // Never replay an earlier drag over a newer position, a pasted address
    // or a different history entry. A missing state requires an exact URL.
    if(entryId!=null&&entryId!==previous.entryId)return
    if(previous.href!==location.href)return
    if(typeof previous.hash==='string'&&previous.hash.length<=2048)return previous.hash as string
  } catch { /* Reloading the visible URL remains possible. */ }
}

function readRecent(){
  if(typeof window==='undefined')return null
  try{
    const saved=JSON.parse(sessionStorage.getItem(key)||'null')
    const story=stories.find(s=>s.id===saved?.id)
    if(!story||typeof saved.hash!=='string'||!saved.hash||saved.hash.length>2048)return null
    return {name:story.name,href:storyPath(story.id)+'#'+new URLSearchParams(saved.hash)}
  }catch{return null}
}

export function useRecentExploration(){
  const [recent,setRecent]=useState(readRecent)
  useEffect(()=>{
    const update=()=>setRecent(readRecent())
    window.addEventListener('pageshow',update)
    return ()=>window.removeEventListener('pageshow',update)
  },[])
  return recent
}
