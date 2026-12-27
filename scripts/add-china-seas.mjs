import assert from 'node:assert/strict'
import fs from 'node:fs'
import {chinaSeasArticle, chinaSeasGuide} from '../data/reading/china-near-seas.mjs'
import {chinaSeasPlaces} from '../data/reading/china-near-seas-places.mjs'
import {chinaSeasReview, seaSources, shortSource} from '../data/reading/china-near-seas-sources.mjs'

export {chinaSeasArticle, chinaSeasGuide, chinaSeasReview}
export const chinaSeasInputs = [
  'data/reading/china-near-seas.mjs', 'data/reading/china-near-seas-places.mjs',
  'data/reading/china-near-seas-sources.mjs', 'scripts/add-china-seas.mjs',
  'scripts/marine-reference-inputs.lock.json', 'scripts/build-marine-references.py',
]
const marineNote = 'Natural Earth 海域概化标注参考范围，用于辨认海面位置与展布。'
const islandNote = 'Natural Earth 海南岛主岛概化标注参考范围。'
const pointNote = '渤海海峡 NGA 地名参考坐标定位点，结合两岸海岸线辨认水道。'

export const chinaSeasAreaDecisions = chinaSeasPlaces.map(place => ({
  cardId:place.id, name:place.name, decision:place.featureId?'area':'point',
  featureIds:place.featureId?[place.featureId]:[], changed:true,
  reason:place.featureId?(place.id==='hainan-island'?islandNote:marineNote):pointNote,
}))

export function addChinaSeas(topics, articles, knowledge, bindings) {
  const geometries = new Map()
  for (const file of ['marine-reference-regions','regions']) {
    const collection = JSON.parse(fs.readFileSync('public/data/'+file+'.geojson','utf8'))
    for (const feature of collection.features) geometries.set(feature.properties.id,feature.properties)
  }
  for (const place of chinaSeasPlaces) {
    const {id, name, englishName, mapZoom, featureId, summary, location, formation, relatedIds, questions, tags} = place
    const geometry = geometries.get(featureId)
    if (featureId) assert.equal(geometry?.name,name,'Verified reference geography for '+name)
    const sections = place.sections.map(([title,body])=>({title,body}))
    const card = {
      id, name, englishName, aliases:[englishName], category:'regions', region:'china', mapZoom, mapRole:'place',
      coordinates:geometry?.center||place.coordinates, summary, location, formation, relatedIds, sections, questions, tags,
      connections:sections.map(section=>section.body.split('。')[0]+'。'),
      facts:place.facts.map(([label,value])=>({label,value})), sources:place.refs.map(key=>shortSource(seaSources[key])),
      geometryNote:featureId?(id==='hainan-island'?islandNote:marineNote):pointNote,
    }
    const previous = knowledge.findIndex(item=>item.id===id)
    if (previous>=0) knowledge[previous]=card
    else knowledge.push(card)
    bindings[id]=featureId?[featureId]:[]
  }

  const article=structuredClone(chinaSeasArticle), guide=structuredClone(chinaSeasGuide)
  const topic = {
    id:article.id,title:article.title,region:'china',shared:false,group:'water',kind:'collection',overlay:null,
    description:article.introduction,question:article.questions[0].question,takeaway:article.questions[0].answer,
    geometryNote:'四海与两道海峡采用 Natural Earth 海洋概化参考范围，渤海海峡以地名点标示。',
    stops:[...new Set(article.sections.flatMap(section=>section.caseIds))], layers:['terrain','borders','provinces','rivers'],
    modules:article.sections.map(section=>({id:section.id,title:section.title,description:section.paragraphs[0],detail:section.paragraphs.slice(1).join(''),stops:section.caseIds})),
    sections:guide.sections.map(({title,body})=>({title,body})),
    sources:article.sources,visuals:article.sections.flatMap(s=>s.visuals||[]),mapGuide:guide,
    reading:{
      coverId:'china-near-seas-map', keywords:['中国近海','渤海','黄海','东海','南海','渤海海峡','台湾海峡','琼州海峡','舟山群岛','海南岛','辽东半岛','山东半岛','雷州半岛','大陆架','长江口','杭州湾','珠江口','北部湾','黄河三角洲','潮滩','象山港','海岸线','岸线长度'],
      chapters:article.sections.map(({id,title})=>({id,title})),highlights:guide.sections.map(section=>section.body),
      minutes:Math.max(4,Math.ceil(article.sections.reduce((n,s)=>n+s.paragraphs.join('').length,0)/320)),
      relatedTopicIds:['china-rivers','world-oceans','transport-trade'],
    },
  }
  articles.push(article)
  topics.push(topic)
  return topic
}
