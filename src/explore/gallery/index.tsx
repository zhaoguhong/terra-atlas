import {ArrowRight,ArrowUp,ArrowUpRight,BookOpen,ChevronDown,Compass} from 'lucide-react'
import {useLayoutEffect,useRef,type MouseEvent} from 'react'
import {useNearPreviews} from '../../components/useNearPreviews'
import {pageHistory} from '../../lib/page-history'
import {stories,storyPath,storyReading} from '../stories'
import {useRecentExploration} from '../recent'
import experiments from '../../data/interaction-index.json'
import './library.css'

const base=import.meta.env.BASE_URL
const places=experiments.reduce((sum,activity)=>sum+activity.links.length,0)

function position(link:HTMLAnchorElement,focus=true){
  return {href:link.href,top:link.getBoundingClientRect().top,height:window.innerHeight,resume:link.classList.contains('works-return'),focus}
}

export default function Gallery(){
  const recent=useRecentExploration()
  const list=useRef<HTMLDivElement>(null)
  const cancelPending=useRef<()=>void>(()=>{})
  useNearPreviews(list)
  useLayoutEffect(()=>{
    const gallery=list.current?.parentElement
    if(!gallery)return
    const links=()=>Array.from(gallery.querySelectorAll<HTMLAnchorElement>('a[href]:not([target])'))
    let frame=0,timer=0,manual=false
    function cancel(){
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      timer=0
      manual=false
    }
    cancelPending.current=cancel
    // Record an actual change of view, not a tap or a native fragment scroll.
    // Keep a nearby row without assigning keyboard focus to an arbitrary link.
    function saveScroll(){
      if(!timer)return
      clearTimeout(timer)
      timer=0
      const line=window.innerHeight/3
      let nearest:HTMLAnchorElement|undefined,distance=Infinity
      for(const link of links()){
        const delta=Math.abs(link.getBoundingClientRect().top-line)
        if(delta<distance){nearest=link;distance=delta}
      }
      if(nearest)pageHistory.remember({...pageHistory.state,galleryLink:position(nearest,false)})
    }
    function interact(){
      cancelAnimationFrame(frame)
      manual=true
    }
    function scroll(){
      if(!manual)return
      clearTimeout(timer)
      // Older WebViews have no scrollend. Otherwise save as soon as the
      // gesture ends, before a quick reload snapshots the old history entry.
      timer=window.setTimeout(saveScroll,130)
    }
    // A fragment identifies the whole lab directory. When returning from a
    // chapter, the individual link can be several screens below that heading.
    // Keep the marker on this history entry for repeated Back/Forward visits.
    function restore(){
      cancel()
      const mark=pageHistory.state?.galleryLink
      // The resume link follows the latest stop and can have a new fragment.
      const link=mark&&links().find(a=>mark.resume?a.classList.contains('works-return'):a.href===mark.href)
      if(link&&Number.isFinite(mark.top)){
        const reposition=()=>{
          const row=link.getBoundingClientRect()
          const bar=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--story-bar'))||0
          const offset=mark.focus===false&&mark.height>0
            ?mark.top*window.innerHeight/mark.height
            :Math.max(bar,Math.min(mark.top,window.innerHeight-row.height))
          window.scrollBy(0,row.top-offset)
        }
        if(mark.focus!==false&&document.activeElement===document.body)link.focus({preventScroll:true})
        reposition()
        // Native fragment restoration and pageshow may follow React's layout.
        frame=requestAnimationFrame(reposition)
      }else if(location.hash==='#activities'&&window.scrollY===0){
        const heading=document.getElementById('activities')
        if(document.activeElement===document.body)heading?.focus({preventScroll:true})
        heading?.scrollIntoView()
      }
    }
    restore()
    const show=(event:PageTransitionEvent)=>{if(event.persisted)restore()}
    const hide=()=>{saveScroll();cancel()}
    const gestures=['wheel','touchmove','pointerdown','keydown']
    for(const type of gestures)window.addEventListener(type,interact,{passive:true})
    window.addEventListener('scroll',scroll,{passive:true})
    window.addEventListener('scrollend',saveScroll)
    window.addEventListener('pagehide',hide)
    window.addEventListener('pageshow',show)
    return ()=>{
      cancel()
      for(const type of gestures)window.removeEventListener(type,interact)
      window.removeEventListener('scroll',scroll)
      window.removeEventListener('scrollend',saveScroll)
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('pageshow',show)
    }
  },[])
  function bookmark(e:MouseEvent<HTMLDivElement>){
    if(e.button||e.altKey||e.shiftKey||e.ctrlKey||e.metaKey)return
    const link=(e.target as Element).closest<HTMLAnchorElement>('a[href]')
    if(!link||link.target||link.getAttribute('href')?.startsWith('#'))return
    cancelPending.current()
    pageHistory.replace({...pageHistory.state,galleryLink:position(link)})
  }
  function jump(e:MouseEvent<HTMLAnchorElement>){
    if(e.button||e.altKey||e.shiftKey||e.ctrlKey||e.metaKey)return
    e.preventDefault()
    const hash=e.currentTarget.hash
    cancelPending.current()
    pageHistory.replace({...pageHistory.state,galleryLink:undefined},hash)
    const title=document.getElementById(hash.slice(1))
    title?.focus({preventScroll:true})
    title?.scrollIntoView()
  }
  return <div className="works-library" onClickCapture={bookmark}>
    <div className="works-intro">
      <h2 id="works" tabIndex={-1}>互动探索 <small>{stories.length} 部作品</small></h2>
      <a href="#activities" onClick={jump}>文中互动 · {experiments.length} 种 <ChevronDown size={15}/></a>
    </div>
    {recent&&<a className="works-return" href={recent.href}><Compass size={17}/>继续探索 · {recent.name}<ArrowRight size={16}/></a>}
    <div ref={list} className="works-catalogue" aria-labelledby="works">
      {stories.map((s,index)=><article key={s.id} data-story={s.id}>
        <a className="works-cover" href={storyPath(s.id)}>
          <img width={216} height={195} alt="" decoding="async" data-cover={'media/previews/interactive-'+s.id+'.webp'}
            src={index<2?base+'media/previews/interactive-'+s.id+'.webp':undefined}/>
          {index>=2&&<noscript><img width={216} height={195} alt="" src={base+'media/previews/interactive-'+s.id+'.webp'} loading="lazy"/></noscript>}
          <div>
            <small>{s.kind}<ArrowUpRight size={17}/></small>
            <h3>{s.title}</h3>
            <p>{s.description}</p>
          </div>
        </a>
        <a className="works-reading" href={storyReading(s)}><BookOpen size={14}/>读专题 · {s.reading}</a>
      </article>)}
    </div>
    <div className="works-intro">
      <h2 id="activities" tabIndex={-1}>文中互动 <small>{experiments.length} 种 · {places} 处</small></h2>
      <a href="#works" onClick={jump}>回到作品 <ArrowUp size={14}/></a>
    </div>
    <div className="works-labs" aria-labelledby="activities">
      {experiments.map((activity,i)=><section key={activity.kind}>
        <h3><span>{String(i+1).padStart(2,'0')}</span>{activity.name}</h3>
        {activity.links.map(link=><a key={link.topic+link.chapter}
          href={base+'topics/'+link.topic.replace(/^map-/,'')+'/?activity=1#'+link.chapter}>
          {link.title} <ArrowRight size={15}/>
        </a>)}
      </section>)}
    </div>
    <nav className="works-docs" aria-label="配图和资料">
      <a href={base+'topics/'}>回到学主题</a>
      <a href={base+'licenses/reading-images.txt'} target="_blank" rel="noreferrer">配图与署名</a>
      <a href={base+'data/explore-sources.json'} target="_blank" rel="noreferrer">作品来源</a>
    </nav>
  </div>
}
