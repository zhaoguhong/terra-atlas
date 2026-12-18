import {topicPath,followTopicLink} from '../lib/topic-url'
import {ArrowLeft,ArrowRight,Bookmark,BookOpen,Check,Globe2,Layers,LocateFixed,MapPin,Search,Share2,X} from 'lucide-react'
import LoadBoundary from './LoadBoundary'
import {lazy,Suspense,useLayoutEffect,useRef,type ReactNode} from 'react'
import {cardsById} from '../lib/catalog'
import {topicGroups,topicKindNames,topicsForScope} from '../lib/topics'
import {useLandscapeLayout} from '../lib/mobile-layout'
import type {Selection,Topic,TopicGroup,TopicScope} from '../types'
import {mediaById} from '../lib/reading'
import {topicLibraryLayouts,useTopicLibraryLayout} from '../lib/topic-library-layout'

const TopicGuidePanel=lazy(()=>import('./TopicGuidePanel'))
const scopeOptions=[{id:'all',name:'全部主题'},{id:'china',name:'中国地理'},{id:'world',name:'世界地理'}] as const

export default function TopicPanel({mapMode=false,scope,query,topic,library,group,readingProgress,selection,controls,learningTools,detail,onScope,onQuery,onGroup,onStart,onRead,onLibrary,onExit,onPick,onOverview,onSave,onShare,sheet,onSheet,onBack,canGoBack=false,onShowMap}:{
  readingProgress?:Record<string,{sectionId:string}>;mapMode?:boolean;scope:TopicScope;query:string;topic:Topic|null;library:boolean;group:TopicGroup|'all';selection:Selection|null;controls:ReactNode;learningTools?:ReactNode;detail:ReactNode;
  onScope:(scope:TopicScope)=>void;onQuery:(query:string)=>void;onGroup:(group:TopicGroup|'all')=>void;onStart:(topic:Topic)=>void;onRead:(topic:Topic,sectionId?:string)=>void;onLibrary:()=>void;onExit:()=>void;
  onPick:(id:string)=>void;onOverview:()=>void;onSave:()=>void;onShare:()=>void;sheet:'peek'|'half'|'full';onSheet:(sheet:'peek'|'half'|'full')=>void;
  onBack?:()=>void;canGoBack?:boolean;onShowMap?:()=>void;
}){
  const landscape=useLandscapeLayout()
  const [layout,chooseLayout]=useTopicLibraryLayout()
  const panelRef=useRef<HTMLDivElement>(null)
  const allTopics=topicsForScope(scope)
  const search=query.trim().toLocaleLowerCase()
  const matches=(entry:Topic)=>!search||[entry.title,entry.description,entry.question,...(entry.reading?.keywords||[]),...(entry.reading?.chapters||[]).map(chapter=>chapter.title),...(entry.modules||[]).flatMap(module=>[module.title,module.description]),...entry.stops.flatMap(id=>{const card=cardsById.get(id);return card?[card.name,card.englishName,...card.aliases]:[]})].join(' ').toLocaleLowerCase().includes(search)
  const matchingTopics=allTopics.filter(matches)
  const available=matchingTopics.filter(entry=>group==='all'||entry.group===group)
  useLayoutEffect(()=>{
    const scroll=panelRef.current?.closest('.explorer-scroll')
    if(scroll)scroll.scrollTop=0
  },[topic?.id,selection?.card.id,selection?.subtype,library,group,scope])
  const entryCard=(entry:Topic)=>{
    const cover=entry.reading&&mediaById.get(entry.reading.coverId)
    const last=readingProgress?.[entry.id]
    const chapter=last&&entry.reading?.chapters?.find(c=>c.id===last.sectionId)
    return <div className={'topic-library-card'+(topic?.id===entry.id?' topic-current':'')} key={entry.id}>
      <button className="topic-card-open" aria-label={(mapMode?'选择主题地图：':'打开专题：')+entry.title} aria-current={topic?.id===entry.id?'true':undefined} onClick={()=>mapMode?onStart(entry):onRead(entry)}>
        <span>{entry.shared?'中国与世界':entry.region==='china'?'中国':'世界'} · {mapMode?entry.stops.length+' 个地图案例':entry.reading?.parts?entry.reading.parts.length+' 组章节 · 按需选读':entry.reading?'约 '+entry.reading.minutes+' 分钟':topicKindNames[entry.kind]}</span>
        <strong>{entry.title}</strong>
        {!mapMode&&chapter&&<small className="topic-last-section">读至 · {chapter.title}</small>}
        {!mapMode&&layout==='cards'&&cover&&<img className="topic-cover-preview" src={import.meta.env.BASE_URL+cover.path} alt={cover.alt} width={480} height={180} loading="lazy"/>}
        {(mapMode||layout!=='directory')&&<p>{entry.description}</p>}
        {topic?.id===entry.id?<span className="topic-current-label"><Check size={13}/>当前主题</span>:<ArrowRight size={15}/>}
      </button>
      {search&&entry.reading?.parts?.filter(part=>[part.title,...part.keywords].join(' ').toLocaleLowerCase().includes(search)).map(part=><button className="topic-chapter-match" key={part.id} onClick={()=>onRead(entry,part.sectionId)}><BookOpen size={13}/><span>直达章节 · {part.title}</span><ArrowRight size={13}/></button>)}
      {search&&entry.reading?.chapters?.filter(chapter=>chapter.title.toLocaleLowerCase().includes(search)).map(chapter=><button className="topic-chapter-match" key={chapter.id} onClick={()=>onRead(entry,chapter.id)}><BookOpen size={13}/><span>直达章节 · {chapter.title}</span><ArrowRight size={13}/></button>)}
      <div className="topic-card-actions"><a className="read-topic" href={topicPath(entry.id)} onClick={event=>followTopicLink(event,()=>onRead(entry))} aria-label={'阅读专题：'+entry.title}><BookOpen size={13}/>{!mapMode&&layout==='directory'?'阅读':'阅读专题'}</a><button onClick={()=>onStart(entry)} aria-label={'在地图上看：'+entry.title}><MapPin size={13}/>{!mapMode&&layout==='directory'?'地图':'看地图'}</button></div>
    </div>
  }
  if(library||!topic)return <div className={'topic-library'+(mapMode?' map-topic-library':'')} data-topic-layout={mapMode?'map':layout} ref={panelRef}>
    <div className="explorer-intro theme-catalogue-heading">{!mapMode&&<><h1>学主题</h1></>}<p>{mapMode?'选一个主题，在地图上观察它的分布与联系。':'挑一个感兴趣的专题，也可以搜索地名或直达章节。'}</p></div>
    {topic&&<button className="topic-resume" onClick={onOverview}><Layers size={15}/><span>继续看 · {topic.title}</span><ArrowRight size={14}/></button>}
    <div className="catalogue-filters">
    <div className="topic-scope"><span className={mapMode?"topic-filter-label":"sr-only"} id="topic-scope-label"><Globe2 size={13}/>主题范围</span><div className="topic-scope-options" role="group" aria-labelledby="topic-scope-label">{scopeOptions.map(item=><button key={item.id} aria-label={item.name} aria-pressed={scope===item.id} onClick={()=>onScope(item.id)}><span>{item.name}</span><small aria-hidden="true">{topicsForScope(item.id).length}</small></button>)}</div></div>
    <label className="topic-search"><Search size={15}/><input type="search" aria-label="搜索主题和主题成员" placeholder="搜索主题或地点，如高原、黄河" value={query} onChange={event=>onQuery(event.target.value)}/>{query&&<button type="button" onClick={()=>onQuery('')} aria-label="清空主题搜索"><X size={14}/></button>}</label>
    </div>
    <details className="topic-category-filters" open={!mapMode||group!=='all'||undefined}><summary>内容分类 · {group==='all'?'全部':topicGroups.find(item=>item.id===group)?.name}</summary>
    <div className="topic-categories" aria-label="主题分类"><button aria-label="全部分类" aria-pressed={group==='all'} onClick={()=>onGroup('all')}>全部分类 <span aria-hidden="true">{matchingTopics.length}</span></button>{topicGroups.map(item=><button key={item.id} aria-label={item.name} aria-pressed={group===item.id} onClick={()=>onGroup(item.id)}>{item.name} <span aria-hidden="true">{matchingTopics.filter(entry=>entry.group===item.id).length}</span></button>)}</div>
    </details>
    {(scope!=='all'||group!=='all'||query)&&<button className="text-button" onClick={()=>{onScope('all');onQuery('');onGroup('all')}}>重置主题筛选</button>}
    <div className="topic-catalogue-toolbar"><p className="topic-result-count" role="status">{scopeOptions.find(item=>item.id===scope)?.name}{group!=='all'&&` · ${topicGroups.find(item=>item.id===group)?.name}`} · {search?'找到 ':''}{available.length} 个主题{search&&` · “${query.trim()}”`}</p>{!mapMode&&<div className="topic-layout-switch" role="group" aria-label="主题展示方式">{topicLibraryLayouts.map(item=><button key={item.id} aria-pressed={layout===item.id} onClick={()=>chooseLayout(item.id)}>{item.label}</button>)}</div>}</div>
    <div className="topic-library-groups">{topicGroups.filter(item=>group==='all'||group===item.id).map(item=>{
      const entries=available.filter(entry=>entry.group===item.id)
      return entries.length?<section className="topic-group" key={item.id} aria-label={item.name+'主题'}><div className="section-label"><BookOpen size={14}/><span>{item.name}</span><small>{entries.length} 个主题</small></div><p className="topic-group-description">{item.description}</p><div className="topic-list">{entries.map(entryCard)}</div></section>:null
    })}</div>
    {!available.length&&<div className="topic-empty"><BookOpen size={22}/><p>没有找到匹配的主题。</p><span>可以换一个地名，或调整主题范围和分类。</span><button onClick={()=>{onQuery('');onScope('all');onGroup('all')}}>查看全部主题</button></div>}
    <p className="topic-library-note"><Globe2 size={13}/>气候、人口等共用主题在中国与世界范围均可阅读。</p>
  </div>
  const memberIndex=selection?topic.stops.indexOf(selection.card.id):-1
  const member=memberIndex!==-1
  const selectedModule=selection?topic.modules?.find(module=>module.stops.includes(selection.card.id)):undefined
  const showDetail=!!(selection&&detail)
  const cardSheetControls=<div className="topic-reader-sizes mobile-only" aria-label="知识卡片布局"><button aria-label={sheet==='full'?'返回地图与卡片':'卡片全屏'} onClick={()=>onSheet(sheet==='full'?'half':'full')}>{sheet==='full'?(landscape?'并排':'半屏'):'展开阅读'}</button><button className="topic-close-card" aria-label="关闭知识卡片" title="关闭地点，返回主题全览" onClick={onOverview}><X size={13}/></button></div>
  return <div className="topic-reader" data-topic-id={topic.id} data-detail={showDetail||undefined} ref={panelRef}>
    <div className="topic-sticky-nav">
      <div className="topic-reader-nav"><button onClick={onLibrary}><ArrowLeft size={14}/>返回主题列表</button><div className="topic-actions">{onShowMap&&<button className="topic-show-map" onClick={onShowMap} aria-label="查看主题地图" title="查看地图"><LocateFixed size={14}/><span>看地图</span></button>}<button onClick={onSave} aria-label="保存主题视图" title="保存主题视图"><Bookmark size={14}/></button><button onClick={onShare} aria-label="分享主题" title="分享主题"><Share2 size={14}/></button><button onClick={onExit} aria-label="退出主题" title="退出主题，回到自由探索"><X size={15}/><span>自由探索</span></button></div></div>
      {showDetail&&<>
        <div className="topic-breadcrumb" aria-label="当前阅读位置"><span>{topic.title}</span><span aria-hidden="true">›</span><strong title={selection!.card.name}>{selection!.card.name}</strong></div>
        <div className="topic-detail-navigation"><button onClick={onOverview}><ArrowLeft size={13}/>主题全览</button>{member&&<label><span className="sr-only">切换主题成员</span><select aria-label="切换主题成员" value={selection!.card.id} onChange={event=>onPick(event.target.value)}>{topic.stops.map((id,index)=><option key={id} value={id}>{index+1}. {cardsById.get(id)?.name||id}</option>)}</select></label>}{!member&&canGoBack&&onBack&&<button onClick={onBack}>返回上一地点<ArrowLeft size={13}/></button>}</div>
        {member&&<nav className="topic-member-pagination" aria-label="主题成员翻页"><button aria-label="上一个主题成员" disabled={memberIndex===0} onClick={()=>onPick(topic.stops[memberIndex-1])}><ArrowLeft size={13}/><span>上一个</span></button><span aria-live="polite">{memberIndex+1} / {topic.stops.length}</span><button aria-label="下一个主题成员" disabled={memberIndex===topic.stops.length-1} onClick={()=>onPick(topic.stops[memberIndex+1])}><span>下一个</span><ArrowRight size={13}/></button>{cardSheetControls}</nav>}{!member&&cardSheetControls}
      </>}
    </div>
    <div className="topic-heading"><span className="eyebrow">{topicGroups.find(item=>item.id===topic.group)?.name} · {topicKindNames[topic.kind]}</span><h1>{topic.title}</h1></div>
    {!showDetail&&<div className="topic-sheet-controls mobile-only" aria-label="主题介绍布局"><button aria-label={sheet==='full'?'返回主题与地图':'主题阅读'} onClick={()=>onSheet(sheet==='full'?'half':'full')}>{sheet==='full'?'返回地图':'展开阅读'}</button></div>}
    {showDetail?<>
      {selectedModule&&<p className="topic-member-context"><Layers size={13}/><span>所属模块 · {selectedModule.title}</span></p>}
      {!member&&<div className="topic-related-notice"><BookOpen size={15}/><p>这是从当前主题延伸探索的地点。主题仍保留，可返回主题全览继续选择成员。</p></div>}
      <div className="topic-detail">{detail}</div>
      <div className="topic-reading-footer"><button onClick={onOverview}><ArrowLeft size={14}/>返回主题全览</button>{member&&memberIndex<topic.stops.length-1&&<button onClick={()=>onPick(topic.stops[memberIndex+1])}>继续看 · {cardsById.get(topic.stops[memberIndex+1])?.name}<ArrowRight size={14}/></button>}</div>
    </>:<>
      {controls}
      <LoadBoundary label="地图导读" resetKey={topic.id}>
        <Suspense fallback={<p role="status">正在打开地图导读…</p>}>
          <TopicGuidePanel entry={topic} sheet={sheet} onSheet={onSheet} onPick={onPick} onRead={onRead}>
            {learningTools}
          </TopicGuidePanel>
        </Suspense>
      </LoadBoundary>
    </>}
  </div>
}
