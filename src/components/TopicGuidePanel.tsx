import {useLayoutEffect, useRef, type ReactNode} from 'react'
import {ArrowRight, BookOpen, ChevronDown, Layers, MapPin} from 'lucide-react'
import {mobileLayoutQuery} from '../lib/mobile-layout'
import {mediaById} from '../lib/reading-figures'
import {cardsById} from '../lib/catalog'
import type {Topic, TopicGuide} from '../types'
import guides from '../data/topic-guides.json'
import {useLocalJson} from '../lib/learning'
import SeasonSnowMap from './SeasonSnowMap'
import SichuanComparison from './SichuanComparison'
import TopicVisuals from './TopicVisuals'
import {StoryLinks} from './ReadingConnections'
import ReadingFigure from './ReadingFigure'

type Sheet = 'peek' | 'half' | 'full'
type Props = {
  entry: Topic
  sheet: Sheet
  onSheet: (sheet: Sheet) => void
  onRead: (entry: Topic) => void
  onPick: (id: string) => void
  children?: ReactNode
}

export default function TopicGuidePanel(props: Props) {
  return <Guide key={props.entry.id} {...props}/>
}

function Guide({entry, sheet, onSheet, onRead, onPick, children}: Props) {
  const membersRef = useRef<HTMLElement>(null)
  const jumpFrame = useRef(0)
  useLayoutEffect(() => () => cancelAnimationFrame(jumpFrame.current), [entry.id])
  const {path,sha256} = guides[entry.id as keyof typeof guides]
  const guide = useLocalJson<TopicGuide>(path+'?v='+sha256.slice(0,12))
  if (!guide.data) return <>
    {guide.error ? <div className="load-recovery" role="alert">地图导读未加载<button onClick={guide.retry}>重试</button></div>
      : <p role="status">正在打开地图导读…</p>}
    <button className="topic-reading-cta" onClick={() => onRead(entry)}><BookOpen size={16}/>阅读完整专题<ArrowRight size={16}/></button>
  </>
  const topic = {...entry, ...guide.data}
  const modules:NonNullable<Topic['modules']>=topic.modules?.length?topic.modules:[{id:'members',title:topic.kind==='distribution'?'分布中的阅读入口':'认识主题中的地方',description:topic.kind==='distribution'?'结合地图分布，打开具体解读继续观察。':'选择任一地点，阅读介绍并在地图上定位；不必按顺序阅读。',stops:topic.stops}]
  function showModules(){
    const details=membersRef.current?.closest('details')
    if(!details)return
    details.open=true
    cancelAnimationFrame(jumpFrame.current)
    const jump=()=>{
      if(details.open)membersRef.current?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
    }
    if(matchMedia(mobileLayoutQuery).matches&&sheet!=='full'){
      onSheet('full')
      // In landscape the sheet gets wider. Let the resize observer restore
      // the old paragraph first, so the explicit jump wins over that restore.
      jumpFrame.current=requestAnimationFrame(()=>{jumpFrame.current=requestAnimationFrame(jump)})
    }else{
      jumpFrame.current=requestAnimationFrame(jump)
    }
  }
  return <>
      {topic.id==='map-population'&&<SichuanComparison/>}
      {['earth-seasons','world-polar-comparison','world-ecosystems','climate-change','weather-systems'].includes(topic.id)&&<SeasonSnowMap/>}
      <p className="topic-summary">{topic.mapGuide?.summary||topic.description}</p>
      {topic.mapGuide&&<section className="topic-map-guide" aria-label="地图导读">
        <div className="section-label"><BookOpen size={14}/><span>地图导读</span></div>
        {topic.mapGuide.sections.map(section=><section className="topic-guide-section" key={section.sectionId}><h2>{section.title}</h2><p>{section.body}</p></section>)}
        <div className="topic-map-cases"><h2>结合地图观察</h2><p>任选一个入口打开，再与其他地点或图层对照。</p>{topic.mapGuide.cases.map(item=>{
          const card=cardsById.get(item.id)
          return card?<button key={item.id} onClick={()=>onPick(item.id)}><MapPin size={15}/><span><strong>{card.name}</strong><small>{item.prompt}</small></span><ArrowRight size={14}/></button>:null
        })}</div>
      </section>}
      {topic.reading&&<details className="topic-map-figure"><summary>查看配图 · {mediaById.get(topic.reading.coverId)?.title}</summary><ReadingFigure id={topic.reading.coverId} compact/></details>}
      <button className="topic-reading-cta" onClick={()=>onRead(entry)}><BookOpen size={16}/>阅读完整专题<ArrowRight size={16}/></button>
      <StoryLinks topic={entry.id}/>
      {!!topic.visuals?.length&&<details className="topic-preview-members"><summary>查看比较图表</summary><TopicVisuals visuals={topic.visuals} onPick={onPick}/></details>}
      <button className="topic-module-jump" onClick={showModules}><span><Layers size={14}/>{modules.length} 个学习模块 · {topic.stops.length} 个阅读入口</span><span>选择模块<ChevronDown size={13}/></span></button>
      <details className="topic-expanded-intro topic-explanation" key={'intro-'+topic.id} aria-label="主题介绍"><summary>更多背景与解读<ChevronDown size={13}/></summary>{topic.sections.map((section,index)=><section className="reading-section" key={index}><h3>{section.title}</h3><p>{section.body}</p></section>)}<div className="topic-observation"><BookOpen size={15}/><div><strong>看地图时想一想</strong><p>{topic.question}</p></div></div><p className="topic-takeaway">{topic.takeaway}</p></details>
      {children}
      <details className="topic-preview-members" open={undefined}><summary>地点与学习模块 · {topic.stops.length} 个入口</summary><section className="topic-members-section" ref={membersRef} aria-label="学习模块"><div className="section-label"><Layers size={14}/><span>学习模块</span><small>{modules.length} 个模块 · {topic.stops.length} 个入口</small></div><p className="topic-module-hint">打开一个地点，地图会移到对应位置，并显示它的介绍。</p>{modules.map((module,moduleIndex)=><section className="topic-module" key={module.id} aria-label={module.title}>
        <div className="topic-module-heading">{module.partTitle&&<span className="topic-module-part">{module.partTitle}</span>}<span>{String(moduleIndex+1).padStart(2,'0')}</span><h2>{module.title}</h2><small>{module.stops.length} 个入口</small></div><p className="topic-module-description">{topic.descriptions[module.id] ?? module.description}</p>
        {topic.explanations[module.id]&&<details className="module-detail" key={topic.id+module.id}><summary>展开说明<ChevronDown size={12}/></summary><p>{topic.explanations[module.id]}</p></details>}
        <div className="topic-members">{module.stops.map(id=>{
          const card=cardsById.get(id)
          return card?<button key={id} onClick={()=>onPick(id)}><span>{String(topic.stops.indexOf(id)+1).padStart(2,'0')}</span><span><strong>{card.name}</strong><small>{card.summary}</small><em><MapPin size={11}/>查看介绍与地图</em></span><ArrowRight size={13}/></button>:null
        })}</div>
      </section>)}</section></details>
      {topic.geometryNote&&<p className="geometry-note"><MapPin size={13}/>{topic.geometryNote}</p>}
      <details className="sources topic-sources" key={'sources-'+topic.id}><summary>核对资料 <span>{topic.sources.length} 项来源</span><ChevronDown size={13}/></summary>{topic.sources.map(source=><a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.title}<ArrowRight size={12}/></a>)}</details>
  </>
}
