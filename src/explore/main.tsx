import {lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowLeft, ArrowUpRight, BookOpen, Check, Compass, Copy, Moon, Sun} from 'lucide-react'
import ShareLinkDialog from '../components/ShareLinkDialog'
import LoadBoundary from '../components/LoadBoundary'
import {useAppearance} from '../lib/appearance'
import {createPreferenceWriter,loadPreferences} from '../lib/storage'
import {pageHistory} from '../lib/page-history'
import {readingOrigin, stories, storyPath, storyReading} from './stories'
import {resolveLesson} from './series'
import {lastStoryView,rememberExploration,saveStoryView} from './recent'
import type {StoryProps} from './types'
import '../appearance.css'
import './story.css'

const base = import.meta.env.BASE_URL
const id = location.pathname.slice(base.length).replace(/index\.html$/,'').split('/')[1] || new URLSearchParams(location.search).get('story')
const story = stories.find(s => s.id === id)
const lesson=resolveLesson(location.search,story?.id)
const origin=story&&readingOrigin(story.id,location.search)
const articleHref=lesson?.chapter||origin?.href||(story?storyReading(story):'')
const restored=story?lastStoryView(story.id,pageHistory.state?.terraAtlasEntryId):undefined
if(restored!==undefined&&restored!==location.hash.slice(1)){
  const url=new URL(location.href)
  url.hash=restored
  pageHistory.replace({...pageHistory.state,terraAtlasUrl:url.href},url.href)
}
// Bind pending continuous updates to this history entry, never another tab's share URL.
if (!pageHistory.state?.terraAtlasEntryId) {
  const referrer = document.referrer ? new URL(document.referrer) : null
  const fromSite = referrer?.origin === location.origin && history.length > 1
  const fromDirectory = fromSite && referrer.pathname === base+'topics/'
  const fromGallery = fromSite && referrer.pathname === base+'explore/' && !!story
  const fromMap = fromSite && referrer.pathname === base
  const fromReader = fromSite && referrer.pathname.startsWith(base+'topics/') && !fromDirectory
  pageHistory.replace({...pageHistory.state, terraAtlasEntryId:crypto.getRandomValues(new Uint32Array(4)).join('-'),
    terraAtlasUrl:location.href, fromDirectory,fromGallery,fromReader,fromMap})
}
const {fromGallery,fromDirectory,fromReader,fromMap}=pageHistory.state||{}
const backTitle=fromGallery?'互动地理':fromReader?'专题':fromMap?'地图':'学主题'
const modules = import.meta.glob<{default: ComponentType<StoryProps>}>('./[A-Z]*.tsx')
const loadStory = Object.entries(modules).find(([key]) => key.toLowerCase() === './' + id?.replaceAll('-', '') + '.tsx')?.[1]
const LazyExperience=loadStory&&lazy(loadStory)
const loadGallery=()=>import('./gallery')
const LazyGallery=lazy(loadGallery)

// Mobile text enlargement can change the rendered font without changing
// viewport or media-query units. Keep just the tools sticky when it does.
function useStoryHeading() {
  const heading=useRef<HTMLHeadingElement>(null)
  useLayoutEffect(()=>{
    const title=heading.current
    if(!title)return
    const root=document.documentElement
    let frame=0
    const clear=()=>{
      delete root.dataset.storyText
      root.style.removeProperty('--story-heading')
    }
    const measure=()=>{
      frame=0
      const style=getComputedStyle(title)
      const baseSize=parseFloat(style.getPropertyValue('--story-title-size'))
      if(parseFloat(style.fontSize)<=baseSize+.5&&parseFloat(getComputedStyle(document.body).fontSize)<20){
        if(root.dataset.storyText)clear()
        return
      }
      if(!root.dataset.storyText)root.dataset.storyText='large'
      const height=title.offsetHeight+'px'
      if(root.style.getPropertyValue('--story-heading')!==height)root.style.setProperty('--story-heading',height)
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)}
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule)
    observer?.observe(title)
    window.addEventListener('resize',schedule)
    measure()
    return ()=>{
      observer?.disconnect()
      window.removeEventListener('resize',schedule)
      cancelAnimationFrame(frame)
      clear()
    }
  },[])
  return heading
}
function Explorer({Gallery=LazyGallery,Experience=LazyExperience}:{
  Gallery?:ComponentType;Experience?:ComponentType<StoryProps>
}) {
  const [preferences]=useState(()=>createPreferenceWriter(loadPreferences()))
  const saved=useSyncExternalStore(preferences.subscribe,preferences.snapshot,preferences.snapshot)
  const [,setAppearance,theme]=useAppearance(saved.appearance)
  function toggleTheme(){
    const next=theme==='dark'?'light':'dark'
    setAppearance(next)
    preferences.setAppearance(next)
  }
  const [hash, setHash] = useState(() => restored??location.hash.slice(1))
  const current = useRef(hash)
  const params = useMemo(() => new URLSearchParams(hash), [hash])
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState('')
  const timer = useRef<number>(undefined)
  const heading = useStoryHeading()

  useEffect(() => {
    const restore = () => {
      current.current = location.hash.slice(1)
      if(story)saveStoryView(story.id,current.current,pageHistory.state?.terraAtlasEntryId)
      setHash(current.current)
      setCopied(false)
    }
    const leave = () => { if(story)rememberExploration(story.id,current.current) }
    window.addEventListener('pagehide',leave)
    window.addEventListener('hashchange', restore)
    window.addEventListener('popstate', restore)
    return () => {
      window.removeEventListener('pagehide',leave)
      window.removeEventListener('hashchange', restore)
      window.removeEventListener('popstate', restore)
      clearTimeout(timer.current)
    }
  }, [])
  const update = useCallback<StoryProps['update']>((patch) => {
    const next = new URLSearchParams(current.current)
    for (const [key,value] of Object.entries(patch)) {
      if (value === null) next.delete(key)
      else next.set(key, String(value))
    }
    const result = next.toString()
    if (result === current.current) return
    current.current = result
    setHash(result)
    setCopied(false)
    pageHistory.remember(pageHistory.state, location.pathname + location.search + (result ? '#' + result : ''))
    // While writes to history are throttled, the URL can lag the controls.
    // Save the small, tab-local fragment before a mobile reload can suspend
    // the document. The browser may skip pagehide altogether.
    if(story)saveStoryView(story.id,result,pageHistory.state?.terraAtlasEntryId)
  }, [])
  const share = async () => {
    const url = story ? location.origin + location.pathname + location.search + (current.current ? '#' + current.current : '') : location.href
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 2300)
    } catch {
      setManual(url)
    }
  }

  return <>
    <header className="story-bar">
      <a href={fromGallery?base+'explore/':fromReader&&story?articleHref:fromMap?base:lesson?.directory||base+'topics/'} className="story-back" aria-label={'返回'+backTitle} onClick={event=>{
        if(!(fromDirectory||fromGallery||fromReader||fromMap)||event.button||event.ctrlKey||event.shiftKey||event.metaKey||event.altKey)return
        event.preventDefault()
        history.back()
      }}><ArrowLeft size={17}/><span>{backTitle}</span></a>
      <h1 ref={heading}>{story?.title || '互动地理'}</h1>
      <nav aria-label="作品工具">
        {story && <a href={articleHref} aria-label={'阅读全文 · '+(lesson?.item.title||origin?.label||story.reading)}><BookOpen size={17}/><span>{lesson?'读本节':'阅读全文'}</span></a>}
        <button onClick={toggleTheme} aria-label={theme === 'dark' ? '切换日间模式' : '切换夜间模式'}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}</button>
        <button onClick={share} aria-label="复制当前探索链接">{copied ? <Check size={17}/> : <Copy size={16}/>}<span>{copied ? '已复制' : '分享'}</span></button>
      </nav>
    </header>
    <main className="story-main">
      <LoadBoundary label={story?'互动作品':'互动目录'}>
        <Suspense fallback={<p role="status" className="story-wait">正在打开{story?.name||'互动目录'}…</p>}>
          {Experience?<Experience params={params} update={update}/>:<Gallery/>}
        </Suspense>
      </LoadBoundary>
    </main>
    <footer className={'story-end'+(story?'':' gallery-end')}>
      {story&&<>
      <nav className="story-journey" aria-label="继续学习">
        <a className="story-essay" href={articleHref}><BookOpen size={18}/>{lesson?'本节 · '+lesson.item.title:origin?'回到正文 · '+origin.label:'阅读《'+story.reading+'》'}<ArrowUpRight size={15}/></a>
        <a className="story-essay" href={base+'explore/'}><Compass size={18}/>全部互动<ArrowUpRight size={15}/></a>
      </nav>
      {lesson&&<nav aria-label="系列连读" className="story-series">
        <a href={lesson.directory}>{lesson.group.title} · {lesson.index+1} / {lesson.group.items.length}</a>
        {lesson.next&&<a href={lesson.next.href}>接着读 · {lesson.next.title}<ArrowUpRight size={16}/></a>}
        {lesson.next?.experiment&&<a href={lesson.next.experiment}><Compass size={17}/>直接做下一节的实验</a>}
        {lesson.next?.work&&<a href={lesson.next.work.href}><Compass size={17}/>下一部互动 · {lesson.next.work.story.name}</a>}
      </nav>}
      <h2>接着探索</h2>
      <div>{stories.filter(s => s !== story).map(s => <a key={s.id} href={storyPath(s.id)}><small>{s.kind}</small><strong>{s.title} <ArrowUpRight size={16}/></strong></a>)}</div>
      </>}
      <a className="story-home" href={base}>山河图 · 回到自由探索地图</a>
    </footer>
    <div role="status" className="story-confirm">{copied && '已复制当前探索链接'}</div>
    {manual && <ShareLinkDialog label="分享当前探索" url={manual} onClose={()=>setManual('')}/>}
  </>
}
const container=document.getElementById('root')!
const root=createRoot(container)
// Keep the static title and reading links visible while the preloaded module
// resolves. Mount it directly to avoid a second Suspense fallback on entry.
if(story&&loadStory){
  void loadStory().then(module=>root.render(<Explorer Experience={module.default}/>))
    .catch(()=>root.render(<Explorer/>)) // LoadBoundary provides the retry link.
}else if(container.querySelector('.works-catalogue')){
  void loadGallery().then(module=>root.render(<Explorer Gallery={module.default}/>)).catch(()=>{
    // The static links still work if the optional JS chunk cannot be loaded.
    const catalogue=container.querySelector<HTMLElement>('.works-catalogue')
    catalogue?.querySelectorAll<HTMLImageElement>('img[data-cover]:not([src])').forEach(img=>{img.src=base+img.dataset.cover})
  })
}else root.render(<Explorer/>)
