import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {beijingWaterArticle,beijingWaterGuide,reservoirs,beijingWaterReview} from '../data/reading/beijing-water.mjs'

const read=path=>JSON.parse(readFileSync(path,'utf8'))
const root='data/reading/field-studies/'
const citySource={title:'Natural Earth · 1∶1000 万聚落定位点',url:'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/'}
const cityAliases='src/data/city-aliases.json'
const citySpellings=read(cityAliases)
const layers={city:'auxiliary-cities',lake:'lakes',peak:'peaks'}
const features=new Map()
function feature(id){
  const key=id.split('-')[0]
  const path='public/data/'+layers[key]+'.geojson'
  if(!features.has(path))features.set(path,new Map(read(path).features.map(f=>[f.properties.id,f])))
  const item=features.get(path).get(id)
  assert(item,'Unknown feature '+id)
  return item
}

export const fieldInputs=[cityAliases,'scripts/field-studies.mjs',root+'index.json','data/reading/beijing-water.mjs',
  'data/reading/explore/beijing-water.json','scripts/build-beijing-water.py']
const beijing={
  article:beijingWaterArticle,guide:beijingWaterGuide,review:beijingWaterReview,
  region:'china',group:'water',coverId:'relief-beijing',
  keywords:['北京供水','南水北调','密云水库','官厅水库','丹江口水库','京密引水渠','地下水','再生水','跨流域调水'],
  relatedTopicIds:['water-cycle','china-rivers','china-city-environment'],
  layers:['terrain','borders','provinces','rivers','lakes'],
  geometryNote:'官厅和丹江口采用 Natural Earth 概化水面。密云只标定位点，南水北调标示水源地附近的观察点。',
  coverage:['china-natural-patterns','china-human-economy'],
  places:reservoirs.map(place=>({...place,category:'lakes'})),
}
export const fieldStudies=[beijing,...read(root+'index.json').map(({id,coverage})=>{
  const path=root+id+'.json',statistics='data/reading/explore/'+id+'.json'
  const entry=read(path)
  assert.equal(entry.article.id,id)
  fieldInputs.push(path,statistics)
  const script='scripts/build-'+id+'.py'
  if(existsSync(script))fieldInputs.push(script)
  const data=read(statistics)
  const reviewedAt=entry.article.updatedAt
  const review={
    topicId:id,reviewedAt,statistics,processing:data.processing??data.basis,
    sourceManifest:'/data/explore-sources.json',
    sources:[...new Map([...Object.values(data.sources),...entry.references??[]].map(s=>[s.url,s])).values()],
  }
  return {...entry,coverage,review}
})]
assert.equal(new Set(fieldStudies.map(e=>e.article.id)).size,fieldStudies.length)
export const fieldReview=fieldStudies.map(e=>({...e.review,coverage:e.coverage}))

function mapPlace(place,region){
  const {id,featureIds,sections,facts,cityCountry,...rest}=place
  assert(Array.isArray(featureIds)&&featureIds.length<=1,id+' needs an explicit geometry decision')
  const card={
    id,...rest,region,mapRole:'place',aliases:[...new Set([place.englishName,...place.aliases])],
    facts:facts.map(([label,value])=>({label,value})),sections:sections.map(([title,body])=>({title,body})),
    connections:place.connections??sections.map(([,body])=>body.split('。')[0]+'。'),
  }
  let decision='point'
  if(place.cityId){
    // The optional city layer is not a core polygon binding. Preserve its
    // exact record for search and clicks, including homonyms in other countries.
    assert.equal(featureIds.length,0)
    const {properties:p,geometry}=feature(place.cityId)
    assert.equal(geometry.type,'Point')
    assert.equal(p.kind,'city')
    assert.equal(p.name,place.name)
    assert.equal(p.country,cityCountry,id+' country')
    card.country=p.country
    if(p.capital)card.capital=true
    assert.deepEqual(geometry.coordinates,p.center)
    card.coordinates=p.center
    // Moving a point from the auxiliary index into the curated cards must
    // preserve historical spellings and short forms such as 廣州.
    const variants=p.aliases??[]
    const short=variants.filter(a=>a.endsWith('市')&&a.length>=3).map(a=>a.slice(0,-1))
    const names=[...card.aliases,p.nameEn,...variants,...citySpellings[p.id]??[],...short]
    card.aliases=[...new Set(names.filter(name=>name&&name!==card.name))]
    card.geometryNote='Natural Earth 聚落定位点，只标城市位置，未绘制市界或建成区范围。'
    if(!card.sources.some(s=>s.url===citySource.url))card.sources=[...card.sources,citySource]
  }else if(featureIds.length){
    const {properties:p,geometry}=feature(featureIds[0])
    assert.equal(p.name,place.name)
    if(p.kind==='peak')assert.equal(geometry.type,'Point')
    else{
      assert.equal(p.subkind,'Reservoir')
      assert.match(geometry.type,/Polygon$/)
      decision='area'
    }
    card.coordinates=p.center
  }
  assert(card.coordinates?.length===2&&card.geometryNote,id+' missing location evidence')
  return {card,area:{cardId:id,name:place.name,featureIds,decision,changed:true,reason:card.geometryNote}}
}
const cards=fieldStudies.flatMap(({places,region})=>places.map(place=>mapPlace(place,region)))
assert.equal(new Set(cards.map(c=>c.card.id)).size,cards.length,'Duplicate study place')
export const fieldDecisions=cards.map(c=>c.area)
fieldInputs.push(...features.keys())

export function addFieldStudies(topics,articles,knowledge,bindings){
  for(const {card,area} of cards){
    bindings[card.id]=area.featureIds
    const index=knowledge.findIndex(item=>item.id===card.id)
    if(index===-1)knowledge.push(card)
    else knowledge[index]=card
  }
  const known=new Set(knowledge.map(c=>c.id))
  for(const entry of fieldStudies){
    const {article,guide:mapGuide,region,group,layers,geometryNote,coverId,keywords,relatedTopicIds}=structuredClone(entry)
    assert(!topics.some(t=>t.id===article.id),article.id+' already exists')
    const stages=article.sections
    const stops=[...new Set(stages.flatMap(section=>section.caseIds))]
    for(const id of stops)assert(known.has(id),article.id+' unknown map stop '+id)
    for(const c of mapGuide.cases)assert(stops.includes(c.id),article.id+' unknown guide stop '+c.id)
    articles.push(article)
    topics.push({
      id:article.id,title:article.title,region,shared:false,group,kind:'collection',overlay:entry.overlay??null,
      description:article.introduction,question:article.questions[0].question,takeaway:article.questions[0].answer,
      geometryNote,stops,layers,
      modules:stages.map(({id,title,paragraphs,caseIds})=>({
        id,title,description:paragraphs[0],detail:paragraphs.slice(1).join(''),stops:caseIds,
      })),
      sections:mapGuide.sections.map(({title,body})=>({title,body})),
      sources:article.sources,visuals:[],mapGuide,reading:{
        coverId,keywords,chapters:stages.map(({id,title})=>({id,title})),highlights:mapGuide.sections.map(section=>section.body),
        minutes:Math.ceil(stages.reduce((n,s)=>n+s.paragraphs.join('').length,0)/320),relatedTopicIds,
      },
    })
  }
  for(const {article,relatedTopicIds} of fieldStudies)for(const id of relatedTopicIds){
    const topic=topics.find(t=>t.id===id)
    assert(topic&&topic.id!==article.id,article.id+' invalid related topic '+id)
    if(!topic.reading.relatedTopicIds.includes(article.id))topic.reading.relatedTopicIds.push(article.id)
  }
}
