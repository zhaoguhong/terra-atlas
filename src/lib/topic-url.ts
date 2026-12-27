import {pageHistory} from './page-history'
import type {MouseEvent} from 'react'
import {topics} from './topics'
import {resolveTopicReference} from './topic-redirects'
import {loadReadingResume,readingId} from './reading'

export const homePath=import.meta.env.BASE_URL
export const topicsPath=homePath+'topics/'
export const topicPath=(id:string)=>topicsPath+id.replace(/^map-/,'')+'/'
export function normalizeLegacyReadingUrl(){
  const params=new URLSearchParams(location.hash.slice(1))
  const home=location.pathname===homePath||location.pathname===homePath+'index.html'
  const slug=location.pathname.startsWith(topicsPath)
    ? location.pathname.slice(topicsPath.length).replace(/\/(?:index\.html)?$/,'') : ''
  const id=home?params.get('read'):slug
  if(!id||!readingId(id))return
  if(!home&&(topicRoute(location.pathname)||resolveTopicReference(id).topicId===id))return

  let oldChapter=home?params.get('chapter')||undefined:location.hash.slice(1)||undefined
  const state={...pageHistory.state}
  const saved=state.terraAtlasNavigation
  if(!home&&state.terraAtlasUrl===location.href&&saved?.readerTopicId===id){
    const resumed=loadReadingResume(state.terraAtlasEntryId,id)
    const progress=resumed&&resumed.updatedAt>(saved.readerProgress?.updatedAt||0)?resumed:saved.readerProgress
    oldChapter=progress?.sectionId||oldChapter
  }
  const route=resolveTopicReference(id,oldChapter)
  const topic=topics.find(item=>item.id===route.topicId&&item.reading)
  if(!topic)return
  const chapter=readingId(route.sectionId)?route.sectionId:''
  const url=topicPath(topic.id)+location.search+(chapter?'#'+chapter:'')
  params.delete('read');params.delete('chapter')
  const hasMapSettings=Array.from(params.keys()).some(key=>key!=='topic')
  if(home)state.terraAtlasReadingMap=hasMapSettings?{topicId:topic.id,hash:'#'+params.toString()}:undefined
  if(state.terraAtlasUrl===location.href)state.terraAtlasUrl=new URL(url,location.href).href
  pageHistory.replace(state,url)
  return {topic,chapter}
}
export function topicRoute(pathname:string){
  const path=pathname.replace(/index\.html$/,'').replace(/\/?$/,'/')
  if(path===topicsPath)return {screen:'library' as const,topic:null}
  const topic=topics.find(topic=>topicPath(topic.id)===path)
  return topic?{screen:'article' as const,topic}:null
}
/** Preserve open-in-new-tab and browser link actions. */
export function followTopicLink(event:MouseEvent<HTMLAnchorElement>,action:()=>void){
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
  event.preventDefault();action()
}
