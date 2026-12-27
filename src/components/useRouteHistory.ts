import {useEffect,useEffectEvent,useState} from 'react'

// Keep discrete edits in this editor only. Playback, hovering and terrain
// responses never create a step. A real navigation starts a fresh history.
export function useRouteHistory<T>(enabled:boolean,current:T,restore:(value:T)=>void){
  const [{past,future},setSteps]=useState<{past:T[];future:T[]}>({past:[],future:[]})
  function remember(){
    setSteps(previous=>({past:[...previous.past.slice(-39),current],future:[]}))
  }
  function step(redo:boolean){
    const source=redo?future:past
    if(!source.length)return
    setSteps(redo
      ?{past:[...past,current],future:future.slice(0,-1)}
      :{past:past.slice(0,-1),future:[...future,current]})
    restore(source.at(-1)!)
  }
  const shortcut=useEffectEvent((event:KeyboardEvent)=>{
    if(event.defaultPrevented||event.isComposing||event.altKey||!(event.metaKey||event.ctrlKey))return
    if(document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])'))return
    if(event.target instanceof HTMLElement&&(event.target.isContentEditable||
      event.target.closest('input:not([type=range]),textarea,select,[role=textbox]')))return
    const key=event.key.toLowerCase()
    if(key!=='z'&&!(event.ctrlKey&&key==='y'))return
    const redo=event.shiftKey||key==='y'
    if(!(redo?future:past).length)return
    event.preventDefault()
    step(redo)
  })
  useEffect(()=>{
    if(!enabled)return
    const key=(event:KeyboardEvent)=>shortcut(event)
    document.addEventListener('keydown',key)
    return ()=>document.removeEventListener('keydown',key)
  },[enabled])
  return {remember,undo:past.length?()=>step(false):undefined,redo:future.length?()=>step(true):undefined}
}
