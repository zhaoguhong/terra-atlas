import {useLayoutEffect,useMemo,useRef,useState} from 'react'
import {ArrowRight,ArrowUp,BookOpen,Check,ChevronDown,ChevronRight,Compass,Globe2,Layers,MapPin,Search,X} from 'lucide-react'
import {cardsById} from '../lib/catalog'
import {topicGroups,topicKindNames,topics,topicsForScope} from '../lib/topics'
import {followTopicLink,topicPath} from '../lib/topic-url'
import {topicLibraryLayouts,useTopicLibraryLayout} from '../lib/topic-library-layout'
import {activityNames,indexPassages,makeTopicIndex,matchingStoryTargets,searchTopics,topicTerm,type Passages,type TopicResult} from '../lib/topic-search'
import {useLocalJson} from '../lib/learning'
import type {ReadTopic} from '../lib/reading'
import type {ReadingProgress,Topic,TopicGroup,TopicScope} from '../types'
import {stories,storyPath} from '../explore/stories'
import {useRecentExploration} from '../explore/recent'
import covers from '../data/topic-covers.json'
import {Expeditions,SeriesShelf,seriesList,StoryMatches} from './TopicShowcase'
import {expandedCards,useLibraryPosition} from './useLibraryPosition'
import {useNearPreviews} from './useNearPreviews'
import './TopicLibrary.css'

const scopeOptions=[{id:'all',name:'全部主题'},{id:'china',name:'中国地理'},{id:'world',name:'世界地理'}] as const
const coverById=new Map(covers.map(cover=>[cover.id,cover]))
const topicIndex=makeTopicIndex(topics,cardsById)
const placeIndex=Array.from(cardsById.values(),card=>({
  card,terms:[card.name.split('：')[0],card.name,card.englishName,...card.aliases].map(topicTerm)
}))
const base=import.meta.env.BASE_URL
type Props={
  onlyActivities:boolean;onActivities:(enabled:boolean)=>void;mapMode:boolean; scope:TopicScope; query:string; group:TopicGroup|'all'; topic:Topic|null;
  readingProgress?:Record<string,ReadingProgress>; onScope:(scope:TopicScope)=>void;
  onGroup:(group:TopicGroup|'all')=>void; onStart:(topic:Topic)=>void; onRead:ReadTopic;
  onQuery:(query:string)=>void; onOverview:()=>void;onPick:(id:string)=>void;seriesId:string;onSeries:(id:string)=>void
}

function Destinations({result,onRead,expanded}:{result:TopicResult;onRead:ReadTopic;expanded:boolean}) {
  const {topic,jumps}=result
  const [more,setMore]=useState(expanded)
  return <>
    {jumps.slice(0,more?undefined:3).map(jump=>
      <button className="topic-chapter-match" key={jump.id} onClick={()=>onRead(topic,jump.id,jump.paragraph!==undefined?{paragraph:jump.paragraph}:undefined)}
        aria-label={'直达章节 · '+jump.title}>
        <BookOpen size={14}/><span>直达章节 · {jump.title}{jump.excerpt&&<small>{jump.excerpt.before}<mark>{jump.excerpt.match}</mark>{jump.excerpt.after}</small>}</span><ChevronRight size={15}/>
      </button>)}
    {jumps.length>3&&<button className="more-chapters" aria-expanded={more} onClick={()=>setMore(!more)}>{more?'收起其余章节':'还有 '+(jumps.length-3)+' 个相关章节'} <ChevronDown size={13}/></button>}
  </>
}

function resumeTitle(entry?:Topic,progress?:ReadingProgress){
  if(!entry||!progress)return
  if(progress.sectionId==='sources'){
    const number=progress.anchor?.id.match(/^source-([1-9][0-9]{0,3})$/)?.[1]
    return number?'资料来源 · 第 '+number+' 项':'资料来源'
  }
  return entry.reading?.chapters?.find(c=>c.id===progress.sectionId)?.title
}

function TopicCard({result,mapMode,layout,current,progress,search,onlyActivities,expanded,onRead,onStart}:{
  result:TopicResult;mapMode:boolean;layout:string;current:boolean;progress?:ReadingProgress;search:string;onlyActivities:boolean;
  expanded:boolean;onRead:ReadTopic;onStart:Props['onStart']
}){
  const {topic:entry}=result
  const cover=coverById.get(entry.id)
  const chapter=resumeTitle(entry,progress)
  const activities=entry.reading?.activities||[]
  const relatedStories=!search&&!onlyActivities?stories.filter(s=>s.topic===entry.id):[]
  const showTags=!mapMode&&layout!=='directory'
  return <div className={'topic-library-card'+(current?' topic-current':'')} data-topic={entry.id}>
    <button className="topic-card-open" aria-label={(mapMode?'选择主题地图：':'打开专题：')+entry.title} aria-current={current?'true':undefined} onClick={()=>mapMode?onStart(entry):onRead(entry)}>
      <span>{entry.shared?'中国与世界':entry.region==='china'?'中国':'世界'} · {mapMode?entry.stops.length+' 个地图案例':entry.reading?.parts?entry.reading.parts.length+' 组章节':entry.reading?'约 '+entry.reading.minutes+' 分钟':topicKindNames[entry.kind]}</span>
      <strong>{entry.title}</strong>
      {!mapMode&&chapter&&<small className="topic-last-section">读至 · {chapter}</small>}
      {showTags&&layout==='cards'&&cover&&!search&&<img className="topic-cover-preview" data-map={cover.isMap} data-alt={cover.alt} data-cover={cover.path} alt="" width={560} height={287} decoding="async"/>}
      {(mapMode||showTags)&&<p>{mapMode?entry.description:entry.question}</p>}
      {current?<span className="topic-current-label"><Check size={13}/>当前主题</span>:<ArrowRight size={15}/>}
    </button>
    {search&&<Destinations key={search} result={result} onRead={onRead} expanded={expanded}/>}
    {(showTags||onlyActivities)&&!!(activities.length||relatedStories.length)&&<div className="library-tags">
      {relatedStories.map(story=><a key={story.id} href={storyPath(story.id)}><Compass size={14}/>{story.name}</a>)}
      {activities.map(a=><a key={a.sectionId} aria-label={entry.title+' · '+activityNames[a.kind]}
        href={topicPath(entry.id)+'?activity=1#'+a.sectionId}
        onClick={event=>followTopicLink(event,()=>onRead(entry,a.sectionId,'activity'))}>{activityNames[a.kind]}</a>)}
    </div>}
    <div className="topic-card-actions">
      <a className="read-topic" href={topicPath(entry.id)} onClick={event=>followTopicLink(event,()=>onRead(entry))} aria-label={'阅读专题：'+entry.title}><BookOpen size={13}/>{!mapMode&&layout==='directory'?'阅读':'阅读专题'}</a>
      <button onClick={()=>onStart(entry)} aria-label={'在地图上看：'+entry.title}><MapPin size={13}/>{!mapMode&&layout==='directory'?'地图':'看地图'}</button>
    </div>
  </div>
}

export default function TopicLibrary({mapMode,scope,query,group,topic,readingProgress,onlyActivities,onActivities,onScope,onQuery,onGroup,onStart,onRead,onOverview,onPick,seriesId,onSeries}:Props){
  const [layout,chooseLayout]=useTopicLibraryLayout()
  const recent=useRecentExploration()
  const library=useRef<HTMLDivElement>(null)
  const panel=useRef<HTMLDivElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const search=query.trim()
  const [showFilters,setShowFilters]=useState<boolean|null>(null)
  const showSearchTools=showFilters??(scope!=='all'||group!=='all')
  const key=topicTerm(search)
  const filtered=!!search||scope!=='all'||group!=='all'||onlyActivities
  const showFeatures=!mapMode&&!filtered
  const body=useLocalJson<Passages>(key.length>=2?'data/topic-passages.json':null)
  const corpus=useMemo(()=>body.data?indexPassages(body.data):undefined,[body.data])
  const matches=useMemo(()=>{
    const allTopics=topicsForScope(scope)
    const subset=topicIndex.filter(i=>allTopics.includes(i.topic)&&(!onlyActivities||i.topic.reading?.activities?.length))
    return searchTopics(subset,search,corpus,body.data||undefined)
  },[scope,onlyActivities,search,corpus,body.data])
  const available=matches.filter(r=>group==='all'||r.topic.group===group)
  const direct=!!key&&!onlyActivities
  const inScope=direct?topicsForScope(scope,group):[]
  const works=direct?matchingStoryTargets(key).filter(({story})=>inScope.some(t=>t.id===story.topic)):[]
  const places=direct?placeIndex.filter(({card,terms})=>terms.includes(key)&&(scope==='all'||card.region===scope)
    &&(group==='all'||inScope.some(t=>t.stops.includes(card.id)||card.readingTopicIds?.includes(t.id)))):[]
  const activityCount=available.reduce((sum,{topic})=>sum+(topic.reading?.activities?.length||0),0)
  const last=Object.entries(readingProgress||{}).sort((a,b)=>b[1].updatedAt-a[1].updatedAt).find(([id])=>topics.some(t=>t.id===id))
  const latest=last&&topics.find(t=>t.id===last[0])
  const lastChapter=resumeTitle(latest,last?.[1])
  const align=useRef<'list'|'top'|null>(null)
  function filter(action:()=>void){
    if(!mapMode)align.current='list'
    action()
  }
  const reset=()=>filter(()=>{onScope('all');onQuery('');onGroup('all');onActivities(false);setShowFilters(null)})
  useLayoutEffect(()=>{
    const action=align.current
    if(!action)return
    align.current=null
    const scroll=library.current?.closest('.study-library')
    if(!scroll)return
    if(action==='list'&&showFeatures)panel.current?.scrollIntoView({block:'start'})
    else scroll.scrollTop=0
  },[group,scope,onlyActivities,query,showFeatures])
  const waiting=key.length>=2&&!body.error&&!corpus
  const activeCount=available.length
  const groups=search?[]:topicGroups.filter(g=>group==='all'||group===g.id)
  const viewKey=[scope,group,query,seriesId,onlyActivities,layout].join('|')
  const expanded=useMemo(()=>!mapMode&&search?expandedCards(viewKey):[],[viewKey,mapMode,search])
  useNearPreviews(library,!mapMode&&!search,viewKey)
  useLibraryPosition(library,mapMode,viewKey,waiting)
  useLayoutEffect(()=>{
    if(!mapMode)return
    const scroll=library.current?.closest('.explorer-scroll')
    if(scroll)scroll.scrollTop=0
  },[mapMode,topic?.id,group,scope])
  const field=<label className="topic-search"><Search size={16}/>
    <input ref={input} type="search" enterKeyHint="search" aria-label="搜索主题和主题成员" placeholder={mapMode?'搜索主题或地点，如高原、黄河':'搜地名、专题、章节或互动'} value={query}
      onKeyDown={event=>{if(event.key==='Enter'&&!event.nativeEvent.isComposing&&search)event.currentTarget.blur()}}
      onChange={event=>{align.current='top';if(!event.target.value)setShowFilters(null);onQuery(event.target.value)}}/>
    {query&&<button type="button" aria-label="清空主题搜索" onClick={()=>{align.current='top';setShowFilters(null);onQuery('');input.current?.focus()}}><X size={16}/></button>}
  </label>
  const regions=<div className="topic-scope"><span className={mapMode?'topic-filter-label':'sr-only'} id="topic-scope-label"><Globe2 size={13}/>主题范围</span>
        <div className="topic-scope-options" role="group" aria-labelledby="topic-scope-label">{scopeOptions.map(item=><button key={item.id} aria-label={item.name} aria-pressed={scope===item.id} onClick={()=>{if(scope!==item.id){align.current='top';onScope(item.id)}}}>{item.name}<small aria-hidden="true">{topicsForScope(item.id).length}</small></button>)}</div>
      </div>
  const switcher=<div className="topic-layout-switch" role="group" aria-label="主题展示方式">{topicLibraryLayouts.map(item=><button key={item.id} aria-pressed={layout===item.id} onClick={()=>chooseLayout(item.id)}>{item.label}</button>)}</div>
  function entryCard(item:TopicResult){
    return <TopicCard key={item.topic.id} result={item} current={topic?.id===item.topic.id} expanded={expanded.includes(item.topic.id)}
      progress={readingProgress?.[item.topic.id]} {...{mapMode,layout,search,onlyActivities,onRead,onStart}}/>
  }
  function goToList(){
    panel.current?.focus({preventScroll:true})
    panel.current?.scrollIntoView({block:'start'})
  }
  function goToSeries(){
    const shelf=library.current?.querySelector<HTMLElement>('.journal-series')
    shelf?.querySelector('h2')?.focus({preventScroll:true})
    shelf?.scrollIntoView({block:'start'})
  }

  return <div className={'topic-library'+(mapMode?' map-topic-library':'')} data-topic-layout={mapMode?'map':layout}
    ref={library} data-filtered={filtered||undefined} data-searching={!!search||undefined} data-search-tools={search?showSearchTools:undefined}>
    {mapMode?<div className="explorer-intro theme-catalogue-heading"><p>选一个主题，在地图上观察它的分布与联系。</p></div>:
      <div className="journal-heading">
        <h1>学主题</h1>
        {regions}
        {showFeatures&&<div className="journal-skips">
          <a className="journal-jump" href={base+'explore/'}>互动<ArrowRight size={13}/></a>
          <button className="journal-jump" onClick={goToSeries}>系列<ChevronDown size={13}/></button>
          <button className="journal-jump" onClick={goToList}>全部 {topics.length} 篇<ChevronDown size={13}/></button>
        </div>}
        {field}
        {search&&<button className="journal-search-options" aria-expanded={showSearchTools}
          onClick={()=>setShowFilters(!showSearchTools)}>{showSearchTools?'收起':'筛选'}<ChevronDown size={15}/></button>}
      </div>}
    {!mapMode&&(topic||showFeatures&&(recent||latest))&&<div className="study-recent">
        {topic&&<button className="study-resume topic-resume" onClick={onOverview}><Layers size={15}/>
          <strong>继续看地图</strong><span>{topic.title}</span><ArrowRight size={15}/></button>}
        {showFeatures&&latest&&<button className="study-resume" onClick={()=>onRead(latest)}><BookOpen size={15}/>
          <strong>继续阅读</strong><span>{latest.title}{lastChapter&&' · '+lastChapter}</span><ArrowRight size={15}/></button>}
        {showFeatures&&recent&&<a className="study-resume" href={recent.href}><Compass size={15}/><strong>继续探索</strong><span>{recent.name}</span><ArrowRight size={15}/></a>}
      </div>}
    {showFeatures&&<>
      {!seriesList.some(s=>s.id===seriesId)&&<Expeditions/>}
      <SeriesShelf {...{seriesId,onSeries,onRead,readingProgress}}/>
    </>}
    {topic&&mapMode&&<button className="topic-resume" onClick={onOverview}><Layers size={15}/><span>继续看 · {topic.title}</span><ArrowRight size={14}/></button>}
    <div className="catalogue-controls" ref={panel} tabIndex={-1}>
    {!mapMode&&<div className="journal-list-head"><h2>{search?'搜索结果':'全部专题'}</h2>
      {filtered&&<button className="text-button" onClick={reset}>重置主题筛选</button>}
      {switcher}
    </div>}
    {mapMode&&<div className="catalogue-filters">{regions}{field}</div>}
    <details className="topic-category-filters" open={!mapMode||group!=='all'||undefined}><summary>内容分类 · {group==='all'?'全部':topicGroups.find(item=>item.id===group)?.name}</summary>
      <div className="topic-categories" aria-label="主题分类"><button aria-label="全部分类" aria-pressed={group==='all'} onClick={()=>{if(group!=='all')filter(()=>onGroup('all'))}}>全部分类 <span aria-hidden="true">{matches.length}</span></button>
        {topicGroups.map(item=><button key={item.id} aria-label={item.name} aria-pressed={group===item.id} onClick={()=>{if(group!==item.id)filter(()=>onGroup(item.id))}}>{item.name} <span aria-hidden="true">{matches.filter(r=>r.topic.group===item.id).length}</span></button>)}
      </div>
    </details>
    {mapMode&&filtered&&<button className="text-button" onClick={reset}>重置主题筛选</button>}
    <div className="topic-catalogue-toolbar"><p className="topic-result-count" role="status">{scopeOptions.find(item=>item.id===scope)?.name}{group!=='all'&&' · '+topicGroups.find(item=>item.id===group)?.name} · {search?'找到 ':''}{activeCount} 个主题{works.length>0&&'、'+works.length+' 部互动'}{places.length>0&&'、'+places.length+' 个地点'}{search&&' · “'+search+'”'}{waiting&&' · 检索正文中'}</p>
      {!mapMode&&<button className="journal-experiment-filter" aria-pressed={onlyActivities} onClick={()=>filter(()=>onActivities(!onlyActivities))}>
        <Compass size={15}/>{onlyActivities?'只看文中互动':'文中互动'} <span>{activityCount}</span>
      </button>}
    </div>
    </div>
    {places.length>0&&<nav className="journal-search-places" aria-label="在地图上看匹配的地点">
      {places.map(({card})=><a key={card.id} href={base+'#place='+card.id}
        onClick={event=>followTopicLink(event,()=>onPick(card.id))}>
        <MapPin size={15}/>在地图上看 · {card.name}<ArrowRight size={15}/>
      </a>)}
    </nav>}
    <StoryMatches matches={works}/>
    {key.length>=2&&body.error&&<div className="chapter-index-error" role="alert">正文暂未载入，仍可搜索标题和关键词。<button onClick={body.retry}>重试</button></div>}
    <div className="topic-library-groups">{search?<div className="topic-list">{available.map(entryCard)}</div>:groups.map(item=>{
      const entries=available.filter(r=>r.topic.group===item.id)
      return entries.length?<section className="topic-group" key={item.id} aria-label={item.name+'主题'}><div className="section-label"><BookOpen size={14}/><span>{item.name}</span><small>{entries.length} 个主题</small></div><p className="topic-group-description">{item.description}</p><div className="topic-list">{entries.map(entryCard)}</div></section>:null
    })}</div>
    {!activeCount&&!works.length&&!places.length&&!waiting&&<div className="topic-empty"><BookOpen size={22}/><p>没有找到匹配的主题。</p><span>可以换一个地名，或调整主题范围和分类。</span><button onClick={reset}>查看全部主题</button></div>}
    {mapMode?<p className="topic-library-note"><Globe2 size={13}/>气候、人口等共用主题在中国与世界范围均可阅读。</p>:
      <div className="journal-footer">
        <span>{seriesList.length} 个系列 · <a href={base+'licenses/reading-images.txt'} target="_blank" rel="noreferrer">配图与署名</a> · <a href={base+'data/explore-sources.json'} target="_blank" rel="noreferrer">互动作品来源</a></span>
        <button onClick={()=>{library.current?.closest('.study-library')?.scrollTo(0,0);input.current?.focus({preventScroll:true})}}><ArrowUp size={15}/>回到顶部</button>
      </div>}
  </div>
}
