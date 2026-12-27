import {useLayoutEffect,type RefObject} from 'react'
import {pageHistory} from '../lib/page-history'

type Snapshot={key:string;top:number;id?:string;offset?:number;expanded?:string[];focus?:string}
const controlId=(el:Element)=>(el.closest<HTMLElement>('[data-topic]')?.dataset.topic||'')+'|'+(el.getAttribute('aria-label')||el.getAttribute('href')||'')
const prefix='terra-atlas-directory-v1:'
const scrollKey=(id:string)=>prefix+id
function savedPosition():Snapshot|null{
  try{
    const entry=pageHistory.state?.terraAtlasEntryId
    const source=pageHistory.state?.terraAtlasDirectoryId
    const local=entry&&sessionStorage.getItem(scrollKey(entry))
    const previous=source&&sessionStorage.getItem(scrollKey(source))
    return JSON.parse(local||previous||'null')
  }catch{return null}
}
export function expandedCards(key:string):string[]{
  const stored=savedPosition()
  return stored?.key===key&&Array.isArray(stored.expanded)?stored.expanded:[]
}

/** Each entry has its own position. If a reader creates a new return entry
 * through the directory button, use the originating directory as a fallback.
 * The anchor survives a changed column count or a new resume link above it. */
export function useLibraryPosition(ref:RefObject<HTMLElement|null>,mapMode:boolean,key:string,waiting:boolean){
  useLayoutEffect(()=>{
    const root=ref.current
    const panel=root?.closest<HTMLElement>('.study-library')
    if(!root||!panel||mapMode)return
    let entry=pageHistory.state?.terraAtlasEntryId as string|undefined
    const cards=()=>Array.from(root.querySelectorAll<HTMLElement>('[data-topic]'))
    let active=true
    let timer:ReturnType<typeof setTimeout>|undefined
    let last:Snapshot|null=null
    let focus:string|undefined
    let width=panel.clientWidth
    const save=()=>{
      entry??=pageHistory.state?.terraAtlasEntryId
      if(!active||!entry||!panel.clientHeight||waiting)return
      const edge=panel.getBoundingClientRect().top
      const card=panel.scrollTop>0&&cards().find(c=>{
        const rect=c.getBoundingClientRect()
        return rect.bottom>edge&&rect.top<=edge+100
      })
      const expanded=Array.from(root.querySelectorAll('.more-chapters[aria-expanded=true]'))
        .map(b=>b.closest<HTMLElement>('[data-topic]')?.dataset.topic||'').filter(Boolean)
      last={key,top:panel.scrollTop,focus,...(expanded.length?{expanded}:{}),...(card?{id:card.dataset.topic,offset:edge-card.getBoundingClientRect().top}:{})}
      try{sessionStorage.setItem(scrollKey(entry),JSON.stringify(last))}catch{ /* Browsing works with storage disabled. */ }
    }
    const changed=()=>{clearTimeout(timer);timer=setTimeout(save,120)}
    function restore(saved:Snapshot|null){
      if(saved?.key!==key||!Number.isFinite(saved.top)||!panel)return
      const row=saved.id&&cards().find(c=>c.dataset.topic===saved.id)
      panel.scrollTop=row&&typeof saved.offset==='number'
        ?panel.scrollTop+row.getBoundingClientRect().top-panel.getBoundingClientRect().top+saved.offset:saved.top
      last=saved
    }
    const activated=(event:MouseEvent)=>{
      const control=event.target instanceof Element&&event.target.closest('a,button')
      focus=event.detail===0&&control&&(control.hasAttribute('aria-label')||control.hasAttribute('href'))
        ?controlId(control):undefined
      save()
    }
    if(!waiting){
      const saved=savedPosition()
      restore(saved)
      if(saved?.key===key&&saved.focus&&document.activeElement===document.body){
        const target=Array.from(root.querySelectorAll<HTMLElement>('a,button')).find(el=>controlId(el)===saved.focus)
        target?.focus({preventScroll:true})
      }
    }
    const observer=new ResizeObserver(()=>{
      if(width!==panel.clientWidth){width=panel.clientWidth;restore(last)}
      changed()
    })
    observer.observe(root)
    panel.addEventListener('scroll',changed,{passive:true})
    window.addEventListener('pagehide',save)
    root.addEventListener('click',activated,true)
    return()=>{
      active=false
      observer.disconnect()
      clearTimeout(timer)
      panel.removeEventListener('scroll',changed)
      window.removeEventListener('pagehide',save)
      root.removeEventListener('click',activated,true)
    }
  },[ref,mapMode,key,waiting])
}
