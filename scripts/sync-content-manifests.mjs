import fs from 'node:fs'
import topicPlan from '../data/reading/topic-plan.mjs'
import {createHash} from 'node:crypto'
const read=path=>JSON.parse(fs.readFileSync(path,'utf8'))
const write=(path,data)=>fs.writeFileSync(path,JSON.stringify(data,null,2)+'\n')
const knowledge=read('src/data/knowledge.json'),topics=read('src/data/topics.json'),notes=read('src/data/climate-notes.json'),bindings=read('src/data/feature-bindings.json')
const manifest=read('data/research/content-sources.json')
const previous=new Map(manifest.sources.map(source=>[source.url,source])),sources=new Map()
const reading=read('data/research/reading-sources.json')
const exploration=read('data/research/explore-sources.json')
const exploreRefs=exploration.works.map(work=>['explore:'+work.id,work.sources.map(({title,url})=>({title,url}))])
for(const lab of exploration.embedded)exploreRefs.push(['activity:'+lab.id,lab.sources.map(({title,url})=>({title,url}))])
const readingRefs=reading.articles.map(article=>['reading:'+article.id,read(article.path).sources])
const imageRefs=reading.media.map(media=>['media:'+media.id,(media.sourceUrls||[media.sourceUrl]).map(url=>({title:previous.get(url)?.title||media.title+' · 配图依据',url}))])
for(const [usedBy,refs] of [...knowledge.map(k=>[k.id,[...k.sources,...(k.mapObservations||[]).flatMap(observation=>observation.sources)]]),...topics.map(t=>['topic:'+t.id,t.sources]),...notes.map(n=>['climate-note:'+n.code,n.sources]),...readingRefs,...imageRefs,...exploreRefs])for(const ref of refs){
 const source=sources.get(ref.url)||{...previous.get(ref.url),...ref,usedBy:[]}
 if(!source.usedBy.includes(usedBy))source.usedBy.push(usedBy)
 sources.set(ref.url,source)
}
for(const ref of reading.atmosphereSourceReview.sources){const record=sources.get(ref.url);if(record)Object.assign(record,ref)}
for(const ref of reading.languageRevision?.sources||[]){const record=sources.get(ref.url);if(record)Object.assign(record,ref)}
for(const ref of reading.landformRevision?.sources||[]){const record=sources.get(ref.url);if(record)Object.assign(record,ref)}
for(const ref of reading.worldGeographyRevision?.sources||[]){const record=sources.get(ref.url);if(record)Object.assign(record,ref)}
for(const ref of [...(reading.chinaSeasRevision?.sources||[]),...reading.fieldStudies.flatMap(e=>e.sources)]){const record=sources.get(ref.url);if(record)Object.assign(record,ref)}
for(const name of ['marine-reference-sources','strait-reference-sources','landform-reference-region-sources']){
  const path='data/research/'+name+'.json'
  if(!fs.existsSync(path))continue
  const geometrySource=read(path),url=geometrySource.source?.articleUrl||geometrySource.homepage,record=sources.get(url)
  if(record)Object.assign(record,{inputVersion:geometrySource.version,license:geometrySource.license,licenseUrl:geometrySource.licenseUrl,
    processing:Array.isArray(geometrySource.processing)?geometrySource.processing.join(' '):geometrySource.processing,
    geometrySourceManifest:'/data/'+name+'.json',accessedAt:geometrySource.reviewedAt||'2026-11-13'})
}
manifest.naturalRevision=reading.naturalRevision
manifest.provinceRevision=reading.provinceRevision
manifest.waterCycleRevision=reading.waterCycleRevision
manifest.landformRevision=reading.landformRevision
manifest.worldGeographyRevision=reading.worldGeographyRevision
manifest.chinaSeasRevision=reading.chinaSeasRevision
delete manifest.beijingWaterRevision
manifest.fieldStudies=reading.fieldStudies
manifest.reviewedAt=reading.reviewedAt
manifest.editorialRevision=reading.editorialRevision
manifest.sources=[...sources.values()];manifest.sourceCount=sources.size
manifest.contentCount=knowledge.length;manifest.topicCount=topics.length;manifest.climateNoteCount=notes.length
manifest.readingSourceManifest='/data/reading-sources.json';manifest.readingArticleCount=reading.topicCount;manifest.readingMediaCount=reading.media.length
manifest.exploreSourceManifest='/data/explore-sources.json'
manifest.interactiveWorkCount=exploration.works.length
manifest.readingSeriesCount=exploration.series.length
manifest.riverNameManifest='/data/river-names.json'
manifest.transportSourceManifest='/data/transport/sources.json'
manifest.mapExtentReview='/data/map-extent-review.json'
manifest.mapExtentSourceManifests=['marine-reference-sources','strait-reference-sources','china-presentation-sources','landform-reference-region-sources'].filter(name=>fs.existsSync('public/data/'+name+'.json')).map(name=>'/data/'+name+'.json')
manifest.scope=`个人自由探索：中国与世界${knowledge.length}张精选自然及人文地理卡片、${notes.length}种气候笔记、${topics.length}个单选主题；按区域、地形、水系、气候、人口文化、资源交通及地球地图七类组织。`
Object.assign(manifest.featureBindingReview,{nonClimateCards:knowledge.filter(k=>k.category!=='climate').length,naturalCards:knowledge.filter(k=>['mountains','terrain','rivers','lakes'].includes(k.category)).length,boundCards:knowledge.filter(k=>bindings[k.id]?.length).length,pointOnlyCards:knowledge.filter(k=>k.category!=='climate'&&!bindings[k.id]?.length).map(k=>k.id)})
const theme=read('data/research/theme-sources.json')
Object.assign(theme.validation,{collectionTopics:topics.filter(t=>t.kind==='collection').length,distributionTopics:topics.filter(t=>t.kind==='distribution').length,connectionTopics:topics.filter(t=>t.kind==='connections').length})
for(const output of theme.outputs)output.sha256=createHash('sha256').update(fs.readFileSync(output.path)).digest('hex')
for(const [name,value] of [['content-sources',manifest],['theme-sources',theme]]){write('data/research/'+name+'.json',value);write('public/data/'+name+'.json',value)}
const coverage=read('data/research/curriculum-coverage.json')
coverage.contentCount=knowledge.length;coverage.topicCount=topics.length;coverage.climateNoteCount=notes.length
coverage.scopeNote=`${knowledge.length}张精选卡片、${notes.length}种气候笔记与${topics.length}个自由主题；只记录实际实现的精选内容，不声称全部教材或课标已覆盖。`
const aliases={'world-mountains':'world-mountain-ranges','world-lake-origins':'world-lakes','world-population-scales':'map-population','world-culture-evidence':'map-religion'}
Object.assign(aliases,Object.fromEntries(topicPlan.flatMap(group=>group.from.map(id=>[id,group.id]))))
const landformRedirects=read('src/data/topic-redirects.json')
for(const [id,target] of Object.entries(landformRedirects))aliases[id]=target.topicId
for(const item of coverage.coverage)item.topicIds=[...new Set(item.topicIds.map(id=>aliases[id]||id))].filter(id=>topics.some(t=>t.id===id))
for(const [id,region] of [['china-natural-patterns','china'],['landforms-water','world']]){
  const row=coverage.coverage.find(item=>item.id===id)
  const extra=knowledge.filter(card=>card.region===region&&reading.naturalRevision.placeIds.includes(card.id))
  row.cardIds=[...new Set([...row.cardIds,...extra.map(card=>card.id)])]
}
const oceanCoverage=coverage.coverage.find(item=>item.id==='land-sea-continent')
if(oceanCoverage&&topics.some(topic=>topic.id==='world-oceans')){
  oceanCoverage.topicIds=[...new Set([...oceanCoverage.topicIds,'world-oceans'])]
  oceanCoverage.cardIds=[...new Set([...oceanCoverage.cardIds,'southern-ocean'])]
  oceanCoverage.implemented=['七大洲与五大洋分别提供完整介绍及同口径面积图；解释传统四大洋划分、IHO 2023年南大洋决议与国家保留意见。碰撞、俯冲、离散、转换和热点案例区分地震火山机制与实时灾害预报。']
}
const regionCoverage=coverage.coverage.find(item=>item.id==='world-regions-countries')
if(regionCoverage&&topics.some(topic=>topic.id==='world-regional-comparison')){
  regionCoverage.topicIds=[...new Set([...regionCoverage.topicIds,'world-regional-comparison'])]
  regionCoverage.implemented=['七大洲逐洲介绍，独立的世界区域比较涵盖四个地区与四个国家，并解释区域内部差异；极地篇比较南北极海陆格局、冰冻圈与居民活动。']
}
const addCoverage=(id,ids,summary)=>{
  const row=coverage.coverage.find(item=>item.id===id)
  row.topicIds=[...new Set([...row.topicIds,...ids])]
  if(summary)row.implemented=summary
}
const chinaSeas=topics.find(topic=>topic.id==='china-near-seas')
if(oceanCoverage&&chinaSeas){
  addCoverage('land-sea-continent',[chinaSeas.id])
  oceanCoverage.cardIds=[...new Set([...oceanCoverage.cardIds,...chinaSeas.stops])]
  oceanCoverage.implemented.push('中国近海篇沿大陆海岸比较四个海区、三个海峡和两座大岛。')
  oceanCoverage.implemented.push('地图可叠加 USGS 提供的 PB2002 板块边界线。点击海域地名可查看 Natural Earth 标注参考范围。')
  oceanCoverage.remaining=['尚未提供全球地震目录和海底地形专用图层。板块边界线不能用来判断局地断层位置或地震危险性。']
}
for(const study of reading.fieldStudies){
  const topic=topics.find(t=>t.id===study.topicId)
  for(const id of study.coverage){
    addCoverage(id,[topic.id])
    const item=coverage.coverage.find(row=>row.id===id)
    item.cardIds=[...new Set([...(item.cardIds||[]),...topic.stops])]
  }
}
addCoverage('weather-climate',['map-climate','world-oceans'])
addCoverage('development-cooperation',['world-terrain','china-city-environment'],['港口腹地、越岭交通和资源开发解释地区之间的生产联系，农牧业案例归入相关地区与自然环境专题。'])
addCoverage('china-human-economy',['drylands','china-rivers','china-regions'])
coverage.readingExpansion={version:reading.version,topicIds:topics.filter(t=>t.id.startsWith('landform-')||['earth-rocks','water-cycle','climate-causes','soil-land','earth-hazards','people-migration','earth-image-reading','weather-systems','climate-change','world-continents','world-oceans','world-regional-comparison','china-near-seas',...reading.fieldStudies.map(e=>e.topicId)].includes(t.id)).map(t=>t.id),scope:`59个原专题经整合、补充天气与气候变化、重写地貌两篇并拆分七大洲、五大洋与世界区域比较后，农业及洋流季风案例归入相关专题，并新增中国近海与各地案例专题。当前为${topics.length}个主题；旧章节与案例保留明确去向，提供章节直达与地图案例。仍为精选学习资料，不声称百科或教材全覆盖。`}
write('data/research/curriculum-coverage.json',coverage)
console.log(`Synced ${knowledge.length} cards, ${topics.length} themes, ${sources.size} sources; research and public manifests match.`)
