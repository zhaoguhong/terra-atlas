import type {Topic} from '../types'
import {activityNames,chapterAliases,matchingStoryTargets,topicTerm} from './topic-search.ts'

export type ReadingHit={id:string;name:string;topic:Topic;sectionId?:string;activity?:boolean;storyId?:string;storyHash?:string;stopLabel?:string}
export type CoordinateHit={id:string;name:string;coordinate:[number,number]}
// Create these terms only when someone searches. Matching a second letter
// or resolving a late map index should not normalize every chapter again.
function makeReadingIndex(topics:Topic[]){
  return topics.map(topic=>{
    const parts=(topic.reading?.parts||[]).map(p=>({...p,term:topicTerm(p.title),aliases:p.keywords.map(topicTerm)}))
    const chapters=(topic.reading?.chapters||[]).map(c=>({...c,term:topicTerm(c.title),
      aliases:chapterAliases(topic.id,c.id).map(topicTerm)}))
    const activities=(topic.reading?.activities||[]).map(a=>({
      sectionId:a.sectionId,name:activityNames[a.kind],term:topicTerm(activityNames[a.kind]),
    }))
    return {topic,title:topicTerm(topic.title),keywords:(topic.reading?.keywords||[]).map(topicTerm),parts,chapters,activities}
  })
}
const readingIndexes=new WeakMap<Topic[],ReturnType<typeof makeReadingIndex>>()

export function readingMatches(topics:Topic[],term:string):ReadingHit[]{
  const key=topicTerm(term)
  if(!key)return []
  let index=readingIndexes.get(topics)
  if(!index){
    index=makeReadingIndex(topics)
    readingIndexes.set(topics,index)
  }
  const hits:{value:ReadingHit;score:number}[]=[]
  for(const {story,stop,score} of matchingStoryTargets(key)) {
    const topic=topics.find(t=>t.id===story.topic)
    if(topic){
      hits.push({score:score>=5?100:score===3?66:score===2?64:32,
        value:{id:'story:'+story.id,name:story.title,topic,storyId:story.id,storyHash:stop?.hash,stopLabel:stop?.label}})
    }
  }
  for(const {topic,title,keywords,parts,chapters,activities} of index){
    const sections=new Map<string,{name:string;score:number}>()
    for(const part of parts){
      const score=part.term===key?95:part.aliases.includes(key)?74:part.term.includes(key)?53:
        part.aliases.some(word=>word.includes(key))?30:0
      if(score)sections.set(part.sectionId,{name:part.title,score})
    }
    for(const chapter of chapters){
      const score=chapter.term===key?95:chapter.aliases.includes(key)?80:chapter.term.includes(key)?58:
        key.length>=2&&chapter.aliases.some(alias=>alias.includes(key))?36:0
      if(score>(sections.get(chapter.id)?.score||0))sections.set(chapter.id,{name:chapter.title,score})
    }
    if(key.length>=2)for(const item of activities){
      if(!item.term.includes(key))continue
      hits.push({score:item.term===key?110:70,value:{id:'activity:'+topic.id+':'+item.sectionId,name:item.name,
        topic,sectionId:item.sectionId,activity:true}})
    }
    if(title.includes(key)||!sections.size&&keywords.some(k=>k.includes(key))){
      hits.push({score:title===key?110:title.includes(key)?72:35,value:{id:'topic:'+topic.id,name:topic.title,topic}})
    }
    for(const [id,{name,score}] of sections)hits.push({score,value:{id:topic.id+':'+id,name,topic,sectionId:id}})
  }
  return hits.sort((a,b)=>b.score-a.score).slice(0,5).map(h=>h.value)
}

export function coordinateMatches(query:string):CoordinateHit[]{
  const match=query.trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:\s*[,，]\s*|\s+)([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/)
  if(!match)return []
  const a=Number(match[1]),b=Number(match[2])
  const pairs:[number,number][]=[[a,b]]
  if(a!==b)pairs.push([b,a])
  return pairs.filter(([lon,lat])=>Math.abs(lon)<=180&&Math.abs(lat)<=85).map(([lon,lat])=>({
    id:'coordinate:'+lon+','+lat,name:`经度 ${lon}°，纬度 ${lat}°`,coordinate:[lon,lat],
  }))
}
