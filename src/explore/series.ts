import series from '../../data/reading/explore/series.json'
import {stories,storyPath} from './stories'

export type Lesson={title:string;topic:string;chapter:string;story?:string;hash?:string;activity?:string}
export type Series={id:string;title:string;question:string;items:Lesson[]}
export const seriesList:Series[]=series

// Keep the chapter in the query and the actual controls in the fragment.
// Editing a slider can never erase the series route or change another entry.
export function lessonStory(group:Series,lesson:Lesson){
  const story=stories.find(s=>s.id===lesson.story)
  if(!story)return
  const query=new URLSearchParams({series:group.id,lesson:lesson.chapter})
  const hash=lesson.hash?'#'+lesson.hash:''
  return {story,href:storyPath(story.id)+'?'+query+hash}
}

export function lessonRoute(group:Series,item:Lesson,experiment=false){
  const route=import.meta.env.BASE_URL+'topics/'+item.topic.replace(/^map-/,'')+'/'
  const query=new URLSearchParams({series:group.id})
  if(experiment&&item.activity)query.set('activity','1')
  return route+'?'+query+'#'+item.chapter
}

export function resolveLesson(search:string,storyId?:string){
  if(!storyId)return
  const params=new URLSearchParams(search)
  const group=seriesList.find(s=>s.id===params.get('series'))
  if(!group)return
  const index=group.items.findIndex(i=>i.chapter===params.get('lesson')&&i.story===storyId)
  if(index<0)return
  const base=import.meta.env.BASE_URL+'topics/'
  const directory=base+'?series='+group.id
  const article=(item:Lesson)=>lessonRoute(group,item)
  const item=group.items[index],next=group.items[index+1]
  return {group,item,index,directory,chapter:article(item),
    next:next&&{title:next.title,href:article(next),work:lessonStory(group,next),
      experiment:next.activity&&lessonRoute(group,next,true)}}
}
