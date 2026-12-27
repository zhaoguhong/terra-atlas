import {ArrowRight,ArrowUpRight,Compass} from 'lucide-react'
import {chapterStories,stories,storyPath,type Story} from '../explore/stories'
import {topics} from '../lib/topics'
import {placeStories} from '../lib/topic-search'
import {followTopicLink,topicsPath} from '../lib/topic-url'
import type {ReadTopic} from '../lib/reading'
import {lessonRoute,lessonStory,seriesList as series} from '../explore/series'
import './ReadingConnections.css'

export function PlaceStoryLinks({id}:{id:string}){
  const matches=placeStories(id)
  if(!matches.length)return null
  return <nav className="reading-stories place-stories" aria-label="与这里有关的互动探索">
    {matches.map(({story,stop})=><a key={story.id} href={storyPath(story.id,stop.hash)}>
      <Compass size={16}/><span><small>互动 · {stop.label}</small>{story.title}</span><ArrowUpRight size={15}/>
    </a>)}
  </nav>
}

export function StoryLinks({topic,chapter,seriesId}:{topic:string;chapter?:string;seriesId?:string}){
  const group=chapter&&series.find(s=>s.id===seriesId)
  const lesson=group&&group.items.find(item=>item.topic===topic&&item.chapter===chapter)
  const related=group&&lesson?lessonStory(group,lesson):undefined
  const matches:{story:Story;href:string;label?:string}[]=related?[related]:[]
  if(chapter)for(const item of chapterStories(topic,chapter)){
    if(item.story!==related?.story)matches.push(item)
  }
  for(const story of stories){
    if(story.topic!==topic||(chapter&&story.chapter!==chapter)||matches.some(m=>m.story===story))continue
    matches.push({story,href:storyPath(story.id)})
  }
  if(!matches.length)return null
  return <div className="reading-stories">
    {matches.map(({story:s,href,label})=><a key={s.id} href={href} data-reading-anchor={'story-'+s.id}>
      <Compass size={19}/><span><small>互动探索 · {label||s.kind}</small>{s.title}</span><ArrowUpRight size={17}/>
    </a>)}
  </div>
}

export function NextInSeries({seriesId,topic,chapter,onRead,onLibrary}:{
  seriesId:string;topic:string;chapter:string;onRead:ReadTopic;onLibrary:()=>void
}){
  const group=series.find(s=>s.id===seriesId)
  if(!group)return null
  const index=group.items.findIndex(item=>item.chapter===chapter&&item.topic===topic)
  if(index===-1)return null
  const next=group.items[index+1]
  const href=next?lessonRoute(group,next):topicsPath+'?series='+seriesId
  return <nav className="reading-next-in-series" aria-label="系列连读">
    <a href={topicsPath+'?series='+seriesId} onClick={e=>followTopicLink(e,onLibrary)}>{group.title} · {index+1} / {group.items.length}</a>
    <a href={href} onClick={e=>followTopicLink(e,()=>next?onRead(topics.find(t=>t.id===next.topic)!,next.chapter,'series'):onLibrary())}>
      {next?'接着读 · '+next.title:'看完本组，浏览其他系列'}<ArrowRight size={16}/>
    </a>
    {next?.activity&&<a href={lessonRoute(group,next,true)}
      onClick={e=>followTopicLink(e,()=>onRead(topics.find(t=>t.id===next.topic)!,next.chapter,'series-activity'))}>
      直接做下一节的实验<ArrowUpRight size={16}/>
    </a>}
  </nav>
}
