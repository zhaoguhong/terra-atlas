import type {Topic} from '../types'
import {normalize} from './search.ts'

export type ReadingHit={id:string;name:string;topic:Topic;sectionId?:string}
export type CoordinateHit={id:string;name:string;coordinate:[number,number]}
export function readingMatches(topics:Topic[],term:string):ReadingHit[]{
  if(!term)return []
  const hits:ReadingHit[]=[]
  for(const topic of topics){
    const sections=new Map<string,string>()
    for(const part of topic.reading?.parts||[]){
      if([part.title,...part.keywords].some(word=>normalize(word).includes(term)))sections.set(part.sectionId,part.title)
    }
    for(const chapter of topic.reading?.chapters||[]){
      if(normalize(chapter.title).includes(term))sections.set(chapter.id,chapter.title)
    }
    if(normalize(topic.title).includes(term)||!sections.size&&topic.reading?.keywords.some(k=>normalize(k).includes(term))){
      hits.push({id:'topic:'+topic.id,name:topic.title,topic})
    }
    for(const [id,name] of sections)hits.push({id:topic.id+':'+id,name,topic,sectionId:id})
  }
  return hits.sort((a,b)=>Number(normalize(b.name)===term)-Number(normalize(a.name)===term)).slice(0,5)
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
