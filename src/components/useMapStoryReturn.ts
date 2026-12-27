import {useLayoutEffect,type RefObject} from 'react'
import {pageHistory} from '../lib/page-history'

type Origin={entry:string;key:string;href:string;fraction:number;keyboard:boolean}
const links='.reading-stories a,.journal-search-stories a'

// The sticky navigation occupies a different part of the sheet after rotation.
// Store the link's position within the remaining space, independent of text reflow.
function position(panel:HTMLElement,link:HTMLAnchorElement){
  const nav=panel.querySelector<HTMLElement>('.topic-sticky-nav')
  const header=nav&&getComputedStyle(nav).position==='sticky'?nav.offsetHeight:0
  const rect=link.getBoundingClientRect()
  return {
    offset:rect.top-panel.getBoundingClientRect().top-panel.clientTop-header,
    space:Math.max(0,panel.clientHeight-header-rect.height),
  }
}

/** A map topic, including its embedded place, has one shared scrolling panel.
 * The map catalogue mounts lazily inside that same panel without a topic ref. */
export function useMapStoryReturn(ref:RefObject<HTMLElement|null>|null,key:string|null){
  useLayoutEffect(()=>{
    if(!key)return
    const panel=ref?ref.current?.closest<HTMLElement>('.knowledge-scroll,.explorer-scroll'):document.getElementById('topic-reading-content')
    if(!panel)return
    const save=(event:MouseEvent)=>{
      if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.defaultPrevented)return
      const link=event.target instanceof Element&&event.target.closest<HTMLAnchorElement>(links)
      const entry=pageHistory.state?.terraAtlasEntryId
      if(!entry||!link||link.target||link.origin!==location.origin)return
      const {offset,space}=position(panel,link)
      const origin:Origin={entry,key,href:link.href,fraction:space?Math.min(1,Math.max(0,offset/space)):.5,keyboard:event.detail===0}
      pageHistory.replace({...pageHistory.state,terraAtlasMapStory:origin})
    }
    let stop:()=>void=()=>{}
    const restore=()=>{
      const state=pageHistory.state
      const saved:Origin|undefined=state?.terraAtlasMapStory
      if(!saved||saved.key!==key||saved.entry!==state.terraAtlasEntryId||state.terraAtlasUrl!==location.href||!Number.isFinite(saved.fraction))return
      stop()
      let top=panel.scrollTop
      let focused=false
      let timer:number|undefined
      const align=()=>{
        if(saved.entry!==pageHistory.state?.terraAtlasEntryId)return stop()
        const link=Array.from(panel.querySelectorAll<HTMLAnchorElement>(links)).find(a=>a.href===saved.href)
        if(!link||!link.offsetHeight||!panel.clientHeight||panel.closest('[inert]'))return
        const {offset,space}=position(panel,link)
        panel.scrollTop+=offset-space*saved.fraction
        top=panel.scrollTop
        if(saved.keyboard&&!focused&&document.activeElement===document.body)link.focus({preventScroll:true})
        focused=true
        // Wait for the actual card or guide before starting this settling window.
        timer??=window.setTimeout(settled,1500)
      }
      const resize=new ResizeObserver(align)
      const content=new MutationObserver(()=>{
        for(const child of panel.children)resize.observe(child)
        align()
      })
      function settled(){
        resize.disconnect()
        content.disconnect()
        clearTimeout(timer)
      }
      const cancel=()=>{
        stop()
        const current=pageHistory.state
        if(current?.terraAtlasEntryId===saved.entry&&current.terraAtlasMapStory?.key===key)
          pageHistory.remember({...current,terraAtlasMapStory:undefined})
      }
      const moved=()=>{if(Math.abs(panel.scrollTop-top)>1)cancel()}
      const input=['wheel','touchstart','pointerdown','keydown']
      stop=()=>{
        settled()
        panel.removeEventListener('scroll',moved)
        for(const event of input)panel.removeEventListener(event,cancel,true)
      }
      panel.addEventListener('scroll',moved,{passive:true})
      for(const event of input)panel.addEventListener(event,cancel,{capture:true,passive:true})
      content.observe(panel,{childList:true,subtree:true})
      resize.observe(panel)
      for(const child of panel.children)resize.observe(child)
      align()
    }
    const shown=(event:PageTransitionEvent)=>{if(event.persisted)restore()}
    const hide=()=>stop()
    panel.addEventListener('click',save)
    window.addEventListener('pageshow',shown)
    window.addEventListener('pagehide',hide)
    restore()
    return()=>{
      stop()
      panel.removeEventListener('click',save)
      window.removeEventListener('pageshow',shown)
      window.removeEventListener('pagehide',hide)
    }
  },[ref,key])
}
