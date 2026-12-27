import type {ReadingProgress,Topic} from '../types'
import {decodeLab} from './lab-link.ts'

export type ReadingTarget='activity'|'series'|'series-activity'|{paragraph:number}
export function readingTargetQuery(mode?:ReadingTarget,series?:string){
  const params=new URLSearchParams()
  if((mode==='series'||mode==='series-activity')&&series)params.set('series',series)
  if(mode==='activity'||mode==='series-activity')params.set('activity','1')
  if(typeof mode==='object')params.set('paragraph',String(mode.paragraph))
  const query=params.toString()
  return query?'?'+query:''
}
export type ReadTopic = (topic:Topic,sectionId?:string,mode?:ReadingTarget)=>void
export function requestedAnchor(query:string){
  const params=new URLSearchParams(query)
  if(params.get('activity')==='1')return {id:'activity',offset:0}
  const source=params.get('source')
  if(source&&/^[1-9][0-9]{0,3}$/.test(source))return {id:'source-'+source,offset:0}
  const paragraph=params.get('paragraph')
  if(paragraph&&/^(0|[1-9][0-9]{0,2})$/.test(paragraph))return {id:'paragraph-'+paragraph,offset:0}
}

export const readingId=(value:unknown):value is string=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value)
/** Preserve only the reader's own parameters on the round trip through the map. */
export function readingQuery(query:unknown){
  if(typeof query!=='string')return ''
  const clean=new URLSearchParams()
  const series=new URLSearchParams(query).get('series')
  if(readingId(series))clean.set('series',series)
  const anchor=requestedAnchor(query)
  if(anchor?.id==='activity'){
    clean.set('activity','1')
    const settings=new URLSearchParams(query).get('lab')
    if(settings&&decodeLab(settings))clean.set('lab',settings)
  }
  else if(anchor?.id.startsWith('source-'))clean.set('source',anchor.id.slice('source-'.length))
  else if(anchor)clean.set('paragraph',anchor.id.slice('paragraph-'.length))
  const value=clean.toString()
  return value?'?'+value:''
}
// Browsers may snapshot history.state before pagehide during a reload. Keep the
// final scroll capture in tab-local storage, tied to that exact history entry.
export function saveReadingResume(entryId:unknown,topicId:string,progress:ReadingProgress){
  if(typeof entryId!=='string')return
  try{sessionStorage.setItem('terra-atlas-reading-resume-v1',JSON.stringify({entryId,topicId,progress}))}catch{/* History and saved preferences remain available. */}
}
export function loadReadingResume(entryId:unknown,topicId:string|null|undefined):ReadingProgress|undefined{
  if(typeof entryId!=='string'||!topicId)return
  try{
    const saved=JSON.parse(sessionStorage.getItem('terra-atlas-reading-resume-v1')||'null')
    if(saved?.entryId===entryId&&saved?.topicId===topicId)return parseReadingProgress({[topicId]:saved.progress})[topicId]
  }catch{/* Storage may be unavailable or contain an older record. */}
}
export function parseReadingProgress(value:unknown):Record<string,ReadingProgress>{
  if(!value||typeof value!=='object'||Array.isArray(value))return {}
  return Object.fromEntries(Object.entries(value).filter(([id,p])=>readingId(id)&&p&&typeof p==='object'&&readingId((p as ReadingProgress).sectionId)&&Number.isFinite((p as ReadingProgress).offset)&&Number.isFinite((p as ReadingProgress).updatedAt)).slice(-200).map(([id,p])=>{
    const item=p as ReadingProgress
    const a=item.anchor
    const anchor=a&&readingId(a.id)&&Number.isFinite(a.offset)&&a.offset>=0&&a.offset<=1?{
      id:a.id,offset:a.offset,
      ...(typeof a.gap==='number'&&a.gap>0&&a.gap<=48?{gap:a.gap}:{}),
      ...((a.id.startsWith('story-')||a.id.startsWith('place-'))&&typeof a.viewport==='number'&&a.viewport>=0&&a.viewport<=1?{viewport:a.viewport}:{}),
    }:undefined
    return [id,{...(anchor?{anchor}:{}),...(item.sourcesOpen===true?{sourcesOpen:true}:{}),sectionId:item.sectionId,offset:Math.max(0,Math.min(1,item.offset)),updatedAt:Math.max(0,item.updatedAt)}]
  }))
}
