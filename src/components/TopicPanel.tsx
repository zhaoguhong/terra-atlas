import {ArrowLeft,ArrowRight,Bookmark,BookOpen,Layers,LocateFixed,MapPin,Share2,X} from 'lucide-react'
import LoadBoundary from './LoadBoundary'
import {topicGroups,topicKindNames} from '../lib/topics'
import {lazy,Suspense,useRef,useLayoutEffect,type ReactNode} from 'react'
import {cardsById} from '../lib/catalog'
import {useLandscapeLayout} from '../lib/mobile-layout'
import {useMapStoryReturn} from './useMapStoryReturn'
import type {Selection,Topic,TopicGroup,TopicScope,ReadingProgress} from '../types'
import type {ReadTopic} from '../lib/reading'

const TopicGuidePanel=lazy(()=>import('./TopicGuidePanel'))
const LazyLibrary=lazy(()=>import('./TopicLibrary'))

export default function TopicPanel({Library,mapMode=false,scope,query,topic,library,group,readingProgress,seriesId,onSeries,onlyActivities,onActivities,selection,controls,learningTools,detail,onScope,onQuery,onGroup,onStart,onRead,onLibrary,onExit,onPick,onOverview,onSave,onShare,sheet,onSheet,onBack,canGoBack=false,onShowMap}:{
  Library?:typeof import('./TopicLibrary').default
  onlyActivities:boolean;onActivities:(enabled:boolean)=>void;seriesId:string;onSeries:(id:string)=>void;readingProgress?:Record<string,ReadingProgress>;mapMode?:boolean;scope:TopicScope;query:string;topic:Topic|null;library:boolean;group:TopicGroup|'all';selection:Selection|null;controls:ReactNode;learningTools?:ReactNode;detail:ReactNode;
  onScope:(scope:TopicScope)=>void;onQuery:(query:string)=>void;onGroup:(group:TopicGroup|'all')=>void;onStart:(topic:Topic)=>void;onRead:ReadTopic;onLibrary:()=>void;onExit:()=>void;
  onPick:(id:string)=>void;onOverview:()=>void;onSave:()=>void;onShare:()=>void;sheet:'peek'|'half'|'full';onSheet:(sheet:'peek'|'half'|'full')=>void;
  onBack?:()=>void;canGoBack?:boolean;onShowMap?:()=>void;
}){
  const landscape=useLandscapeLayout()
  const TopicLibrary=Library||LazyLibrary
  const panelRef=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const scroll=panelRef.current?.closest('.explorer-scroll')
    if(scroll)scroll.scrollTop=0
  },[topic?.id,selection?.card.id,selection?.subtype,library,group,scope])
  useMapStoryReturn(library||!topic?null:panelRef,!mapMode?null:library||!topic
    ?`library:${scope}:${group}:${query}`
    :`topic:${topic.id}:${selection?.card.id||'overview'}:${selection?.subtype||''}`)
  if(library||!topic)return <LoadBoundary label="主题目录">
    <Suspense fallback={<p role="status">正在打开主题目录…</p>}>
      <TopicLibrary {...{mapMode,scope,query,group,topic,readingProgress,onScope,onQuery,onGroup,onStart,onRead,onPick,onOverview,seriesId,onSeries,onlyActivities,onActivities}}/>
    </Suspense>
  </LoadBoundary>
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
