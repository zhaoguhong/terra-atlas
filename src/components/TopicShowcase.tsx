import {ArrowRight,ArrowUpRight,Building2,Check,ChevronRight,Compass,Earth,FlaskConical,Globe2,MapPinned,Layers,Mountain,Route,Satellite,Ship,Waves,X} from 'lucide-react'
import {useRef} from 'react'
import {stories,storyPath,type Story} from '../explore/stories'
import type {matchingStoryTargets} from '../lib/topic-search'
import {topics} from '../lib/topics'
import {followTopicLink,topicsPath} from '../lib/topic-url'
import type {ReadTopic} from '../lib/reading'
import type {ReadingProgress} from '../types'
import activityTitles from '../../data/reading/explore/activities.json'
import {lessonRoute,lessonStory,seriesList as series} from '../explore/series'
import terrain from '../../data/reading/explore/terrain.json'

const base=import.meta.env.BASE_URL
const divide=terrain.maps['divide.webp']
export const seriesList=series
const icons=[Mountain,Route,Waves,Globe2,Earth,Building2,Satellite,Ship,MapPinned,FlaskConical]

function CoverRelief(){
  const [w,h]=divide.projectedSize
  const path="M"+divide.trace.map(pt=>pt.join(" ")).join("L")
  return <><picture>
    <source media="(max-width: 620px)" srcSet={base+'media/previews/interactive-qinling.webp'}/>
    <img className="journal-terrain" width={w} height={h} fetchPriority="high" src={base+'explore-data/terrain/divide.webp'} alt=""/>
  </picture>
  <svg preserveAspectRatio="xMidYMid slice" className="journal-terrain journal-route" viewBox={'0 0 '+w+' '+h} aria-hidden="true">
    <path d={path} fill="none" stroke="#183a31" strokeOpacity=".52" strokeWidth="11"/>
    <path d={path} className="journal-trace"/>
    {divide.landmarks.map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'}>
      <circle r="24" fill="#fffbe9" fillOpacity=".25"/><circle r="12" fill="#fff9e6" stroke="#193b34" strokeWidth="4"/>
      <text x={i===2?27:30} y={i===1?43:9}>{['西安','分水岭','汉中'][i]}</text>
    </g>)}
  </svg></>
}

function StoryLink({story}:{story:Story}){
  return <a className="journal-story" data-story={story.id} href={storyPath(story.id)}>
    <img width={115} height={86} data-cover={'media/previews/interactive-'+story.id+'.webp'} alt="" decoding="async"/>
    <span><small>{story.kind}</small><strong>{story.title}</strong></span><ArrowUpRight size={17}/>
  </a>
}

export function Expeditions(){
  const [featured,...others]=stories
  return <section aria-label="互动探索" className="journal-expeditions">
    <a className="journal-feature" href={storyPath(featured.id)} aria-label={'开始探索 · '+featured.title}>
      <CoverRelief/>
      <div className="journal-feature-copy">
        <span><Compass size={16}/>精选互动　/　{featured.kind}</span>
        <h2>翻过秦岭，<br/>就到了南方吗？</h2>
        <p>{featured.description}</p>
        <strong>开始探索 <ArrowRight size={17}/></strong>
      </div>
    </a>
    <div className="journal-related">
      {others.slice(0,4).map(s=><StoryLink key={s.id} story={s}/>)}
    </div>
    {others.length>4&&<div className="journal-more-stories">{others.slice(4).map(s=><StoryLink key={s.id} story={s}/>)}</div>}
  </section>
}

export function StoryMatches({matches}:{matches:ReturnType<typeof matchingStoryTargets>}){
  if(!matches.length)return null
  return <section className="journal-search-stories" aria-label="匹配的互动作品">
    {matches.map(({story,stop})=><a key={story.id} href={storyPath(story.id,stop?.hash)}><Compass size={17}/><span><small>互动 · {stop?.label||story.kind}</small>{story.title}</span><ArrowUpRight size={16}/></a>)}
  </section>
}

export function SeriesShelf({seriesId,onSeries,onRead,readingProgress}:{
  seriesId:string;onSeries:(id:string)=>void;onRead:ReadTopic;readingProgress?:Record<string,ReadingProgress>
}){
  const active=series.find(s=>s.id===seriesId)
  const container=useRef<HTMLElement>(null)
  const choose=(id:string)=>{
    onSeries(id)
    requestAnimationFrame(()=>container.current?.scrollIntoView({block:'start'}))
  }
  return <section className="journal-series" aria-label="主题系列" ref={container}>
    <div className="journal-list-head">
      <h2 tabIndex={-1}>主题系列</h2>
      {active?<button onClick={()=>choose('')}><X size={15}/>收起系列</button>:<span>{series.length} 组连读</span>}
    </div>
    <div className="series-rack">{series.map((s,i)=>{
      const Icon=icons[i]||Layers
      return <a key={s.id} href={topicsPath+'?series='+s.id} aria-current={active===s?'true':undefined}
        onClick={e=>followTopicLink(e,()=>choose(s===active?'':s.id))}>
        <Icon size={18}/><span>{s.title}</span><ChevronRight size={14}/>
      </a>
    })}</div>
    {active&&<section className="series-content" aria-label={active.title}>
      <div><h3>{active.title}</h3><p>{active.question}</p></div>
      <ol>{active.items.map((item,i)=>{
        const entry=topics.find(t=>t.id===item.topic)!
        const work=lessonStory(active,item)
        return <li key={item.topic+'/'+item.chapter}><a className="series-reading" href={lessonRoute(active,item)}
          onClick={e=>followTopicLink(e,()=>onRead(entry,item.chapter,'series'))}>
          <span>{String(i+1).padStart(2,'0')}</span>
          <strong>{item.title}</strong><small>{entry.title}</small>
          {readingProgress?.[item.topic]?.sectionId===item.chapter?<Check size={17} aria-label="上次读到此处"/>:<ArrowRight size={16}/>}
        </a>{work&&<a className="series-work" href={work.href} aria-label={'互动 · '+work.story.title}>
          <Compass size={15}/>{work.story.kind}<ArrowUpRight size={14}/>
        </a>}{item.activity&&<a className="series-work series-experiment" href={lessonRoute(active,item,true)}
          aria-label={'做实验 · '+activityTitles[item.activity as keyof typeof activityTitles]}
          onClick={e=>followTopicLink(e,()=>onRead(entry,item.chapter,'series-activity'))}>
          <FlaskConical size={15}/>做实验<ArrowUpRight size={14}/>
        </a>}</li>
      })}</ol>
    </section>}
  </section>
}
