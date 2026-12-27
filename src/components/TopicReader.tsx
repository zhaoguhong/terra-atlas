import {Fragment,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,Bookmark,BookOpen,Share2} from 'lucide-react'
import type {ReadingProgress,Topic,TopicArticle} from '../types'
import {useLocalJson} from '../lib/learning'
import {sectionMapLinks} from '../lib/reading-map-links'
import {topics,topicGroups} from '../lib/topics'
import type {ReadTopic} from '../lib/reading'
import {chapterNodes,linkPosition,positionAt,scrollFor} from '../lib/article-position'
import {StoryLinks,NextInSeries} from './ReadingConnections'
import ReadingFigure from './ReadingFigure'
import {ExtraOptions,ReadingMeta,SidebarLinks} from './ReadingShortcuts'
import ReadingActivity from './ReadingActivity'
import ReadingSources,{ChapterSources,chapterReferences} from './ReadingSources'
import TopicVisuals from './TopicVisuals'
import ReadingMapLinks from './ReadingMapLinks'
import './TopicReading.css'
import {topicPath,followTopicLink} from '../lib/topic-url'

function focusReadingPoint(block:HTMLElement,anchor?:string){
  const point=anchor&&Array.from(block.querySelectorAll<HTMLElement>('[data-reading-anchor]')).find(el=>el.dataset.readingAnchor===anchor)
  const target=point||block.querySelector<HTMLElement>('h1,h2:not([hidden]),summary')||block
  // A restored paragraph or figure needs a starting point for Tab, without
  // making every paragraph in the article a keyboard stop.
  if(target.tabIndex<0&&!target.hasAttribute('tabindex'))target.tabIndex=-1
  target.focus({preventScroll:true})
}

export default function TopicReader({seriesId,topic,initialArticle,visible,progress,saved,onProgress,onBack,onLibrary,onMap,onRead,onSave,onShare}:{
  seriesId?:string;initialArticle?:TopicArticle;topic:Topic;visible:boolean;progress?:ReadingProgress;saved:boolean;
  onProgress:(id:string,progress:ReadingProgress,flush?:boolean)=>void;onBack:()=>void;onLibrary:()=>void;
  onMap:(id?:string,trigger?:HTMLElement)=>void;onRead:ReadTopic;onSave:()=>void;onShare:(source?:number)=>void;
}){
  const article=useLocalJson<TopicArticle>(`reading/topics/${topic.id}.json`,initialArticle)
  const scroll=useRef<HTMLDivElement>(null)
  const progressBar=useRef<HTMLDivElement>(null)
  const lastAction=useRef<HTMLElement|null>(null)
  const departure=useRef<ReadingProgress|null>(null)
  const initial=useRef(progress)
  const bibliography=useRef<HTMLDetailsElement>(null)
  const lastReference=useRef<ReadingProgress|null>(null)
  const [sourcesOpen,setSourcesOpen]=useState(!!progress?.sourcesOpen||progress?.sectionId==='sources')
  const [requestedLab,setRequestedLab]=useState<{id:string}>()
  const jump=useRef<((value:ReadingProgress)=>void)|null>(null)
  const restored=useRef(false)
  const report=useRef(onProgress);report.current=onProgress
  const [section,setSection]=useState(progress?.sectionId||'')
  const chaptersRef=useRef<HTMLElement[]>([])
  const stable=useRef<ReadingProgress|undefined>(progress)
  const layoutWidth=useRef(0)
  const reveal=useRef<HTMLElement|null>(null)
  const record=(value:ReadingProgress,flush=false)=>{
    stable.current=value
    setSection(value.sectionId)
    report.current(topic.id,value,flush)
  }
  function capture(flush=false){
    if(flush&&departure.current){
      report.current(topic.id,{...departure.current,updatedAt:Date.now()},true)
      return
    }
    const panel=scroll.current
    if(!visible||!panel?.clientHeight)return
    // On a tall screen the last references cannot scroll to the top. Keep
    // the requested citation while the scroll position is clamped to the end.
    if(lastReference.current&&bibliography.current?.open&&panel.scrollHeight-panel.scrollTop-panel.clientHeight<=1){
      record({...lastReference.current,updatedAt:Date.now(),sourcesOpen:true},flush)
      return
    }
    // WebKit may clamp scrollTop to the new end of the document before the
    // resize callback runs. Never persist that intermediate scroll position.
    const value=panel.clientWidth===layoutWidth.current?positionAt(panel,chaptersRef.current):stable.current
    if(value)record(value,flush)
  }
  function leave(action:()=>void){capture();action()}
  function explorePlace(id:string){
    const trigger=lastAction.current
    const position=trigger&&scroll.current&&linkPosition(scroll.current,trigger)
    reveal.current=trigger
    if(position)record(position)
    else capture()
    onMap(id,trigger||undefined)
  }
  useLayoutEffect(()=>{
    const panel=scroll.current
    if(!article.data||!visible||!panel)return
    const blocks=chaptersRef.current=chapterNodes(panel)
    const entry=restored.current?undefined:initial.current
    let pinned=restored.current?progress??stable.current:entry
    restored.current=true
    let marker=reveal.current
    reveal.current=null
    let previous=panel.scrollTop
    let timeout:ReturnType<typeof setTimeout>|undefined
    const paintProgress=()=>{
      const range=panel.scrollHeight-panel.clientHeight
      if(progressBar.current)progressBar.current.style.transform='scaleX('+(range>0?Math.min(1,Math.max(0,panel.scrollTop/range)):1)+')'
    }
    function destination(point:ReadingProgress){
      return Math.min(panel!.scrollHeight-panel!.clientHeight,Math.max(0,scrollFor(panel!,blocks,point)))
    }
    function align(){
      if(!panel?.clientHeight)return
      layoutWidth.current=panel.clientWidth
      panel.toggleAttribute('data-align-reading',!!pinned)
      lastReference.current=null
      if(pinned){
        const requested=scrollFor(panel,blocks,pinned)
        panel.scrollTop=requested
        if(pinned.sectionId==='sources'&&requested-panel.scrollTop>1)lastReference.current=pinned
      }
      // Expanded inline maps keep their exact trigger in this document.
      if(marker?.isConnected&&panel.contains(marker)){
        const box=marker.getBoundingClientRect(),bounds=panel.getBoundingClientRect()
        // scrollTop can round to a whole pixel while the trigger retains
        // fractional bounds. A subpixel overhang must not recenter the link.
        if(box.top<bounds.top-1||box.bottom>bounds.bottom+1)panel.scrollTop+=box.top-bounds.top-(panel.clientHeight-box.height)/2
      }
      previous=panel.scrollTop
      paintProgress()
      capture()
    }
    // Swapping a lazy activity's button for the loading state can briefly
    // shorten the document in WebKit. Its scroll event arrives before the
    // first paint, even if the final two boxes have identical heights.
    let landing:number|undefined
    jump.current=value=>{
      pinned=value
      marker=null
      align()
      if(landing!==undefined)cancelAnimationFrame(landing)
      landing=value.anchor?.id==='activity'?requestAnimationFrame(()=>{
        landing=undefined
        if(pinned)align()
      }):undefined
    }
    const stop=()=>{pinned=undefined;marker=null;panel.removeAttribute('data-align-reading')}
    function resize(){
      if(!panel?.clientHeight)return
      if(panel.clientWidth!==layoutWidth.current){
        pinned=stable.current
        align()
      }else if(pinned&&Math.abs(panel.scrollTop-previous)<=1&&Math.abs(destination(pinned)-panel.scrollTop)>1){
        align()
      }else paintProgress()
    }
    const handle=()=>{
      if(!panel.clientHeight)return
      if(panel.clientWidth!==layoutWidth.current){resize();return}
      paintProgress()
      if(Math.abs(panel.scrollTop-previous)<=1)return
      if(pinned&&landing!==undefined)return
      // Native scroll anchoring may have followed the requested paragraph
      // through the first reflow. Later blocks can still settle independently.
      if(pinned&&Math.abs(destination(pinned)-panel.scrollTop)<=2){
        previous=panel.scrollTop
        return
      }
      stop()
      lastReference.current=null
      previous=panel.scrollTop
      const point=positionAt(panel,blocks)
      if(point)stable.current=point
      clearTimeout(timeout)
      timeout=setTimeout(capture,250)
    }
    const flush=()=>{clearTimeout(timeout);capture(true)}
    const hidden=()=>{if(document.visibilityState==='hidden')flush();else departure.current=null}
    align()
    // Only the first landing follows a deep link. A later resize, lazy
    // experiment or map return must leave the user's active control alone.
    if(entry&&(entry.anchor||entry.sectionId!=='introduction')&&document.activeElement===document.body&&
      !document.querySelector('dialog[open],[role="combobox"][aria-expanded="true"]')){
      const block=blocks.find(item=>item.dataset.readingSection===entry.sectionId)
      if(block)focusReadingPoint(block,entry.anchor?.id)
    }
    // Continue settling a restored chapter if an earlier lazy block grows.
    // User input releases the pin, but a later rotation still has an anchor.
    // Lazy experiments may replace a placeholder twice in one delivery.
    // Read and realign the settled layout outside ResizeObserver's own pass.
    let frame:number|undefined
    const observer=new ResizeObserver(()=>{
      if(frame===undefined)frame=requestAnimationFrame(()=>{frame=undefined;resize()})
    })
    observer.observe(panel)
    if(panel.firstElementChild)observer.observe(panel.firstElementChild)
    panel.addEventListener('scroll',handle,{passive:true})
    for(const type of ['pointerdown','wheel','keydown','touchstart'])panel.addEventListener(type,stop,{passive:true})
    window.addEventListener('pagehide',flush)
    document.addEventListener('visibilitychange',hidden)
    return ()=>{
      stop()
      jump.current=null
      observer.disconnect()
      if(frame!==undefined)cancelAnimationFrame(frame)
      if(landing!==undefined)cancelAnimationFrame(landing)
      clearTimeout(timeout)
      panel.removeEventListener('scroll',handle)
      for(const type of ['pointerdown','wheel','keydown','touchstart'])panel.removeEventListener(type,stop)
      window.removeEventListener('pagehide',flush)
      document.removeEventListener('visibilitychange',hidden)
    }
  },[article.data,topic.id,visible])
  function goTo(id:string,anchorId?:string){
    const block=chaptersRef.current.find(item=>item.dataset.readingSection===id)
    if(!block||!scroll.current)return
    if(anchorId==='activity')setRequestedLab({id})
    if(id==='sources'&&bibliography.current){
      // The scroll range must include every citation before measuring it.
      bibliography.current.open=true
      setSourcesOpen(true)
    }
    const anchor=anchorId?{id:anchorId,offset:0}:undefined
    jump.current?.({sectionId:id,offset:0,updatedAt:Date.now(),anchor})
    focusReadingPoint(block,anchorId)
  }
  const shortcuts={topic,activities:topic.reading?.activities??[],sources:article.data?.sources.length??0,seriesId,jump:goTo}
  const chooseChapter=(value:string)=>value.startsWith('activity:')?goTo(value.slice(9),'activity'):goTo(value)
  const references=useMemo(()=>chapterReferences(article.data),[article.data])
  const mapLinks=useMemo(()=>article.data?sectionMapLinks(article.data):new Map<string,string[]>(),[article.data])
  const entryIndex=initial.current?.sectionId==='sources'?(article.data?.sections.length??0):article.data?.sections.findIndex(s=>s.id===initial.current?.sectionId)??-1
  const parts=article.data?.parts
  const essay=article.data?.presentation==='essay'
  const activePart=article.data?.sections.find(item=>item.id===section)?.partId
  const chapters=useMemo(()=>article.data?.sections.filter(item=>!item.continuation)||[],[article.data])
  const currentIndex=article.data?.sections.findIndex(item=>item.id===section)??-1
  const currentChapter=section==='sources'?'sources':currentIndex<0?'introduction':article.data!.sections.slice(0,currentIndex+1).filter(item=>!item.continuation).at(-1)?.id
  const category=topicGroups.find(group=>group.id===topic.group)?.name
  const related=(topic.reading?.relatedTopicIds||[]).map(id=>topics.find(t=>t.id===id)).filter((t):t is Topic=>!!t)
  return <section className={'topic-reading-page'+(essay?' reading-essay':'')} hidden={!visible} aria-label="完整专题阅读" data-reading-topic={topic.id} onClickCapture={event=>{
    const action=lastAction.current=event.target instanceof Element?event.target.closest<HTMLElement>('button,a,select'):null
    departure.current=null
    if(action?.dataset.readingAnchor?.startsWith('story-')&&!event.button&&!event.metaKey&&!event.altKey&&!event.ctrlKey&&!event.shiftKey)departure.current=scroll.current&&linkPosition(scroll.current,action)||null
  }}>
    <div className="reading-toolbar"><div aria-hidden="true" className="article-read-progress" ref={progressBar}/><button onClick={()=>leave(onBack)}><ArrowLeft size={16}/>返回地图</button><span>{topic.title}</span><div><button onClick={onSave} aria-label={saved?'取消收藏专题':'收藏专题'} aria-pressed={saved}><Bookmark size={16} fill={saved?'currentColor':'none'}/><span>{saved?'已收藏':'收藏专题'}</span></button><button onClick={()=>leave(onShare)} aria-label="分享专题阅读"><Share2 size={16}/></button><button onClick={()=>leave(onLibrary)}><BookOpen size={16}/>主题目录</button></div></div>
    <div className="reading-layout">
      <nav className={'reading-toc'+(parts?' reading-toc-grouped':'')} aria-label="专题章节"><span>本篇内容 · 可自由选读</span>{import.meta.env.SSR?
        <div className="static-chapters">
          <a href="#introduction">主题概览</a>
          {chapters.map(s=><a key={s.id} href={'#'+s.id}>{s.title}</a>)}
          <a href="#sources">资料来源</a>
        </div>:<>
          <label className="reading-chapter-select">跳转章节<select aria-label="跳转专题章节" value={currentChapter} onChange={event=>chooseChapter(event.target.value)}>
            <option value="introduction">主题概览</option>
            {parts?parts.map(part=><optgroup key={part.id} label={part.title}>
              {chapters.filter(s=>s.partId===part.id).map(s=><option key={s.id} value={s.id}>{s.title}</option>)}
            </optgroup>):chapters.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}
            <ExtraOptions options={shortcuts}/>
          </select></label>
          {parts?<div className="reading-toc-groups">{parts.map(part=><details key={part.id} open={activePart===part.id||undefined}>
            <summary>{part.title}</summary>
            {chapters.filter(s=>s.partId===part.id).map(s=><button key={s.id} aria-current={currentChapter===s.id?'location':undefined} onClick={()=>goTo(s.id)}>
              {s.id===part.sectionId&&part.title===s.title?'本组概览':s.title}
            </button>)}
          </details>)}</div>:<div className="reading-toc-flat">
            <button aria-current={section==='introduction'?'location':undefined} onClick={()=>goTo('introduction')}>主题概览</button>
            {chapters.map(s=><button key={s.id} aria-current={currentChapter===s.id?'location':undefined} onClick={()=>goTo(s.id)}>{s.title}</button>)}
          </div>}
          <SidebarLinks options={shortcuts}/>
        </>}</nav>
      <div className="reading-body" ref={scroll}>
        {article.error?<div className="reading-load-error" role="alert"><h1>这篇专题暂未加载成功</h1><p>地图和简要介绍仍可使用。</p><button onClick={article.retry}>重新加载</button><button onClick={onBack}>返回地图</button></div>:!article.data?<p className="reading-loading" role="status">正在加载专题…</p>:<article className="reading-article">
          <section id="introduction" data-reading-section="introduction"><header className="reading-title"><p className="eyebrow">山河图 · {category}</p><h1 tabIndex={-1}>{article.data.title}</h1><ReadingMeta options={shortcuts} chapters={parts?parts.length+' 组章节':chapters.length+' 节内容'}/><p>{article.data.introduction}</p></header>
          <StoryLinks topic={topic.id}/>
          {!essay&&topic.reading?.coverId&&<ReadingFigure id={topic.reading.coverId} onExplore={explorePlace}/>}
          {parts&&<div className="reading-part-index" aria-label="选择阅读内容">{parts.map(part=><button key={part.id} onClick={()=>goTo(part.sectionId)}><strong>{part.title}</strong>{!essay&&<span>{part.description}</span>}<ArrowRight size={16}/></button>)}</div>}
          </section>
          {article.data.sections.map((s,index)=><section key={s.id} className={"article-section"+(s.continuation?" reading-continuation":"")+(parts?.some(part=>part.sectionId===s.id)?" article-part-start":"")} id={s.id} aria-label={s.continuation?s.title:undefined} tabIndex={s.continuation?-1:undefined} data-reading-section={s.id}>
            <h2 hidden={s.continuation} tabIndex={-1}>{s.title}</h2>
            {s.mediaPlacement==='before-text'&&s.mediaIds?.filter(id=>essay||id!==topic.reading?.coverId).map(id=><ReadingFigure key={id} id={id} onExplore={explorePlace}/>)}
            {s.paragraphs.map((p,index)=><Fragment key={index}><p data-reading-anchor={'paragraph-'+index}>{p}</p>{s.mediaIds?.filter(id=>s.mediaAfterParagraph?.[id]===index).map(id=><ReadingFigure key={id} id={id} onExplore={explorePlace}/>)}</Fragment>)}
            {s.mediaPlacement!=='before-text'&&s.mediaIds?.filter(id=>s.mediaAfterParagraph?.[id]===undefined&&(essay||id!==topic.reading?.coverId)).map(id=><ReadingFigure key={id} id={id} onExplore={explorePlace}/>)}
            {s.activity&&<div className="activity-anchor" data-reading-anchor="activity" tabIndex={-1}><ReadingActivity kind={s.activity} sectionId={s.id} priority={index===entryIndex} behind={index<entryIndex} reveal={requestedLab?.id===s.id?requestedLab:undefined}/></div>}
            {!!s.visuals?.length&&<TopicVisuals visuals={s.visuals} onPick={explorePlace}/>}
            {s.terms?.map(term=><details className="reading-term" key={term.term}><summary>{term.term}</summary><p>{term.definition}</p></details>)}
            {references.has(s.id)&&<ChapterSources chapter={references.get(s.id)!} sources={article.data!.sources} share={onShare}/>}
            <ReadingMapLinks ids={mapLinks.get(s.id)||[]} labels={s.mapLabels} onPick={explorePlace}/>
            <StoryLinks topic={topic.id} chapter={s.id} seriesId={seriesId}/>
            {seriesId&&<NextInSeries seriesId={seriesId} topic={topic.id} chapter={s.id} onRead={(...args)=>leave(()=>onRead(...args))} onLibrary={()=>leave(onLibrary)}/>}
          </section>)}
          {!essay&&!!topic.visuals?.length&&<section className="article-section" data-reading-section="comparison"><h2 tabIndex={-1}>放在一起比较</h2><TopicVisuals visuals={topic.visuals} onPick={explorePlace}/></section>}
          {!!related.length&&<section className="article-section"><h2>接着读什么</h2><div className="reading-related">{related.map(t=><a href={topicPath(t.id)} key={t.id} onClick={event=>followTopicLink(event,()=>leave(()=>onRead(t)))}><span>{t.title}<small>{t.description}</small></span><ArrowRight size={16}/></a>)}</div></section>}
          <footer id="sources" className="article-sources" data-reading-section="sources">
            <details ref={bibliography} open={sourcesOpen} onToggle={event=>{
              const open=event.currentTarget.open
              if(open!==sourcesOpen){setSourcesOpen(open);capture()}
            }}>
              <summary>资料来源与图片说明 · {article.data.sources.length} 项参考</summary>
              <p>正文为原创中文讲解。照片、地图与观测资料的出处见图注和各项来源。本文更新于 {article.data.updatedAt}。</p>
              <ReadingSources sources={article.data.sources} open={sourcesOpen}
                jump={index=>goTo('sources','source-'+index)} share={onShare}/>
            </details>
            <button onClick={()=>leave(onLibrary)}>浏览其他主题 <ArrowRight size={15}/></button>
          </footer>
        </article>}
      </div>
    </div>
  </section>
}
