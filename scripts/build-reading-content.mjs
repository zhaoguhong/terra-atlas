import fs from 'node:fs'
import assert from 'node:assert/strict'
import {addNaturalCases,installNaturalCards,naturalCards,naturalInputs,naturalRevision} from './add-natural-cases.mjs'
import {createHash} from 'node:crypto'
import landforms from '../data/reading/existing-landforms.mjs'
import waterClimate from '../data/reading/water-climate.mjs'
import peopleResources from '../data/reading/people-resources.mjs'
import earthRegions from '../data/reading/earth-regions.mjs'
import newLandforms from '../data/reading/landform-lessons.mjs'
import foundations from '../data/reading/foundations.mjs'
import {waterCycleFigures,waterCycleReview} from '../data/reading/water-cycle-figures.mjs'
import newPlaces from '../data/reading/new-places.mjs'
import climateLessons from '../data/reading/climate-lessons.mjs'
import atmosphere from '../data/reading/atmosphere-lessons.mjs'
import mapGuides from '../data/reading/map-guides.mjs'
import {consolidateTopics} from './consolidate-topics.mjs'
import {processFigures} from './reading-process-figures.mjs'
import {readingDiagram} from './reading-diagrams.mjs'
import {languageReadingFigures} from './language-reading-figures.mjs'
import {editorialReadingMaps} from './editorial-reading-maps.mjs'
import {fieldMaps} from './field-maps.mjs'
import {languageSources} from '../data/reading/language-lesson.mjs'
import {provinceReadingMaps,provinceMapInputs} from './province-reading-maps.mjs'
import {applyReadingEdits} from './apply-reading-edits.mjs'
import {reviseLandformTopics,landformInput,landformGuideInput} from './revise-landform-topics.mjs'
import {reviseWorldGeography,worldGeographyBaselineSources,worldGeographyInput,worldGeographyGuideInput,worldGeographySourceInput} from './revise-world-geography.mjs'
import {retireAgricultureTopic} from './agriculture-topic-retirement.mjs'
import {retireOceanTopic} from './ocean-topic-retirement.mjs'
import {addChinaSeas,chinaSeasInputs,chinaSeasReview,chinaSeasAreaDecisions} from './add-china-seas.mjs'
import {addFieldStudies,fieldInputs,fieldReview,fieldDecisions,fieldStudies} from './field-studies.mjs'
import {beringStraitCard} from '../data/reading/bering-strait.mjs'

const read=path=>JSON.parse(fs.readFileSync(path,'utf8'))
const write=(path,data)=>fs.writeFileSync(path,JSON.stringify(data,null,2)+'\n')
const sha=path=>createHash('sha256').update(fs.readFileSync(path)).digest('hex')
const date='2026-11-06',version='topics-2026-11-06-v3'
const lessons={...landforms,...waterClimate,...peopleResources,...earthRegions,...Object.fromEntries([...newLandforms,...foundations,...atmosphere].map(item=>[item.id,item]))}
// A photo of Namibia or Rotterdam must not stand in for a Chinese case.
delete lessons['china-dry-water'].photo
delete lessons['china-transport'].photo
lessons['landform-danxia'].photo='danxia-photo'
lessons['landform-volcanoes'].photo='volcano-photo'
lessons['landform-dunes'].photo='dunes-photo'
const oldModuleIntros=read('data/reading/module-introductions.json')
const knowledge=read('src/data/knowledge.json'),bindings=read('src/data/feature-bindings.json')
const revisedPlaces=read('data/reading/edited-places.json')
// Retain the evidence used by legacy articles before adding the new
// per-chapter sources to each revised place card in the final catalogue.
for(const {id,baseSources,body} of revisedPlaces){
  const card=knowledge.find(c=>c.id===id)
  assert(card&&baseSources.length&&Object.keys(body).every(k=>['summary','location','formation','connections','sections','facts','questions'].includes(k)),id)
  Object.assign(card,body,{sources:baseSources})
}
function decimalDegrees([degrees,minutes,seconds]){
  if(!Number.isInteger(degrees)||!Number.isInteger(minutes)||minutes<0||minutes>=60||!Number.isFinite(seconds)||seconds<0||seconds>=60)throw new Error('Invalid UNESCO component coordinates')
  return degrees+minutes/60+seconds/3600
}
for(const place of newPlaces){
  const {id,name,englishName,aliases,source,sections,componentId,eastDms,northDms,...fields}=place
  const coordinates=[decimalDegrees(eastDms),decimalDegrees(northDms)]
  const card={id,name,englishName,aliases,coordinates,...fields,category:'terrain',region:'china',mapRole:'place',mapZoom:8,
    sections:sections.map(([title,body])=>({title,body})),
    connections:sections.map(([,body])=>body.split('。')[0]+'。'),
    facts:[{label:'观察主题',value:source.includes('1248')?'喀斯特地貌':'丹霞地貌'},{label:'定位依据',value:'UNESCO 世界遗产组成地 '+componentId+' 参考坐标'}],
    tags:source.includes('1248')?['岩溶','碳酸盐岩','地下水']:['红层','丹霞','流水侵蚀'],
    geometryNote:'UNESCO 世界遗产组成地参考坐标定位点。',
    sources:[{title:source.includes('1248')?'UNESCO · South China Karst':'UNESCO · China Danxia',url:source},{title:'UNESCO · 组成地地图与参考坐标',url:source+'maps/'}]}
  const index=knowledge.findIndex(k=>k.id===place.id)
  if(index===-1)knowledge.push(card);else knowledge[index]=card
  bindings[place.id]=[]
}
installNaturalCards(knowledge,bindings)
const straitSource=read('data/research/strait-reference-sources.json')
const bering=beringStraitCard(straitSource)
const beringIndex=knowledge.findIndex(card=>card.id===bering.id)
if(beringIndex<0||bering.id!==straitSource.cardId)throw new Error('Missing Bering Strait card or source')
knowledge[beringIndex]=bering
bindings[bering.id]=[straitSource.featureId]
const byId=new Map(knowledge.map(k=>[k.id,k]))
let topics=read('data/reading/topic-inputs.json')
const sourceIndex=new Map([...knowledge.flatMap(worldGeographyBaselineSources),...topics.flatMap(topic=>topic.sources)].map(s=>[s.url,s]))
const atmosphereSourceReview=read('data/reading/atmosphere-sources.json')
for(const {title,url} of [...atmosphereSourceReview.sources,...waterCycleReview.sources])sourceIndex.set(url,{title,url})
for(const {title,url} of languageSources)sourceIndex.set(url,{title,url})
function source(url){
  if(sourceIndex.has(url))return sourceIndex.get(url)
  const parsed=new URL(url),name=parsed.pathname.split('/').filter(Boolean).at(-1)?.replace(/\.html?$/,'').replaceAll('-',' ')||'地理资料'
  return {title:`${parsed.hostname.replace('www.','')} · ${name}`,url}
}
const uniqueSources=refs=>[...new Map(refs.map(s=>[s.url,s])).values()]
for(const lesson of [...newLandforms,...foundations,...atmosphere]){
  const value={id:lesson.id,title:lesson.title,region:'world',shared:true,group:lesson.group,kind:'connections',overlay:null,
    description:lesson.lead,question:lesson.question[0],takeaway:lesson.question[1],stops:lesson.stops,
    layers:['terrain','borders',...(['water'].includes(lesson.group)||['river-erosion','river-deposition','karst'].includes(lesson.diagram)?['rivers']:[])],
    sections:lesson.sections.slice(0,2).map(([title,body])=>({title,body:body.split('\n\n')[0]})),
    modules:lesson.stops.map(id=>{const card=byId.get(id);if(!card)throw new Error('Missing case '+id);return {id:'case-'+id,title:card.name,description:card.summary,detail:card.formation+' '+card.sections[0].body,stops:[id]}}),
    sources:uniqueSources([...lesson.sources.map(source),...lesson.stops.flatMap(id=>worldGeographyBaselineSources(byId.get(id)))]),
    geometryNote:'由既有地理要素与有来源的案例点定位；过程示意图用于机制讲解。',visuals:[]}
  const index=topics.findIndex(t=>t.id===lesson.id)
  if(index===-1)topics.push(value);else topics[index]=value
}
const photos=read('data/reading/photos.json')
const captions={
  'guilin-photo':['桂林漓江岩溶景观','广西阳朔漓江沿岸的孤峰与峰林，石灰岩溶蚀把平地上的石峰雕成拔地而起的尖塔。',['guilin-karst']],
  'danxia-photo':['丹霞山红层崖壁','广东丹霞山拔地而起的红层砂砾岩峰体与垂直赤壁，清晰呈现出水平层理与流水切割痕。',['danxiashan']],
  'glacier-photo':['优胜美地谷地','从美国优胜美地 Glacier Point 俯瞰：第四纪冰川刨出的宽阔 U 形谷底与近乎垂直的花岗岩绝壁一览无余。',[]],
  'coast-photo':['澳大利亚十二使徒岩岸','澳大利亚坎贝尔港国家公园的海蚀崖与海蚀柱（摄于 2007 年），南大洋涌浪至今仍在不断拍击掏蚀崖基。',[]],
  'dunes-photo':['纳米布沙丘','纳米比亚纳米布—诺克卢福公园的高大沙丘（摄于 2011 年），锐利的沙脊线分出迎风缓坡与背风陡滑面。',['namib-sand-sea']],
  'river-photo':['长江三峡河谷','长江从四川盆地流向江汉平原，途中切穿巫山一带的山岭。峡谷里两岸陡坡直抵水边，平地只在岸边露出窄窄的一条。',['yangtze']],
  'volcano-photo':['河口湖望富士山','从日本河口湖远眺富士山，对称优雅的圆锥轮廓是多次玄武岩喷发与火山灰层层堆叠的杰作。',['fujisan']],
  'terraces-photo':['广西龙脊梯田','广西龙胜龙脊梯田。原本容易跑水的山坡被修成逐级水平的田面与田埂，把顺坡而下的雨水一层层蓄在稻田里。',[]],
  'port-photo':['鹿特丹港航拍','2017 年从空中看荷兰鹿特丹港。成排的圆形储罐紧靠水道，岸边立着风机，几艘船正从港区旁经过。',['rotterdam-port']],
}
const media=photos.map(photo=>{const [title,caption,placeIds]=captions[photo.id];return {id:photo.id,path:photo.path,kind:'photo',title,alt:title+'。'+caption,caption,author:photo.author,license:photo.license,licenseUrl:photo.licenseUrl,sourceUrl:photo.page,width:photo.width,height:photo.height,placeIds}})
const observations=read('data/reading/earth-observations.json')
const studyFigures=new Set(fieldStudies.flatMap(e=>e.article.sections.flatMap(s=>s.mediaIds||[])))
const fieldPhotos=read('data/reading/field-studies/photographs.json').filter(m=>studyFigures.has(m.id))
media.push(...observations,...fieldPhotos)
// Generated illustrations are reviewed, versioned assets, never map geometry.
// Ordinary reading builds reuse them without calling a generation service.
const illustrations=read('data/reading/ai-illustrations.json')
media.push(...illustrations.figures.map(({generation,...figure})=>figure))
const diagramIds=[...new Set([...Object.values(lessons).map(l=>l.diagram),'upwelling','canal-lock',...Object.keys(waterCycleFigures)])]
for(const id of diagramIds){
  const {svg,...info}=waterCycleFigures[id]||readingDiagram(id),path=`media/reading/${id}.svg`
  fs.writeFileSync('public/'+path,svg)
  const figureSources=({upwelling:['https://oceanservice.noaa.gov/facts/upwelling.html'],'canal-lock':['https://pancanal.com/en/history-of-the-panama-canal/']})[id]??info.sourceUrls
  const sourceUrls=figureSources??uniqueSources(topics.filter(t=>lessons[t.id].diagram===id).flatMap(t=>t.sources)).map(source=>source.url)
  media.push({id:'diagram-'+id,path,kind:'diagram',...info,author:'山河图',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',sourceUrl:sourceUrls[0],sourceUrls})
}
for(const {svg,...info} of languageReadingFigures()){
  fs.writeFileSync('public/'+info.path,svg)
  media.push(info)
}
const measuredMaps=fieldMaps()
const editorialMaps=[...editorialReadingMaps(),...measuredMaps]
for(const {svg,...info} of editorialMaps){
  fs.writeFileSync('public/'+info.path,svg)
  media.push(info)
}
const provinceMaps=provinceReadingMaps()
media.push(...provinceMaps)
const mediaById=new Map(media.map(m=>[m.id,m]))
const relatedOverride={
 'landform-karst':['landform-danxia','water-cycle','china-plateaus'],
 'landform-danxia':['landform-karst','earth-rocks','landform-processes'],
 'landform-processes':['earth-rocks','landform-river-erosion','landform-karst'],
 'earth-rocks':['landform-processes','landform-karst','landform-volcanoes'],
 'earth-map-reading':['earth-image-reading','china-relief-steps','earth-seasons'],
 'map-climate':['climate-causes','world-latitude-height','world-ocean-monsoon'],
 'soil-land':['landform-loess','china-agriculture','water-cycle'],
 'people-migration':['map-population','china-city-environment','world-transport-trade'],
}
let articles=[]
for(const topic of topics){
  const lesson=lessons[topic.id]
  if(!lesson)throw new Error('Missing authored lesson '+topic.id)
  const core=lesson.articleSections?structuredClone(lesson.articleSections):lesson.sections.map(([title,body],i)=>({id:'section-'+(i+1),title,paragraphs:body.split('\n\n'),...(i===1?{mediaIds:['diagram-'+lesson.diagram]}:{})}))
  if(lesson.introduction)topic.description=lesson.introduction
  for(const module of topic.modules){
    const original=oldModuleIntros[topic.id]?.[module.id]
    const cases=module.stops.map(id=>byId.get(id))
    if(original){
      // Keep the module's specific comparison and add evidence from its own named case.
      const first=cases[0]
      const addition=first.sections[0].body
      module.detail=original+' '+first.name+'：'+addition
    }
    if(!lesson.articleSections)core.push({id:'module-'+module.id,title:module.title,paragraphs:[original||module.description,...cases.map(card=>card.name+'：'+card.formation+' '+card.sections[0].body)],caseIds:module.stops})
  }
  const coverId=lesson.articleSections?.flatMap(s=>s.mediaIds||[]).find(id=>mediaById.get(id)?.kind==='map')||lesson.photo||'diagram-'+lesson.diagram
  if(!mediaById.has(coverId))throw new Error('Missing cover '+coverId)
  const related=relatedOverride[topic.id]||topics.filter(t=>t.id!==topic.id).map(t=>({id:t.id,score:t.stops.filter(id=>topic.stops.includes(id)).length*3+(t.group===topic.group?2:0)})).sort((a,b)=>b.score-a.score).filter(t=>t.score>0).slice(0,3).map(t=>t.id)
  const article={id:topic.id,title:topic.title,introduction:topic.description,updatedAt:lesson.updatedAt||date,sections:core,
    ...(lesson.presentation?{presentation:lesson.presentation}:{}),
    questions:[{question:lesson.question[0],answer:lesson.question[1]}],
    sources:uniqueSources([...topic.sources,...(lesson.sources||[]).map(source),...topic.stops.flatMap(id=>worldGeographyBaselineSources(byId.get(id)))])}
  const size=core.reduce((n,s)=>n+s.paragraphs.join('').length,0)
  topic.reading={coverId,keywords:[...new Set([...(lesson.keywords||[]),...topic.stops.flatMap(id=>byId.get(id).tags||[])])],highlights:[lesson.sections[0][1].split('。')[0]+'。',lesson.sections[1][1].split('。')[0]+'。',lesson.question[1]],minutes:Math.max(4,Math.round(size/320)),relatedTopicIds:related}
  articles.push(article)
}
const consolidated=consolidateTopics(topics,articles)
topics=consolidated.topics;articles=consolidated.articles
addNaturalCases(topics,articles,byId)
// Keep the original sources and the reviewed additions independent of copy
// editing. The identity check below verifies the complete list in the article.
const evidencePath='data/reading/supplemental-sources.json'
const evidence=read(evidencePath)
for(const [id,all] of Object.entries(evidence.topics)){
  // Existing sources are linked after the complete articles replace the earlier drafts.
  const references=all.filter(ref=>!ref.existing)
  if(!references.length)continue
  const article=articles.find(a=>a.id===id)
  const topic=topics.find(t=>t.id===id)
  assert(article&&topic,'Unknown reading source target '+id)
  // Dedicated province chapters are added by applyReadingEdits from the map stops.
  const sectionIds=new Set(article.sections.map(s=>s.id))
  if(id==='china-provinces')for(const place of topic.stops)sectionIds.add('province-'+place)
  for(const {title,url,sections} of references){
    assert(title&&new URL(url).protocol==='https:'&&sections.length&&sections.every(section=>sectionIds.has(section)),id+' unlinked source '+url)
    assert(!article.sources.some(s=>s.url===url),id+' duplicate source '+url)
    article.sources.push({title,url})
    if(!topic.sources.some(s=>s.url===url))topic.sources.push({title,url})
  }
}
for(const {id,evidence:link} of revisedPlaces){
  if(!link)continue
  const references=evidence.topics[link.topic].filter(ref=>ref.sections.includes(link.section))
  const article=articles.find(a=>a.id===link.topic)
  assert(references.length&&article.sections.some(s=>s.id===link.section&&s.caseIds.includes(id)),id+' missing card evidence')
  const card=byId.get(id)
  card.sources=uniqueSources([...card.sources,...references.map(({title,url})=>({title,url}))])
}
const editorialInputs=applyReadingEdits(topics,articles)
const landformRevision=reviseLandformTopics(topics,articles)
const worldGeographyRevision=reviseWorldGeography(topics,articles,knowledge)
const landformGuides=read(landformGuideInput)
// The catalogue uses a figure actually placed in the article; it is not repeated
// as a decorative hero in continuous reading.
for(const topic of topics){
  const placed=articles.find(article=>article.id===topic.id).sections.flatMap(section=>section.mediaIds||[])
  const preferred=topic.id==='china-terrain'?'china-plateaus-illustration':placed.find(id=>['illustration','map'].includes(mediaById.get(id)?.kind))
  if(preferred)topic.reading.coverId=preferred
}
const mapEssays=read('data/reading/map-essays.json')
for(const topic of topics){
  const guide=worldGeographyRevision.guides[topic.id]||landformGuides[topic.id]||mapGuides[topic.id],article=articles.find(item=>item.id===topic.id)
  if(!guide)throw new Error('Missing map guide '+topic.id)
  const essay=worldGeographyRevision.guides[topic.id]||landformGuides[topic.id]||mapEssays[topic.id]
  for(const section of essay.sections)if(!article.sections.some(s=>s.id===section.sectionId))throw new Error(topic.id+' missing short-essay evidence '+section.sectionId)
  topic.mapGuide={summary:essay.summary,sections:essay.sections,cases:guide.cases}
  for(const item of guide.cases)if(!topic.stops.includes(item.id)||!byId.has(item.id))throw new Error(topic.id+' invalid guide case '+item.id)
}
const retired={
  ...retireAgricultureTopic(topics,articles),
  ...retireOceanTopic(topics,articles),
}
write('src/data/topic-redirects.json',{...read('src/data/topic-redirects.json'),...retired})
addChinaSeas(topics,articles,knowledge,bindings)
addFieldStudies(topics,articles,knowledge,bindings)
for(const topic of topics){
  topic.reading.relatedTopicIds=[...new Set(topic.reading.relatedTopicIds.map(id=>retired[id]?.topicId||id))].filter(id=>id!==topic.id)
}
for(const file of fs.readdirSync('public/reading/topics'))if(file.endsWith('.json')&&!topics.some(t=>file===t.id+'.json'))fs.unlinkSync('public/reading/topics/'+file)
for(const id of Object.keys(evidence.topics))assert(articles.some(article=>article.id===id),'Unknown final source target '+id)
for(const article of articles){
  // Use the same one-based numbers as citation links at the end of the article.
  const sectionSources={}
  for(const {title,url,sections} of evidence.topics[article.id]||[]){
    const number=article.sources.findIndex(s=>s.url===url&&s.title===title)+1
    assert(number&&sections.length&&new URL(url).protocol==='https:',article.id+' missing citation '+url)
    for(const id of sections){
      assert(article.sections.some(s=>s.id===id),article.id+' unlinked section '+id)
      const rows=sectionSources[id]??=[]
      assert(!rows.includes(number),article.id+' duplicate section source '+number)
      rows.push(number)
    }
  }
  for(const rows of Object.values(sectionSources))rows.sort((a,b)=>a-b)
  write(`public/reading/topics/${article.id}.json`,Object.keys(sectionSources).length?{...article,sectionSources}:article)
}
// Every curated place gets a route into full reading, including the seven original orphan cards.
const extraLinks={rhine:['world-river-contrast','world-transport-trade'],danube:['world-river-contrast','world-regional-comparison'],'china-country':['china-regions','china-relief-steps'],russia:['world-continents','world-polar-comparison'],indonesia:['world-regional-comparison','world-tectonics'],germany:['world-energy-industry','world-regional-comparison'],'taiwan-region':['china-provinces','landform-structures']}
const categoryDiagrams={mountains:'structures',rivers:'river-system',lakes:'lake-balance',climate:'climate-reading',population:'population',religion:'culture-statistics',language:'language'}
for(const card of knowledge){
  card.readingTopicIds=[...new Set([...(extraLinks[card.id]||[]).map(id=>worldGeographyRevision.publishedTopicId(id,landformRevision.mapTopic(consolidated.topicIdFor(id)))),...topics.filter(t=>t.stops.includes(card.id)).map(t=>t.id)])]
  if(worldGeographyRevision.review.areaInputs.oceans.values.some(item=>item.id===card.id))card.readingTopicIds=['world-oceans',...card.readingTopicIds.filter(id=>id!=='world-oceans')]
  if(card.id===bering.id&&!card.readingTopicIds.includes('world-oceans'))card.readingTopicIds.push('world-oceans')
  const directPhoto=media.find(m=>m.kind==='photo'&&m.placeIds?.includes(card.id))
  if(directPhoto)card.mediaIds=[directPhoto.id,...(card.mediaIds||[]).filter(id=>id!==directPhoto.id)]
  else if(!card.mediaIds?.length){
    const diagram=categoryDiagrams[card.category]
    if(diagram)card.mediaIds=['diagram-'+diagram]
  }
}
const notes=read('src/data/climate-notes.json')
for(const note of notes){
  const [curve,comparison]=climateLessons[note.code]
  note.sections=[{title:'怎样读月气候图',body:curve},{title:'和相近类型比较',body:comparison}]
  note.mediaIds=['diagram-climate-reading']
  note.readingTopicIds=['map-climate']
}
for(const [id,observations] of Object.entries(read('data/reading/place-observations.json'))){
  const card=knowledge.find(item=>item.id===id)
  if(!card)throw new Error('Unknown observation place '+id)
  card.mapObservations=observations
}
write('src/data/knowledge.json',knowledge);write('src/data/feature-bindings.json',bindings)
// Knowledge now has its final reading links. Re-evaluate map provenance against
// this final input, rather than recording the pre-migration knowledge hash.
for(const {svg,...info} of editorialReadingMaps()){
  fs.writeFileSync('public/'+info.path,svg)
  Object.assign(mediaById.get(info.id),info)
}
write('src/data/topics.json',topics);write('src/data/climate-notes.json',notes);write('src/data/reading-media.json',media)
const area=read('data/research/area-presentation-review.json')
for(const place of newPlaces){
  const decision={cardId:place.id,name:place.name,decision:'point',featureIds:[],changed:true,reason:'UNESCO 组成地参考坐标；无范围一致的地貌数据，明确保留点位，不推测面积。'}
  const index=area.decisions.findIndex(d=>d.cardId===place.id)
  if(index===-1)area.decisions.push(decision);else area.decisions[index]=decision
}
for(const decision of [...chinaSeasAreaDecisions,...fieldDecisions]){
  const index=area.decisions.findIndex(row=>row.cardId===decision.cardId)
  if(index===-1)area.decisions.push(decision)
  else area.decisions[index]=decision
}
for(const card of naturalCards){
  const decision={cardId:card.id,name:card.name,decision:!card.featureIds.length?'point':card.category==='rivers'?'line':'area',featureIds:card.featureIds,changed:true,reason:card.geometryNote}
  const index=area.decisions.findIndex(row=>row.cardId===card.id)
  if(index===-1)area.decisions.push(decision)
  else area.decisions[index]=decision
}
area.changedCards=area.decisions.filter(row=>row.changed).length
area.readingAddition={reviewedAt:date,placeIds:newPlaces.map(p=>p.id),coordinateSources:[...new Set(newPlaces.map(p=>p.source+'maps/'))]}
for(const path of ['data/research/area-presentation-review.json','public/data/area-presentation-review.json'])write(path,area)
const intro=read('data/research/topic-intro-review.json')
intro.readingRevision={reviewedAt:date,version,scope:`先前59个原专题整合并补充为32篇；六篇地貌重写为两篇，世界海陆与区域比较再拆为七大洲、五大洋与世界区域比较，当前${topics.length}篇。保留旧链接转向与地图案例，按同类对象比较补充相关主题。非外部独立审核。`}
intro.outputSha256=sha('src/data/topics.json')
intro.editorialRevision={reviewedAt:evidence.reviewedAt,topicIds:articles.map(a=>a.id),scope:'农业案例归入区域与水土专题，洋流与季风分别进入海洋和气候专题，中国近海和各地案例均有独立正文与导读。保留章节定位、案例和来源，续段与前节连读，主要过程图按手机阅读宽度排布。'}
intro.landformRevision=read('data/reading/landform-sources.json')
intro.worldGeographyRevision=worldGeographyRevision.review
intro.topics=topics.map(t=>({id:t.id,title:t.title,summaryReviewed:true,sectionsReviewed:t.sections.length,modulesReviewed:t.modules.map(m=>m.id),visuals:(t.visuals||[]).map(v=>v.kind),decision:'地图保留独立简版；完整文章含整体介绍、机制解释、图文比较和具体案例，配图可联动真实地图。',sourceUrls:t.sources.map(s=>s.url)}))
for(const path of ['data/research/topic-intro-review.json','public/data/topic-intro-review.json'])write(path,intro)
const inputs=['data/reading/topic-inputs.json','data/reading/topic-plan.mjs','data/reading/new-places.mjs','data/reading/atmosphere-lessons.mjs','data/reading/atmosphere-sources.json','data/reading/map-guides.mjs']
inputs.push('data/reading/foundations.mjs','data/reading/water-cycle-figures.mjs','data/reading/ai-illustrations.json',...illustrations.figures.map(figure=>'public/'+figure.path))
inputs.push('data/reading/language-lesson.mjs','scripts/language-reading-figures.mjs','public/data/land.geojson','public/data/language-areas.geojson.gz','public/data/learning-languages.geojson.gz','public/data/language-overview.json')
inputs.push('scripts/apply-reading-edits.mjs','scripts/reading-diagrams.mjs','scripts/reading-process-figures.mjs','data/reading/map-essays.json','docs/writing.md',evidencePath,...editorialInputs)
inputs.push('scripts/field-maps.mjs','scripts/build-field-grids.py','scripts/editorial-reading-maps.mjs','scripts/svg-map-path.mjs',...new Set(editorialMaps.flatMap(item=>item.inputs.map(input=>input.path)).filter(path=>!inputs.includes(path))))
inputs.push(...provinceMapInputs.filter(path=>!inputs.includes(path)))
const outputs=[...articles.map(a=>`public/reading/topics/${a.id}.json`),...media.map(m=>'public/'+m.path),'src/data/reading-media.json']
inputs.push('data/reading/field-studies/photographs.json','scripts/build-field-photos.mjs',...fieldPhotos.map(m=>'public/'+m.path))
inputs.push('data/reading/earth-observations.json','data/reading/place-observations.json','data/reading/edited-places.json')
inputs.push(landformInput,landformGuideInput,'data/reading/landform-sources.json','scripts/revise-landform-topics.mjs')
inputs.push(worldGeographyInput,worldGeographyGuideInput,worldGeographySourceInput,'scripts/revise-world-geography.mjs')
inputs.push('scripts/agriculture-topic-retirement.mjs','scripts/ocean-topic-retirement.mjs',...chinaSeasInputs.filter(path=>!inputs.includes(path)))
outputs.push('src/data/topic-redirects.json')
inputs.push(...fieldInputs.filter(path=>!inputs.includes(path)))
inputs.push(...[...naturalInputs,...naturalRevision.geometrySources].filter(path=>!inputs.includes(path)))
inputs.push('data/reading/bering-strait.mjs','data/research/strait-reference-sources.json')
const manifest={version:'reading-'+evidence.reviewedAt,reviewedAt:evidence.reviewedAt,naturalRevision,atmosphereSourceReview,inputs:inputs.map(path=>({path,sha256:sha(path)})),license:'原创正文与 SVG 为 CC BY 4.0；第三方照片按各自许可，见 media。',processing:'正文按专题编写，案例引用已有精选卡片的原创解读；图片下载到本地，保留原图来源和署名。概念 SVG 标注非实测；语言地图另由既有真实使用区及语言参考点直接投影，各自记录版本和处理；近海使用锁定的海域及岛屿要素。',
  mapGuides:{method:'逐主题独立编写简版科普短文，每段链接支持该解释的完整章节；地图案例指向有来源的地理对象或标明依据的观察地点。',topics:topics.map(t=>({id:t.id,sectionIds:t.mapGuide.sections.map(s=>s.sectionId),characters:t.mapGuide.sections.reduce((n,s)=>n+s.body.length,0),caseIds:t.mapGuide.cases.map(c=>c.id)}))},
  topicCount:topics.length,cardCount:knowledge.length,moduleCount:topics.reduce((n,t)=>n+t.modules.length,0),climateNoteCount:notes.length,
  reviewLimits:['本次为编写过程中的来源与一致性自查，不声称外部专家审定。','原有来源保留其原始时期；没有把旧统计更新为实时数据。','照片是特定地点与拍摄时刻的景观记录，不能代替地貌完整范围。'],
  articles:articles.map(a=>({id:a.id,path:`public/reading/topics/${a.id}.json`,sections:a.sections.length,characters:a.sections.reduce((n,s)=>n+s.paragraphs.join('').length,0),sourceUrls:a.sources.map(s=>s.url)})),
  media:media.map(m=>({...m,sha256:sha('public/'+m.path),accessedAt:date,processing:m.kind==='photo'?'Wikimedia Commons 提供的缩略图或原文件；未修改画面，照片不合并授予项目原创内容许可。':'项目内 SVG 代码绘制的概念示意；没有地理坐标或实测数值。'})),
  languageRevision:{version:'language-essay-2026-11-08',reviewedAt:'2026-11-08',topicId:'map-language',sources:languageSources,dataInputs:[{id:'glottography-asher2007-v2',version:'2.0',period:'2007年图集contemporary使用区',license:'CC BY 4.0'},{id:'glottolog-5.3',version:'5.3',license:'CC BY 4.0'},{id:'natural-earth-50m-land',version:'ca96624a56bd078437bca8184e78163e5039ad19',license:'Public domain'}],sourceAccessNote:'UNESCO口头传统页与联合国语言教学页全文访问受限，采用搜索服务可核对的页面摘录；其余新增来源已读取页面或公开摘要。',processing:'仅重写语言分布一篇；原创正文配一幅亲缘示意及两幅真实数据地图。沿用原有语言ID、使用区和参考点，不新增或推测语言范围。',validation:'生成时逐项选择既有Glottocode；输入、输出和媒体文件保留SHA-256。浏览器与自动检查结果另存本地验证目录。'},
  outputs:outputs.map(path=>({path,sha256:sha(path)}))}
manifest.processing+=' 中国地形格局沿用4张位置插图，另增10张跨主题概念插图，类型为 illustration；图像不是实测地图，不进入交互地图几何。生成说明与本次核对范围见 illustrationRevision。'
manifest.provinceRevision={topicId:'china-provinces',reviewedAt:'2026-12-01',chapterIds:provinceMaps.map(m=>'province-'+m.placeIds[0]),mediaIds:provinceMaps.map(m=>m.id),processing:'34篇地方小传从全域地形、主要城市写到生产、人口往来和地方生活；地区组附第七次全国人口普查资料，台湾地区及港澳沿用公报所列范围、时点和统计口径。地形图使用真实高程，省区轮廓与海岸资料的取舍见逐图记录。'}
for(const item of manifest.media){
  const photo=fieldPhotos.find(figure=>figure.id===item.id)
  if(photo)Object.assign(item,{accessedAt:'2026-12-26',processing:photo.processing})
  const observation=observations.find(figure=>figure.id===item.id)
  if(observation)Object.assign(item,{accessedAt:'2026-12-03',processing:observation.processing})
}
manifest.waterCycleRevision=waterCycleReview
manifest.supplementalSources=evidence
manifest.landformRevision=read('data/reading/landform-sources.json')
manifest.worldGeographyRevision=worldGeographyRevision.review
manifest.chinaSeasRevision=chinaSeasReview
manifest.fieldStudies=fieldReview
manifest.license='原创正文、SVG 与项目 AI 辅助插图按 CC BY 4.0 提供；第三方照片与地图输入保留各自许可，见 media。'
manifest.illustrationRevision={version:illustrations.version,reviewedAt:illustrations.reviewedAt,topicIds:articles.filter(article=>article.sections.some(section=>section.mediaIds?.some(id=>mediaById.get(id)?.kind==='illustration'))).map(article=>article.id),sourceReview:illustrations.sourceReview,additionalSourceReviews:illustrations.additionalSourceReviews,mediaIds:illustrations.figures.map(figure=>figure.id)}
manifest.editorialRevision={version:manifest.version,reviewedAt:manifest.reviewedAt,topicIds:articles.map(a=>a.id),processing:intro.editorialRevision.scope,scope:'专题组织、图文编辑及界面一致性检查。各图的数据版本、地理范围和制作方式见媒体记录。'}
manifest.mapRevision={reviewedAt:'2026-12-26',mediaIds:editorialMaps.map(item=>item.id),processing:'专题图由真实要素投影，另将海温、地震、降水与人口图和可核对的聚落或山峰位置对齐。逐图记录版本、处理和 SHA-256。'}
for(const item of manifest.media)if(item.kind==='illustration'){
  item.accessedAt=illustrations.sourceReview.accessedAt
  item.processing=mediaById.get(item.id).processing
  item.generation=illustrations.figures.find(figure=>figure.id===item.id).generation
}else if(provinceMaps.some(map=>map.id===item.id)){
  item.accessedAt='2026-12-01'
  item.processing=mediaById.get(item.id).processing
}else if(measuredMaps.some(map=>map.id===item.id)){
  item.accessedAt='2026-12-26'
  item.processing=mediaById.get(item.id).processing
}else if(editorialMaps.some(map=>map.id===item.id)){
  item.accessedAt=item.id==='china-near-seas-map'?'2026-12-01':item.id==='china-middle-yangtze-map'?'2026-11-19':'2026-11-12'
  item.processing=mediaById.get(item.id).processing
}else if(Object.hasOwn(waterCycleFigures,item.id.replace(/^diagram-/,''))){
  item.accessedAt=waterCycleReview.reviewedAt
  item.processing=waterCycleReview.processing
}else if(Object.hasOwn(processFigures,item.id.slice('diagram-'.length))){
  item.revisedAt='2026-11-19'
  if(item.id==='diagram-canal-lock')item.accessedAt='2026-11-19'
  if(item.id==='diagram-upwelling')item.accessedAt='2026-11-10'
  item.processing='依图列出的资料绘制原创 SVG，以方向、剖面或对比示例解释过程。概念示意，不对应实测范围或流量。'
}else if(item.kind==='map'||item.id==='language-family-tree'){
  item.accessedAt='2026-11-08'
  item.processing=mediaById.get(item.id).processing||'原创亲缘概念示意；依据Glottolog 5.3选择分支与语言，不显示年代，省略中间层级。'
}
for(const path of ['data/research/reading-sources.json','public/data/reading-sources.json'])write(path,manifest)
console.log(`Built ${articles.length} full articles, ${media.length} figures (${photos.length+observations.length+fieldPhotos.length} photos / ${media.filter(m=>m.kind==='diagram').length} diagrams / ${media.filter(m=>m.kind==='map').length} maps / ${illustrations.figures.length} illustrations), ${knowledge.length} linked cards and ${notes.length} expanded climate notes.`)
