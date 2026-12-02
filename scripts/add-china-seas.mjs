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
const marineNote = '色面采用 Natural Earth 海域地理标注参考范围，用于辨认海面的位置和展布。海域相互连通，参考面的轮廓不表示海水性质分界或法律界线。'
const islandNote = '色面采用 Natural Earth 海南岛自然地理要素的概化标注范围，只对应主岛。'
const pointNote = '渤海海峡使用 NGA 地名记录的参考坐标。当前地图保留该点和两岸真实海岸线，不推绘海峡的范围。'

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
    geometryNote:'四海、台湾海峡和琼州海峡使用 Natural Earth 海洋地理标注参考面。渤海海峡保留地名参考点。岛屿沿用自然地理范围，水深比较取自自然资源部公报。',
    stops:[...new Set(article.sections.flatMap(section=>section.caseIds))], layers:['terrain','borders','provinces','rivers'],
    modules:article.sections.map(section=>({id:section.id,title:section.title,description:section.paragraphs[0],detail:section.paragraphs.slice(1).join(''),stops:section.caseIds})),
    sections:guide.sections.map(({title,body})=>({title,body})),
    sources:article.sources,visuals:article.sections.flatMap(s=>s.visuals||[]),mapGuide:guide,
    reading:{
      coverId:'china-near-seas-map', keywords:['中国近海','渤海','黄海','东海','南海','渤海海峡','台湾海峡','琼州海峡','舟山群岛','海南岛','辽东半岛','山东半岛','雷州半岛','大陆架','长江口','杭州湾','珠江口','北部湾','黄河三角洲','潮滩'],
      chapters:article.sections.map(({id,title})=>({id,title})),highlights:guide.sections.map(section=>section.body),
      minutes:Math.max(4,Math.ceil(article.sections.reduce((n,s)=>n+s.paragraphs.join('').length,0)/320)),
      relatedTopicIds:['china-rivers','world-oceans','transport-trade'],
    },
  }
  articles.push(article)
  topics.push(topic)
  return topic
}
