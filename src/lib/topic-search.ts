import type {Knowledge, Topic} from '../types'
import {normalize} from './search.ts'
import termsByChapter from '../data/chapter-aliases.json' with {type:'json'}
import works from '../../data/reading/explore/stories.json' with {type:'json'}
import activities from '../../data/reading/explore/activities.json' with {type:'json'}
import destinations from '../data/story-destinations.json' with {type:'json'}

type TopicText = {chapters:Record<string,string>;extra:string;supplementary?:Record<string,string>}
export type Passages = Record<string, TopicText>
type Jump = {id:string; title:string; score:number; excerpt?:{before:string;match:string;after:string};paragraph?:number}
export type TopicResult = {topic:Topic; score:number; jumps:Jump[]}
type Chapter = {id:string; title:string; terms:string[]; aliases:string[]}

const aliases:Record<string,Record<string,string[]>> = termsByChapter
export const activityNames:Record<string,string> = activities
export function topicTerm(value:string) {
  return normalize(value).replace(/[—–－()（）【】《》：、？！“”「」？，。!?:/]/g,'')
}

const storyIndex=works.map(story=>({
  story,names:[story.title,story.name].map(topicTerm),
  stops:new Map(destinations.filter(d=>d.story===story.id).flatMap(d=>d.terms.map(t=>[topicTerm(t),d] as const))),
  terms:[...story.keywords,story.kind,'互动探索'].map(topicTerm)
}))
export function matchingStoryTargets(query:string){
  const term=topicTerm(query)
  if(!term)return []
  return storyIndex.map(({story,names,terms,stops})=>({
    story,stop:stops.get(term),score:names.includes(term)?6:stops.has(term)?5:names.some(s=>s.includes(term))?3:
      terms.includes(term)?2:terms.some(s=>s.includes(term))?1:0
  })).filter(hit=>hit.score).sort((a,b)=>b.score-a.score)
}
export function matchingStories(query:string){
  return matchingStoryTargets(query).map(hit=>hit.story)
}
export function placeStories(id:string){
  return destinations.filter(d=>d.places.includes(id)).map(stop=>({
    story:works.find(w=>w.id===stop.story)!,stop
  }))
}

export function makeTopicIndex(topics:Topic[], cards:Map<string,Knowledge>){
  return topics.map(topic=>{
    const stories=works.filter(s=>s.topic===topic.id)
    const chapters:Chapter[] = (topic.reading?.chapters || []).map(item=>{
      const activity=topic.reading?.activities?.find(a=>a.sectionId===item.id)
      const linked=stories.filter(s=>s.chapter===item.id)
      return {...item,terms:[topicTerm(item.title)],aliases:[
        ...linked.flatMap(s=>[s.title,s.name,s.kind,'互动探索',...s.keywords]),
        ...aliases[topic.id]?.[item.id]||[],...(activity ? [activityNames[activity.kind],'文中互动'] : [])
      ].map(topicTerm)}
    })
    // A part often opens on its first named chapter. Keep the short title
    // for a match on both, and keep the chapter for a more specific match.
    const groups:Chapter[]=[]
    for(const part of topic.reading?.parts||[]){
      groups.push({id:part.sectionId,title:part.title,terms:[topicTerm(part.title)],aliases:part.keywords.map(topicTerm)})
    }
    const names=topic.stops.flatMap(id=>{
      const card=cards.get(id)
      return card ? [card.name,card.englishName,...card.aliases] : []
    })
    const keyTerms=[...topic.reading?.keywords||[],...names,...topic.modules?.map(m=>m.title)||[]].map(topicTerm)
    return {topic,title:topicTerm(topic.title),chapters:[...groups,...chapters],keyTerms,
      preview:topicTerm(topic.description)+'\n'+topicTerm(topic.question)}
  })
}

const normalizedPassages=new WeakMap<Passages,Passages>()
const normalizeParagraphs=(text:string)=>text.split('\n').map(topicTerm).join('\n')
export function indexPassages(passages:Passages):Passages {
  const existing=normalizedPassages.get(passages)
  if(existing)return existing
  const result=Object.fromEntries(Object.entries(passages).map(([id,{chapters,extra}])=>[id,{
    chapters:Object.fromEntries(Object.entries(chapters).map(([key,text])=>[key,normalizeParagraphs(text)])),
    extra:normalizeParagraphs(extra),
  }]))
  normalizedPassages.set(passages,result)
  return result
}

// Use the original spelling in highlights even when the reader typed full-width
// punctuation, inserted spaces or left off an accent. Only walk the matching
// paragraph, and only when a literal lookup would fail.
function excerpt(body:string,normalized:string,query:string,term:string) {
  const at=normalized.indexOf(term)
  const paragraph=normalized.slice(0,at).split('\n').length-1
  const text=body.split('\n')[paragraph]
  let left=text.toLowerCase().indexOf(query.toLowerCase()),right=left+query.length
  if(left<0){
    const offset=at-normalized.lastIndexOf('\n',at)-1
    let length=0,index=0
    for(const char of text){
      const size=topicTerm(char).length
      if(left<0&&length+size>offset)left=index
      length+=size
      index+=char.length
      if(length>=offset+term.length){right=index;break}
    }
    if(left<0||right<=left)return
  }
  const before=Array.from(text.slice(0,left)),after=Array.from(text.slice(right))
  return {paragraph,excerpt:{
    before:(before.length>16?'…':'')+before.slice(-16).join(''),
    match:text.slice(left,right),
    after:after.slice(0,28).join('')+(after.length>28?'…':''),
  }}
}

/** Rank named destinations ahead of incidental mentions and de-duplicate
 * part/chapter aliases which refer to the same section. */
export function searchTopics(index:ReturnType<typeof makeTopicIndex>,query:string,passages?:Passages,raw?:Passages):TopicResult[] {
  const term=topicTerm(query)
  const result:TopicResult[]=[]
  for(const {topic,title,chapters,keyTerms,preview} of index) {
    const jumps = new Map<string,Jump>()
    if(!term){
      if(!query.trim())result.push({topic,score:0,jumps:[]})
      continue
    }
    let score=title===term?130:title.includes(term)?105:0
    const corpus=term.length>=2?passages?.[topic.id]:undefined
    const extra=corpus?Object.entries(raw?.[topic.id]?.supplementary||{}).map(([id,title])=>({
      id,title,terms:[topicTerm(title)],aliases:[] as string[]
    })):[]
    for(const ch of [...chapters,...extra]) {
      const weight=ch.terms.includes(term)?100:ch.aliases.includes(term)?86:
        ch.terms[0].includes(term)?75:ch.aliases.some(s=>s.includes(term))?55:0
      const inBody=corpus?.chapters[ch.id]?.includes(term)
      if(!weight&&!inBody)continue
      const rank=weight||15
      const prev=jumps.get(ch.id)
      if(!prev||rank>prev.score){
        const body=raw?.[topic.id]?.chapters[ch.id]
        const preview=corpus&&inBody&&body&&weight<75?excerpt(body,corpus.chapters[ch.id],query.trim(),term):undefined
        jumps.set(ch.id,{id:ch.id,title:ch.title,score:rank,excerpt:preview?.excerpt,
          paragraph:!weight&&ch.id!=='introduction'?preview?.paragraph:undefined})
      }
      score=Math.max(score,rank)
    }
    if(score<58&&keyTerms.includes(term))score=58
    if(score<45&&keyTerms.some(s=>s.includes(term)))score=45
    if(score<35&&preview.includes(term))score=35
    if(score<10&&corpus?.extra.includes(term))score=10
    if(score)result.push({topic,score,jumps:[...jumps.values()].sort((a,b)=>b.score-a.score)})
  }
  return result.sort((a,b)=>b.score-a.score)
}

export function chapterAliases(topicId:string,id:string) {
  return aliases[topicId]?.[id] || []
}
