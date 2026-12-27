import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {fieldStudies,fieldReview} from './field-studies.mjs'
import {fieldMaps} from './field-maps.mjs'
import {chinaSeasArticle,chinaSeasGuide} from './add-china-seas.mjs'
import {provinceReadingMaps} from './province-reading-maps.mjs'
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
const knowledge=read('src/data/knowledge.json')
const bindings=read('src/data/feature-bindings.json')
const sources=read('public/data/sources.json')
const areaPath='public/data/language-areas.geojson.gz'
const areaBytes=gunzipSync(fs.readFileSync(areaPath))
const languageAreas=JSON.parse(areaBytes)
const pointsPath='public/data/learning-languages.geojson.gz'
const pointsBytes=gunzipSync(fs.readFileSync(pointsPath))
const languageLayer=JSON.parse(pointsBytes)
const ids=new Set(), features=new Map()
for(const name of ['land','countries','regions','china-reference-regions','marine-reference-regions','strait-reference-regions','landform-reference-regions','rivers','lakes','peaks','theme-peaks','climate','learning-provinces','learning-languages','language-areas']){
  const data=name==='language-areas'?languageAreas:name==='learning-languages'?languageLayer:read(`public/data/${name}.geojson`)
  assert.equal(data.type,'FeatureCollection')
  for(const f of data.features){
    assert(f.geometry && f.geometry.coordinates.length,`${name}: empty geometry`)
    assert(!ids.has(f.properties.id),`Duplicate geometry ID ${f.properties.id}`)
    ids.add(f.properties.id);features.set(f.properties.id,f)
  }
}
for(const artifact of sources.artifacts){
  const buffer=fs.readFileSync(`public${artifact.path}`)
  assert.equal(createHash('sha256').update(buffer).digest('hex'),artifact.sha256,artifact.path)
}
const cardIds=new Set(knowledge.map(k=>k.id))
assert.equal(cardIds.size,knowledge.length)
for(const k of knowledge){
  for(const key of ['name','englishName','summary','location','formation'])assert(k[key]?.trim(),`${k.id}: missing ${key}`)
  assert(k.coordinates.length===2 && k.coordinates.every(Number.isFinite))
  assert(Math.abs(k.coordinates[0])<=180 && Math.abs(k.coordinates[1])<=90)
  if(k.mapZoom!==undefined)assert(Number.isFinite(k.mapZoom)&&k.mapZoom>=0&&k.mapZoom<=11.5,k.id+' map zoom')
  if(k.mapRole!==undefined)assert(['place','concept'].includes(k.mapRole),k.id+' map role')
  assert(k.sources.length && k.sources.every(s=>/^https:\/\//.test(s.url)),`${k.id}: sources`)
  assert(k.sections?.length>=2&&k.sections.every(section=>section.title&&section.body.length>=35),k.id+' substantive member explanations')
  assert(k.questions?.length>=2,k.id+' observation questions')
  assert(k.sections.every(section=>section.body!==k.summary&&!k.connections.includes(section.body)),k.id+' explanation must add to summary and connections')
  for(const id of k.relatedIds||[])assert(cardIds.has(id),`Dangling relation ${id}`)
  if(k.category!=='climate')assert(Array.isArray(bindings[k.id]),`${k.id}: explicit geometry decision missing`)
}
for(const [id,values] of Object.entries(bindings))for(const feature of values)assert(features.has(feature),`${id}: missing geometry ${feature}`)
// Decimal coordinates independently transcribed from the UNESCO component tables.
// A minute/second swap can still produce a plausible point inside the same province.
for(const [id,component,lng,lat] of [
  ['guilin-karst','1248bis-009',110.421111,25.002222],
  ['shilin-karst','1248bis-001',103.353611,24.908889],
  ['wulong-karst','1248bis-006',107.797219,29.437500],
  ['danxiashan','1335-006',113.703333,24.965278],
  ['langshan-danxia','1335-005',110.779167,26.340000],
]){
  const card=knowledge.find(item=>item.id===id)
  assert(card.facts.some(fact=>fact.value.includes(component)),id+' UNESCO component ID')
  assert(Math.abs(card.coordinates[0]-lng)<1e-6&&Math.abs(card.coordinates[1]-lat)<1e-6,id+' UNESCO component point')
  assert.deepEqual(bindings[id],[],id+' point without inferred extent')
}
const yangtzeLine=features.get('river-yangtze').geometry
assert.equal(yangtzeLine.type,'MultiLineString')
const easternLimit=Math.max(...yangtzeLine.coordinates.flat().map(point=>point[0]))
const riverCard=knowledge.find(card=>card.id==='yangtze')
assert(riverCard.geometryNote.includes(easternLimit.toFixed(1)+'°'), 'Yangtze card explains its actual downstream coverage')
const gazetteer=read('public/data/gazetteer.json')
for(const name of ['china-reference-region-sources','area-presentation-review','geographic-name-review'])assert.equal(fs.readFileSync(`data/research/${name}.json`,'utf8'),fs.readFileSync(`public/data/${name}.json`,'utf8'),name+' provenance copies')
const regionSources=read('data/research/china-reference-region-sources.json')
for(const row of [...regionSources.inputs,regionSources.output])assert.equal(createHash('sha256').update(fs.readFileSync(row.path)).digest('hex'),row.sha256,row.path+' reference region hash')
assert.equal(regionSources.license,'CC-BY-4.0')
assert(regionSources.georeferencing.rmsPixels<1&&regionSources.georeferencing.maxPixels<2)
const areaReview=read('data/research/area-presentation-review.json')
assert.equal(areaReview.decisions.length,knowledge.length)
for(const decision of areaReview.decisions)assert.deepEqual(decision.featureIds,bindings[decision.cardId]||[],decision.cardId+' reviewed geometry')
for(const name of ['marine-reference-sources','strait-reference-sources','china-presentation-sources','landform-reference-region-sources']){
  assert.equal(fs.readFileSync(`data/research/${name}.json`,'utf8'),fs.readFileSync(`public/data/${name}.json`,'utf8'),name+' source copies')
  const manifest=read(`data/research/${name}.json`)
  assert(manifest.license&&manifest.processing,name+' provenance')
  for(const row of [...(manifest.inputs||[]),...(manifest.outputs||[]),...(manifest.output?[manifest.output]:[])]){
    if(row.path.startsWith('data/raw/'))continue
    assert.equal(createHash('sha256').update(fs.readFileSync(row.path)).digest('hex'),row.sha256,name+': '+row.path)
  }
}
const strait=read('public/data/strait-reference-sources.json')
const bering=knowledge.find(card=>card.id==='bering-strait')
assert.deepEqual(bindings['bering-strait'],['region-marine-seavox-24122'])
assert.deepEqual(bindings['bohai-strait'],[],'Do not substitute an adjacent sea for the Bohai Strait')
const water=features.get(strait.featureId)
assert.equal(water.properties.cardId,bering.id)
assert.equal(water.properties.mrgid,'24122')
assert.equal(water.properties.sourceName,'BERING STRAIT')
assert.equal(water.properties.sourceId,'bodc-seavox-v19')
assert.equal(water.geometry.type,'Polygon')
assert.equal(water.geometry.coordinates.length,35,'The coastline and 34 interior rings must survive')
assert.equal(strait.license,'CC-BY-4.0')
assert.equal(strait.homepage,'https://doi.org/10.14284/590')
assert.equal(bering.geometryNote,water.properties.geometryNote)
assert.deepEqual(bering.coordinates,water.properties.center)
assert.deepEqual(bering.coordinates,[-168.5674,65.781167],'A2-09 WGS84 mooring, degrees and decimal minutes')
assert(bering.facts.some(fact=>fact.label.includes('A2-09')&&fact.value==='57 米'))
for(const url of [strait.homepage,strait.station.source,strait.gazetteer])assert(bering.sources.some(s=>s.url===url),url)
const marineLock=read('scripts/marine-reference-inputs.lock.json')
for(const member of marineLock.members){
  const expected=member.features.map(([id])=>'region-marine-ne-'+id)
  assert.deepEqual(bindings[member.cardId],expected,member.name+' explicit marine bindings')
  for(const [id,name] of member.features){
    const shape=features.get('region-marine-ne-'+id)
    assert.equal(shape.properties.sourceName,name)
    assert.equal(shape.properties.cardId,member.cardId)
    assert(shape.properties.referenceExtent&&shape.geometry.type.includes('Polygon'))
  }
}
const nameReview=read('scripts/geographic-name-corrections.json')
for(const correction of nameReview.corrections){
  for(const p of [features.get(correction.featureId)?.properties,gazetteer.find(p=>p.id===correction.featureId)]){
    assert.equal(p?.name,correction.name,correction.featureId+' reviewed Chinese name')
    assert.equal(p?.nameEn,correction.nameEn,correction.featureId+' reviewed English name')
    assert.deepEqual(p?.aliases,correction.aliases,correction.featureId+' reviewed aliases')
  }
}
const nameReviews=read('public/data/river-names.json')
const namedRivers=new Set()
for(const group of nameReviews){
  assert(group.source.title&&group.source.url.startsWith('https://'))
  for(const river of group.rivers){
    assert(!namedRivers.has(river.id)&&river.id.startsWith('river-'))
    namedRivers.add(river.id)
    for(const row of [features.get(river.id)?.properties,gazetteer.find(p=>p.id===river.id)]){
      assert.equal(row?.nameEn,river.original,river.id+' reviewed Natural Earth segment')
    }
  }
}
const extentReview=read('data/research/map-extent-review.json')
assert.equal(fs.readFileSync('data/research/map-extent-review.json','utf8'),fs.readFileSync('public/data/map-extent-review.json','utf8'))
assert.equal(extentReview.decisions.length,knowledge.length)
assert.equal(extentReview.topics.length,read('src/data/topics.json').length)
for(const row of extentReview.inputs)assert.equal(createHash('sha256').update(fs.readFileSync(row.path)).digest('hex'),row.sha256,row.path+' scope audit')
for(const row of extentReview.decisions){
  assert.deepEqual(row.featureIds,bindings[row.cardId]||[],row.cardId+' audited scope')
  if(row.representation==='area')assert(row.featureIds.some(id=>/Polygon/.test(features.get(id)?.geometry.type)),row.cardId+' actual polygon')
  assert(row.geometryNote, row.cardId+' visible scope note')
}
for(const id of ['northern-china','southern-china','northwestern-china','qinghai-tibet-region']){
  assert.equal(bindings[id].length,1)
  assert(bindings[id][0].startsWith('region-cn-jiang2023-'))
  assert.match(features.get(bindings[id][0]).geometry.type,/Polygon/)
}
console.log(`Verified four digitized reference regions and ${knowledge.length} explicit area/line/point decisions.`)
const expectedCountryNames={'country-jor':'约旦','country-ner':'尼日尔','country-sen':'塞内加尔','country-cog':'刚果共和国'}
for(const [id,name] of Object.entries(expectedCountryNames)){
  for(const p of [features.get(id)?.properties,gazetteer.find(p=>p.id===id)]){
    assert.equal(p?.name,name,id+' country name')
    assert(!p.aliases.includes(name.replace('共和国','')+'河'),id+' river alias on country')
  }
}
for(const rows of [read('public/data/learning-human.json').religion.countries,read('public/data/learning-country-languages.json').countries,read('public/data/learning-country-indicators.json').countries]){
  for(const row of rows)assert.equal(row.name,features.get(row.countryId)?.properties.name,row.countryId+' derived country name')
}
const languageRecords=read('public/data/learning-country-languages.json')
const languageByCountry=new Map(languageRecords.countries.map(row=>[row.countryId,row]))
assert.equal(languageRecords.countries.length,230,'country language records in the fixed snapshot')
assert.equal(languageByCountry.size,languageRecords.countries.length)
const checkedLanguageFiles=read('data/research/country-context-validation.json').verifiedSourceFiles
assert.equal(Object.keys(checkedLanguageFiles).length,11)
assert.equal(checkedLanguageFiles['africa/cf.json'],'country-cog','Brazzaville')
assert.equal(checkedLanguageFiles['africa/cg.json'],'country-cod','Kinshasa')
for(const [file,country] of Object.entries(checkedLanguageFiles)){
  assert.equal(languageByCountry.get(country)?.sourceUrl,'https://github.com/factbook/factbook.json/blob/'+languageRecords.snapshot+'/'+file)
}
for(const row of languageRecords.countries){
  assert(row.languages.length+row.untranslatedEntries.length>0,row.countryId+' empty language overview')
  assert(row.sourceEntries.length>0,row.countryId+' missing source order')
  for(const entry of [...row.languages.map(language=>language.sourceLabel),...row.untranslatedEntries]){
    assert(row.sourceEntries.includes(entry)&&row.sourceText.includes(entry),row.countryId+' language entry absent from source')
  }
}
const legend=read('public/data/climate-legend.json')
assert.equal(legend.length,30)
assert.deepEqual(new Set(legend.map(c=>c.family)),new Set(['A','B','C','D','E']))
assert.equal(read('public/data/validation.json').status,'passed')
assert.equal(fs.readFileSync('public/data/content-sources.json','utf8'),fs.readFileSync('data/research/content-sources.json','utf8'))
let tiles=0
for(let z=0;z<=4;z++)for(let x=0;x<2**z;x++)for(let y=0;y<2**z;y++){assert(fs.statSync(`public/terrain/${z}/${x}/${y}.jpg`).size>100);tiles++}
console.log(`Verified ${knowledge.length} sourced cards, ${ids.size} geometries, ${sources.artifacts.length} artifact hashes, 30 climate classes and ${tiles} terrain tiles.`)

const learningSources=read('public/data/learning-data-sources.json')
const contextSources=read('public/data/country-context-sources.json')
assert.equal(contextSources.coverage.languages,languageByCountry.size)
let learningHashes=0
for(const manifest of ['learning-data-sources','country-context-sources']){
  assert.equal(fs.readFileSync('public/data/'+manifest+'.json','utf8'),fs.readFileSync('data/research/'+manifest+'.json','utf8'),manifest+' copies diverge')
}
for(const source of learningSources.sources){
  assert(source.version && source.license && source.processing,source.id+' provenance')
  for(const output of source.outputs||[]){
    const buffer=fs.readFileSync(output.path)
    assert.equal(createHash('sha256').update(buffer).digest('hex'),output.sha256,output.path)
    learningHashes++
  }
}
for(const artifact of contextSources.artifacts){
  assert.equal(createHash('sha256').update(fs.readFileSync('public'+artifact.path)).digest('hex'),artifact.sha256,artifact.path)
  learningHashes++
}
assert.deepEqual(read('data/research/country-context-validation.json').artifacts,contextSources.artifacts,'WDI validation covers the published tables')
const wdi=read('public/data/learning-country-indicators.json')
const wdiRows=new Map(wdi.countries.map(row=>[row.countryId,row]))
assert.equal(wdi.year,2024)
assert.equal(wdiRows.size,wdi.countries.length,'WDI map units are unique')
assert.equal(new Set(wdi.countries.map(row=>row.iso3)).size,wdiRows.size,'WDI reporting units are unique')
for(const [id,iso3,population,urbanPercent] of [
  ['country-sds','SSD',11943408,21.3768190444906],
  ['country-psx','PSE',5289152,87.1196014117004],
  ['country-kos','XKX',1594353,50.3214443938994],
]){
  const row=wdiRows.get(id)
  assert.deepEqual([row.iso3,row.year,row.population,row.urbanPercent],[iso3,2024,population,urbanPercent],id+' WDI reporting unit and values')
}
assert(wdi.scopeNotes['country-psx'].includes('West Bank and Gaza'))
for(const id of ['country-ggy','country-jey']){
  assert(!wdiRows.has(id)&&wdi.scopeNotes[id].includes('海峡群岛'),id+' combined statistic stays unassigned')
}
assert.equal(contextSources.coverage.mapUnits,read('public/data/countries.geojson').features.length)
assert.equal(contextSources.coverage.indicators,wdiRows.size)
for(const field of ['population','urbanPercent'])assert.equal(contextSources.coverage[field],wdi.countries.filter(row=>row[field]!=null).length)
const population=read('public/data/learning-population.json')
assert.equal(population.values.length,population.height)
assert(population.values.every(row=>row.length===population.width))
const densityValues=population.values.flat()
assert.equal(population.resolutionDegrees,.5)
assert.equal(population.year,2020)
assert(densityValues.some(v=>v===null)&&densityValues.some(v=>v===0))
assert(densityValues.every(v=>v===null||Number.isFinite(v)&&v>=0))
const populationVectorsPath='data/research/learning-population.geojson.gz'
assert(!fs.existsSync('public/data/learning-population.geojson'),'Validation-only population vectors must not be published')
const populationDecoded=gunzipSync(fs.readFileSync(populationVectorsPath))
const populationVectors=JSON.parse(populationDecoded)
const populationOutput=learningSources.sources.find(s=>s.id==='ghs-pop-2020').outputs.find(o=>o.path===populationVectorsPath)
assert(populationOutput?.published===false,'Population vectors must be marked as unpublished in both manifests')
const populationIds=new Set()
for(const feature of populationVectors.features){
  const {id,row,col,density}=feature.properties
  assert(Number.isInteger(row)&&row>=0&&row<population.height&&Number.isInteger(col)&&col>=0&&col<population.width)
  assert.equal(id,`pop-r${row}-c${col}`);assert(!populationIds.has(id));populationIds.add(id)
  assert.equal(density,population.values[row][col],id+' vector/grid density')
  const west=population.west+col*population.resolutionDegrees,north=population.north-row*population.resolutionDegrees,step=population.resolutionDegrees
  assert.equal(feature.geometry.type,'Polygon')
  assert.deepEqual(feature.geometry.coordinates,[[[west,north],[west+step,north],[west+step,north-step],[west,north-step],[west,north]]],id+' real grid-cell footprint')
}
assert.equal(populationVectors.features.length,densityValues.filter(v=>v!==null).length)
const populationValidation=read('data/research/learning-independent-validation.json')['learning-population.geojson']
assert.equal(populationValidation.path,populationVectorsPath)
assert.equal(populationValidation.sha256,populationOutput.sha256)
assert.equal(populationValidation.features,populationVectors.features.length)
assert.equal(createHash('sha256').update(populationDecoded).digest('hex'),populationValidation.decodedSha256)
const monthly=read('public/data/learning-climate.json')
const monthlySource=learningSources.sources.find(source=>source.id===monthly.sourceId)
assert.equal(monthly.places.length,monthlySource.coverage.places)
const siteFile='scripts/monthly-climate-sites.json',sites=read(siteFile)
assert.equal(monthlySource.siteSelection.path,siteFile)
assert.equal(monthlySource.siteSelection.sha256,createHash('sha256').update(fs.readFileSync(siteFile)).digest('hex'))
const cityPoints=new Map(read('public/data/auxiliary-cities.geojson').features.map(({properties:p})=>[p.id,p]))
const citySamples=new Map(monthly.places.filter(p=>p.sourceCityId).map(p=>[p.sourceCityId,p]))
const sampleReport=read('data/research/learning-validation.json').checks[monthly.sourceId]
const sampleGrid=read('public/data/climate-grid.json')
assert.equal(citySamples.size,221+Object.keys(sites.fieldCities).length,'independent monthly sites, including research stations')
assert.equal([...citySamples.values()].filter(p=>p.inChina).length,36,'34 Chinese provincial centres, Genhe and Sanya')
for(const [id,cityId] of Object.entries(sites.fieldCities)){
  const card=knowledge.find(row=>row.id===id)
  const sample=citySamples.get(cityId)
  assert.equal(card?.cityId,cityId,id+' exact city link')
  assert.deepEqual(sample?.coordinates,card.coordinates,id+' exact climate site')
  assert.equal(sample.sampling,'containing grid cell')
}
assert.equal(monthlySource.coverage.citySites,citySamples.size)
assert.equal(sites.referenceCardIds.length,155,'curated reference points with local monthly series')
assert.deepEqual(sampleReport.incompleteCardIds,sites.incompleteCardIds)
assert.deepEqual(monthly.unavailablePointIds,[...sampleReport.capitalSitesWithoutCell,
  ...sites.incompleteCardIds.map(id=>knowledge.find(k=>k.id===id)?.cityId??id)])
for(const id of monthly.unavailablePointIds)assert(!monthly.places.some(p=>p.sourceCityId===id||p.referenceCardId===id))
assert.equal(monthlySource.coverage.cardSites,sites.referenceCardIds.length)
assert.deepEqual(monthly.places.filter(p=>p.referenceCardId).map(p=>p.referenceCardId),sites.referenceCardIds)
assert.equal(monthly.places.length,citySamples.size+sites.referenceCardIds.length)
const capitalPoints=[...cityPoints.values()].filter(city=>city.capital)
assert.deepEqual(capitalPoints.filter(p=>!citySamples.has(p.id)).map(p=>p.id).sort(),sampleReport.capitalSitesWithoutCell)
assert.equal(capitalPoints.filter(p=>citySamples.has(p.id)).length,169)
assert.equal(monthlySource.coverage.capitalSites,169)
assert.deepEqual(new Set([...citySamples.values()].map(p=>p.climateValue)),new Set(legend.filter(c=>c.presentAtResolution).map(c=>c.value)))
assert.deepEqual(monthly.places.filter(p=>p.sampling!=='containing grid cell').map(p=>p.id),
  ['climate-place-cape-town','climate-place-lima','climate-place-city-ne-1159149085'],'no further sampling across coastal gaps')
for(const [pid,name,lon,lat,cityId] of sites.existingNamedSites){
  const p=citySamples.get(cityId)
  assert.deepEqual([p.id,p.name,...p.coordinates],['climate-place-'+pid,name,lon,lat],'existing monthly site '+pid)
}
for(const [code,cityId] of Object.entries(sites.climateExamples)){
  assert.equal(citySamples.get(cityId)?.climateValue,legend.find(c=>c.code===code).value,code+' grid example')
}
for(const id of ['northeast-china-plain','north-china-plain','yangtze-middle-lower-plain','guilin-karst']){
  const card=knowledge.find(row=>row.id===id),place=monthly.places.find(row=>row.referenceCardId===id)
  assert.deepEqual(place?.coordinates,card.coordinates,id+' monthly series uses the actual reference point')
  assert.equal(place.sampling,'containing grid cell')
  assert(place.sampleDistanceKm<40&&place.sampleCoordinates.every((v,i)=>Math.abs(v-card.coordinates[i])<=.25),id+' containing 0.5-degree grid cell')
}
assert.equal(monthly.resolutionDegrees,.5)
assert.equal(monthly.period,'1991–2020')
assert.equal(new Set(monthly.places.map(p=>p.id)).size,monthly.places.length)
for(const p of monthly.places){
  const [lon,lat]=p.sampleCoordinates
  const row=(89.75-lat)*2,col=(lon+179.75)*2
  assert(Number.isInteger(row)&&Number.isInteger(col)&&row>=0&&row<360&&col>=0&&col<720,p.id+' valid 0.5° cell centre')
  assert.equal(p.climateValue,sampleGrid.data[row*720+col],p.id+' matches published climate grid')
  assert(p.sampleDistanceKm>=0&&p.sampleDistanceKm<40,p.id+' local climate reference')
  if(p.sourceCityId){
    const city=cityPoints.get(p.sourceCityId)
    assert(city&&!p.referenceCardId,p.id+' unique sample source')
    if(p.id==='climate-place-'+p.sourceCityId){
      assert.deepEqual(p.coordinates,city.center,p.id+' uses city point')
      assert.equal(p.name,city.name)
    }
  }
  if(p.sampling==='containing grid cell'){
    assert.equal(col,Math.floor((p.coordinates[0]+180)*2),p.id+' column')
    assert.equal(row,Math.floor((90-p.coordinates[1])*2),p.id+' row')
  }
  for(const spread of [p.temperatureStd,p.precipitationStd]){
    assert(spread.length===12&&spread.every(v=>Number.isFinite(v)&&v>=0),p.id+' monthly ensemble spread')
  }
  if(p.referenceCardId){
    const card=knowledge.find(k=>k.id===p.referenceCardId)
    assert.equal(!!p.waterReference,['rivers','lakes'].includes(card.category))
    assert.deepEqual(p.coordinates,card?.coordinates)
    assert.equal(p.sampling,'containing grid cell')
    assert(p.sampleCoordinates.every((v,i)=>Math.abs(v-p.coordinates[i])<=.25))
  }
  assert.equal(p.temperature.length,12);assert.equal(p.precipitation.length,12)
  assert(p.temperature.every(Number.isFinite)&&p.precipitation.every(v=>Number.isFinite(v)&&v>=0))
  assert(Array.isArray(p.sampleCoordinates)&&typeof p.sampling==='string')
}
const human=read('public/data/learning-human.json')
assert.equal(human.religion.countries.length,228)
for(const country of human.religion.countries){
  assert(country.countryId&&['population','affiliated','practicing','mixed','citizens','age-limited'].includes(country.scope))
  assert(Object.values(country.shares).every(v=>v===null||Number.isFinite(v)&&v>=0&&v<=100))
}
const notes=read('src/data/climate-notes.json')
assert.equal(notes.length,30)
assert.deepEqual(new Set(notes.map(n=>n.code)),new Set(legend.map(n=>n.code)))
for(const n of notes)for(const field of ['description','seasons','landscape'])assert(n[field]?.length>40,n.code+' '+field)
for(const topic of read('src/data/topics.json')){
  assert(topic.stops.length>1)
  assert(['regions','landforms','water','climate','people','resources','earth'].includes(topic.group),topic.id+' group')
  assert(['collection','distribution','connections'].includes(topic.kind),topic.id+' kind')
  assert(topic.overlay===null||['climate','population','religion','language'].includes(topic.overlay),topic.id+' exclusive overlay')
  assert(topic.layers.every(layer=>!['climate','population','religion','language'].includes(layer)),topic.id+' overlay must use single selection')
  // Two focused explanations plus the summary/visual comparison replace three repetitive paragraphs.
  assert(topic.sections.length>=2&&topic.sections.every(section=>section.title&&section.body.length>=40)&&topic.sources.length&&topic.geometryNote,topic.id+' authored explanation')
  for(const id of topic.stops)assert(cardIds.has(id),topic.id+' missing '+id)
  assert(topic.modules?.length,topic.id+' explicit learning modules')
  const members=topic.modules.flatMap(module=>{
    assert(module.id&&module.title&&module.description&&module.stops.length,topic.id+' complete module')
    assert(module.description.length>=40&&(!module.detail||(module.detail.length>=20&&module.detail!==module.description)),topic.id+' substantive module with optional nonrepeating detail')
    assert(!module.description.includes('先定位各个对象'),topic.id+' placeholder module introduction')
    return module.stops
  })
  for(const module of topic.modules)assert.equal(new Set(module.stops).size,module.stops.length,topic.id+' duplicate member inside module')
  assert.deepEqual(new Set(members),new Set(topic.stops),topic.id+' all members reachable in modules')
  assert.equal(new Set(topic.modules.map(module=>module.id)).size,topic.modules.length,topic.id+' duplicate module id')
  for(const visual of topic.visuals||[]){
    assert(visual.title,topic.id+' visual title')
    if(visual.kind==='bars'){
      assert(visual.unit&&visual.note&&visual.sources.length,topic.id+' chart provenance')
      assert(visual.rows.every(row=>Number.isFinite(row.value)&&row.value>=0&&row.label&&(!row.place||cardIds.has(row.place))),topic.id+' chart rows')
    }else if(visual.kind==='comparison')assert(visual.columns.length>=2&&visual.rows.every(row=>row.length===visual.columns.length&&row.every(Boolean)),topic.id+' comparison dimensions')
    else assert(visual.kind==='plates'&&visual.note,topic.id+' process diagram')
  }
}
const elevation=read('public/elevation/source.json')
let elevationHashes=0
for(const region of elevation.regions){
  for(const tile of region.tiles){
    assert.equal(createHash('sha256').update(fs.readFileSync('public/elevation/'+tile.path)).digest('hex'),tile.sha256,tile.path);elevationHashes++
  }
  assert.equal(createHash('sha256').update(fs.readFileSync('public/elevation/'+region.grid.path)).digest('hex'),region.grid.sha256,region.grid.path);elevationHashes++
}
assert.equal(elevationHashes,87)
console.log('Verified '+learningHashes+' learning artifact hashes, '+monthly.places.length+' monthly series, 228 religion records, 30 detailed climate notes and '+elevationHashes+' elevation artifacts.')

const content=read('public/data/content-sources.json')
const snow=read('public'+content.seasonSnowSourceManifest)
assert.deepEqual(snow.months.map(m=>m.month),Array.from({length:12},(_,i)=>i+1))
assert.equal(new Set(snow.months.map(m=>m.sha256)).size,12)
assert.equal(snow.version,'MOD10CM.061')
assert.equal(createHash('sha256').update(fs.readFileSync(snow.basemap.path)).digest('hex'),snow.basemap.sha256)
for(const month of snow.months){
  const image=fs.readFileSync('public/'+month.path)
  assert.equal(image.readUInt32BE(16),1440)
  assert.equal(image.readUInt32BE(20),720)
  assert.equal(createHash('sha256').update(image).digest('hex'),month.sha256,month.path)
}

assert.equal(content.contentCount,knowledge.length)
assert.equal(content.climateNoteCount,notes.length)
assert.equal(content.topicCount,read('src/data/topics.json').length)
const sourceUrls=new Set(content.sources.map(s=>s.url))
assert.equal(sourceUrls.size,content.sourceCount)
for(const source of content.sources.filter(source=>source.review)){
  for(const field of ['accessedAt','version','license','processing'])assert(source.review[field],source.url+' review '+field)
  assert(source.review.claims?.length,source.url+' reviewed claims')
}
for(const card of knowledge)for(const source of card.sources)assert(sourceUrls.has(source.url),card.id+' missing source manifest URL')
for(const note of notes)for(const source of note.sources)assert(sourceUrls.has(source.url),note.code+' missing source manifest URL')
for(const topic of read('src/data/topics.json'))for(const source of topic.sources)assert(sourceUrls.has(source.url),topic.id+' missing source manifest URL')
const coverage=read('data/research/curriculum-coverage.json')
assert.equal(coverage.contentCount,knowledge.length)
for(const topic of coverage.coverage){
  for(const id of topic.cardIds)assert(cardIds.has(id),topic.id+' coverage card '+id)
  for(const id of topic.topicIds)assert(read('src/data/topics.json').some(t=>t.id===id),topic.id+' coverage topic '+id)
  assert(['selected','partial','future'].includes(topic.status))
}
console.log('Verified '+sourceUrls.size+' unique content sources and '+coverage.coverage.length+' curriculum coverage records with explicit remaining gaps.')

const onlineSources=read('public/data/online-map-sources.json')
assert.equal(content.onlineMapSourceManifest,'/data/online-map-sources.json')
assert.equal(fs.readFileSync('public/data/online-map-sources.json','utf8'),fs.readFileSync('data/research/online-map-sources.json','utf8'),'Online source manifest copies diverge')
assert(onlineSources.versionPolicy && onlineSources.validation.method && onlineSources.validation.limitations)
const onlineCode=fs.readFileSync('src/lib/online-map.ts','utf8')
assert.deepEqual(onlineSources.services.map(s=>s.id),['openfreemap-detail','mapterhorn-terrain'])
for(const source of onlineSources.services){
  assert(source.version && source.license && source.processing && source.quality,source.id+' provenance')
  for(const key of ['metadataUrl','documentationUrl','attributionUrl'])assert(/^https:\/\//.test(source[key]),source.id+' '+key)
  assert(onlineCode.includes(source.metadataUrl),source.id+' runtime endpoint diverges')
}
assert.equal(onlineSources.services[0].maximumSourceZoom,14)
assert.equal(onlineSources.services[1].encoding,'terrarium')
assert.equal(onlineSources.services[1].tileSize,512)
assert.equal(onlineSources.services[1].maximumSourceZoom,12)
assert.equal(onlineSources.services[1].exaggeration,1)
assert.equal(onlineSources.validation.packageLimitBytes,100_000_000)
console.log('Verified 2 optional online map sources with matching public/research provenance manifests.')

const auxiliary=read('public/data/auxiliary-sources.json')
assert.equal(content.auxiliarySourceManifest,'/data/auxiliary-sources.json')
assert.equal(fs.readFileSync('public/data/auxiliary-sources.json','utf8'),fs.readFileSync('data/research/auxiliary-sources.json','utf8'))
assert(auxiliary.versionPolicy&&auxiliary.validation.method&&auxiliary.validation.limitations)
assert(!auxiliary.sources.some(source=>source.id==='hydrobasins-l3'),'Legacy HydroBASINS source must not be bundled')
const basinSource=auxiliary.sources.find(source=>source.id==='basinatlas-l3')
assert(basinSource&&basinSource.license==='CC BY 4.0'&&basinSource.licenseUrl==='https://creativecommons.org/licenses/by/4.0/','BasinATLAS original licence')
assert.deepEqual(basinSource.selectedFields,['HYBAS_ID','PFAF_ID','NEXT_DOWN','SUB_AREA','ENDO'])
assert.equal(content.basinDataSource.id,basinSource.id)
assert.equal(content.basinDataSource.dataset,basinSource.version.split(';')[0])
assert.equal(content.basinDataSource.doi,basinSource.doi)
assert.equal(content.basinDataSource.license,basinSource.license)
const basinLock=read('scripts/basin-atlas-inputs.lock.json')
assert.deepEqual(basinSource.archive,basinLock.archive,'BasinATLAS pinned official archive')
assert.deepEqual(basinSource.licenseReview,basinLock.licenseReview,'BasinATLAS reviewed licence evidence')
assert.equal(basinSource.inputs.length,4)
for(const input of basinSource.inputs)assert(basinLock.members.some(member=>member.path===input.path&&member.sha256===input.sha256&&member.crc32===input.crc32),'BasinATLAS fixed member')
const auxiliaryIds=new Set()
for(const source of auxiliary.sources){
  assert(source.version&&source.license&&source.processing&&source.documentationUrl,source.id+' provenance')
  assert(source.inputs.length&&source.inputs.every(input=>/^[a-f0-9]{64}$/.test(input.sha256)&&input.path.startsWith('data/raw/')),source.id+' fixed input hashes')
  for(const output of source.outputs){
    const path='public'+output.path,buffer=fs.readFileSync(path)
    assert.equal(createHash('sha256').update(buffer).digest('hex'),output.sha256,path)
    const raw=output.encoding==='gzip'?gunzipSync(buffer):buffer
    if(source.id==='basinatlas-l3'){
      assert.equal(output.path,'/data/auxiliary-basins.geojson.gz')
      assert.equal(output.encoding,'gzip')
      assert.equal(raw.length,output.decodedBytes)
      assert.equal(createHash('sha256').update(raw).digest('hex'),output.decodedSha256)
    }
    const rows=JSON.parse(raw).features;assert.equal(rows.length,output.features)
    for(const feature of rows){
      assert(!auxiliaryIds.has(feature.properties.id));auxiliaryIds.add(feature.properties.id)
      assert(feature.geometry.coordinates.length&&feature.properties.sourceId===source.id)
      if(source.id==='natural-earth-cities')assert(feature.geometry.type==='Point'&&typeof feature.properties.capital==='boolean')
      if(source.id==='basinatlas-l3'){
        assert(feature.properties.level===3&&feature.properties.areaKm2>0&&/^basin-hybas-\d+$/.test(feature.properties.id))
        assert.deepEqual(Object.keys(feature.properties).sort(),['id','name','nameEn','kind','hybasId','pfafId','level','areaKm2','endorheic','nextDown','center','color','sourceId'].sort(),'Only reviewed basin fields and presentation properties may be published')
      }
      if(source.id==='usgs-plates')assert(['convergent','divergent','transform','other'].includes(feature.properties.boundaryType))
    }
  }
}
const introReview=read('public/data/topic-intro-review.json'),introTopics=read('src/data/topics.json')
assert.equal(fs.readFileSync('public/data/topic-intro-review.json','utf8'),fs.readFileSync('data/research/topic-intro-review.json','utf8'))
assert.equal(introReview.outputSha256,createHash('sha256').update(fs.readFileSync('src/data/topics.json')).digest('hex'))
assert.deepEqual(introReview.topics.map(entry=>entry.id),introTopics.map(topic=>topic.id))
for(const entry of introReview.topics)assert.deepEqual(entry.modulesReviewed,introTopics.find(t=>t.id===entry.id).modules.map(m=>m.id))
for(const card of knowledge)for(const observation of card.mapObservations||[]){
  const {center,zoom}=observation.camera
  assert(center.length===2 && center.every(Number.isFinite) && Math.abs(center[0])<=180 && Math.abs(center[1])<=85 && zoom>=0 && zoom<=11.5,card.id+' observation camera')
  if(observation.feature)assert(ids.has(observation.feature.id)||auxiliaryIds.has(observation.feature.id),card.id+' observation must link a published feature')
  assert(observation.sources.length && observation.sources.every(s=>sourceUrls.has(s.url)),card.id+' observation provenance')
}
console.log('Verified 3 versioned auxiliary layers, '+auxiliaryIds.size+' real features, and review coverage for '+introTopics.length+' themes / '+introTopics.reduce((n,t)=>n+t.modules.length,0)+' modules.')

const themeSources=read('public/data/theme-sources.json')
assert.equal(content.themeSourceManifest,'/data/theme-sources.json')
assert.equal(fs.readFileSync('public/data/theme-sources.json','utf8'),fs.readFileSync('data/research/theme-sources.json','utf8'),'Theme source manifests diverge')
assert(themeSources.version&&themeSources.license&&themeSources.processing&&themeSources.validation.method&&themeSources.validation.limitations)
const summits=read('public/data/theme-peaks.geojson').features
const expectedEntities=['Q513','Q43512','Q82019','Q168702','Q169986','Q170089','Q165440','Q170070','Q130736','Q16466024','Q187138','Q180996','Q186853','Q105124']
assert.deepEqual(themeSources.inputs.map(input=>input.entityId),expectedEntities)
assert.equal(summits.length,14)
for(const input of themeSources.inputs){
  assert(input.version&&input.license&&/^[a-f0-9]{64}$/.test(input.sha256)&&input.coordinatePrecisionDegrees>0,input.entityId+' versioned input')
  const feature=summits.find(feature=>feature.properties.id==='peak-wikidata-'+input.entityId.toLowerCase())
  assert(feature&&feature.geometry.type==='Point',input.entityId+' explicit reference point')
  const [lng,lat]=feature.geometry.coordinates
  assert(Number.isFinite(lng)&&Number.isFinite(lat)&&lng>=74&&lng<=89&&lat>=27&&lat<=37,input.entityId+' coordinates')
  const card=knowledge.find(card=>bindings[card.id]?.includes(feature.properties.id))
  assert(card&&card.coordinates.every((value,index)=>Math.abs(value-feature.geometry.coordinates[index])<.000001),input.entityId+' card agrees with bound point')
}
for(const output of themeSources.outputs)assert.equal(createHash('sha256').update(fs.readFileSync(output.path)).digest('hex'),output.sha256,output.path)
assert.deepEqual(bindings['yangtze-middle-lower-plain'],[])
console.log('Verified '+read('src/data/topics.json').length+' single-selection themes and 14 explicitly bound summit points with versioned source metadata and artifact hash.')

const languageAreaSources=read('public/data/language-area-sources.json')
assert.equal(fs.readFileSync('public/data/language-area-sources.json','utf8'),fs.readFileSync('data/research/language-area-sources.json','utf8'),'Language area source manifests diverge')
assert.equal(content.languageAreaSourceManifest,'/data/language-area-sources.json')
for(const artifact of languageAreaSources.artifacts){
  const buffer=fs.readFileSync('public'+artifact.path)
  assert.equal(createHash('sha256').update(buffer).digest('hex'),artifact.sha256,artifact.path)
}
const languageAreaMeta=read('public/data/language-areas-meta.json')
const areaRecord=languageAreaSources.artifacts.find(a=>'public'+a.path===areaPath)
assert.equal(areaRecord.encoding,'gzip')
assert.equal(createHash('sha256').update(areaBytes).digest('hex'),areaRecord.decodedSha256)
assert.equal(areaRecord.decodedSha256,languageAreaMeta.sha256)
assert.equal(areaBytes.length,areaRecord.decodedBytes)
assert.equal(areaBytes.length,languageAreaMeta.bytes)
const pointOutput=learningSources.sources.find(s=>s.id==='glottolog-5.3').outputs.find(o=>o.path===pointsPath)
const pointReview=read('data/research/learning-independent-validation.json')['learning-languages.geojson']
assert.equal(pointOutput.encoding,'gzip')
assert.equal(pointOutput.decodedBytes,pointsBytes.length)
assert.equal(pointOutput.decodedSha256,createHash('sha256').update(pointsBytes).digest('hex'))
for(const key of ['path','sha256','bytes','encoding','decodedBytes','decodedSha256'])assert.equal(pointOutput[key],pointReview[key])
const languagePoints=new Map(languageLayer.features.map(feature=>[feature.properties.glottocode,feature]))
assert.equal(pointReview.features,languagePoints.size)
assert.equal(languageLayer.features.length,languagePoints.size)
assert.equal(pointReview.uniqueIds&&pointReview.allGeometriesValid,true)
for(const [file,sha256] of Object.entries(read('data/research/language-area-validation.json').localJoinInputs)){
  assert.equal(createHash('sha256').update(fs.readFileSync('public/data/'+file)).digest('hex'),sha256,file+' exact language joins')
}
assert.equal(languageAreas.features.length,4033)
assert.equal(languageAreaMeta.languageCount,languageAreas.features.length)
assert.deepEqual(languageAreas.features.map(({properties:p})=>[p.glottocode,p.name,p.nameEn,p.familyId]),
  languageAreaMeta.languages.map(p=>[p.id,p.name,p.nameEn,p.familyId]),'area picker exactly matches published metadata')
assert.equal(languageAreaMeta.languageLevelOnly,true)
assert.equal(languageAreaMeta.fromReferencePoints,false)
assert.equal(languageAreaMeta.period,'2007')
const familyCounts=new Map(),areaIds=new Set()
for(const feature of languageAreas.features){
  const p=feature.properties,reference=languagePoints.get(p.glottocode)
  assert(['Polygon','MultiPolygon'].includes(feature.geometry.type),p.id+' language area geometry')
  assert(reference,p.id+' no exact Glottocode join')
  assert.equal(p.id,'language-area-'+p.glottocode)
  assert.equal(p.languageId,reference.properties.id)
  assert.equal(p.familyId,reference.properties.familyId)
  assert.deepEqual(p.center,reference.geometry.coordinates)
  assert.equal(p.centerSourceId,'glottolog-5.3')
  assert(!areaIds.has(p.id));areaIds.add(p.id)
  familyCounts.set(p.familyId,(familyCounts.get(p.familyId)||0)+1)
}
assert.equal(languageAreaMeta.familyCount,familyCounts.size)
for(const family of languageAreaMeta.families)assert.equal(family.count,familyCounts.get(family.id),family.id+' area family count')
for(const path of ['data/research/language-area-validation.json','data/research/language-area-independent-validation.json'])assert.equal(read(path).valid,true,path)
assert.equal(read('data/research/language-area-independent-validation.json').sha256,languageAreaMeta.sha256)
assert(languageAreaMeta.note.includes('2007')&&languageAreaMeta.note.includes('重叠')&&languageAreaMeta.note.includes('空白'))
console.log(`Verified ${languageAreas.features.length} language areas, ${familyCounts.size} families, exact point joins, versioned hashes and independent geometry validation.`)

const languageOverview=read('public/data/language-overview.json'),overviewSources=read('public/data/language-overview-sources.json')
assert.deepEqual(overviewSources,read('data/research/language-overview-sources.json'))
assert.equal(content.languageOverviewSourceManifest,'/data/language-overview-sources.json')
for(const artifact of overviewSources.artifacts)assert.equal(createHash('sha256').update(fs.readFileSync('public'+artifact.path)).digest('hex'),artifact.sha256)
for(const input of overviewSources.localInputs)assert.equal(createHash('sha256').update(fs.readFileSync(input.path)).digest('hex'),input.sha256)
const overviewCategories=new Map(languageOverview.categories.map(category=>[category.id,category]))
const overviewCountryIds=new Set(read('public/data/countries.geojson').features.map(feature=>feature.properties.id))
assert.equal(new Set(languageOverview.countries.map(country=>country.countryId)).size,overviewCountryIds.size)
for(const country of languageOverview.countries){
  assert(overviewCountryIds.has(country.countryId))
  if(!country.displayId){assert.equal(country.selectionBasis,'missing');continue}
  assert(overviewCategories.has(country.displayId))
  const official=country.languages.filter(language=>['official','de_facto_official'].includes(language.status))
  const candidates=official.length?official:country.languages
  const highest=Math.max(...candidates.map(language=>language.populationPercent))
  assert(candidates.some(language=>language.displayId===country.displayId&&language.populationPercent===highest))
}
for(const category of languageOverview.categories)for(const code of category.members)assert(languagePoints.has(code),code+' exact overview join')
assert.equal(languageOverview.countries.find(country=>country.countryId==='country-chn').displayId,'group:zh')
for(const code of ['mand1415','yuec1235','hain1238','minn1241'])assert(overviewCategories.get('group:zh').members.includes(code))
for(const code of ['hlai1239','tibe1272','uigh1240'])assert(!overviewCategories.get('group:zh').members.includes(code))
assert(fs.readFileSync('public/licenses/Unicode-3.0.txt','utf8').includes('UNICODE LICENSE V3'))
console.log(`Verified CLDR country overview: ${languageOverview.countries.filter(country=>country.displayId).length} mapped countries, exact language groups, provenance and license.`)

// Full reading is a separate, lazy-loaded artifact for every catalogue topic.
const readingSources=read('data/research/reading-sources.json'),media=read('src/data/reading-media.json'),readingTopics=read('src/data/topics.json')
assert.deepEqual(readingSources,read('public/data/reading-sources.json'),'reading provenance copies')
assert.equal(content.readingSourceManifest,'/data/reading-sources.json')
assert.equal(readingSources.topicCount,readingTopics.length)
assert.equal(new Set(media.map(m=>m.id)).size,media.length)
// The reading build can update feature bindings after the maps were read.
// Validate the recipe against the final files, including the generated IDs.
const provinceMaps=provinceReadingMaps()
assert.equal(provinceMaps.length,34)
for(const figure of provinceMaps)assert.deepEqual(media.find(m=>m.id===figure.id),figure,figure.id+' published map inputs')
const mediaIds=new Set(media.map(m=>m.id)),topicIds=new Set(readingTopics.map(t=>t.id))
const observations=read('data/reading/earth-observations.json')
for(const frame of observations){
  assert.deepEqual(media.find(item=>item.id===frame.id),frame,frame.id+' observation metadata')
  assert(/^https:\/\/assets\.science\.nasa\.gov\//.test(frame.originalUrl)&&/^[a-f0-9]{64}$/.test(frame.originalSha256),frame.id+' NASA original and input checksum')
  assert(frame.placeIds.every(id=>cardIds.has(id)),frame.id+' known map destinations')
  if(!frame.comparison)continue
  const other=observations.find(item=>item.id===frame.comparison.otherId)
  assert(other&&other.observedAt>frame.observedAt&&other.sourceUrl===frame.sourceUrl,frame.id+' chronological observation pair')
  assert.deepEqual([frame.width,frame.height],[other.width,other.height],frame.id+' same display dimensions')
  assert.equal(new Set(frame.comparison.labels).size,2,frame.id+' distinct dates')
}
for(const {svg,...info} of fieldMaps()){
  assert.deepEqual(info,media.find(m=>m.id===info.id),info.id+' data map metadata')
  assert.equal(fs.readFileSync('public/'+info.path,'utf8'),svg,info.id+' data map must match its locked layers')
  assert(info.rawInputs.every(i=>i.path.startsWith('data/raw/')&&/^[a-f0-9]{64}$/.test(i.sha256)))
  if(info.comparison){
    const peer=media.find(m=>m.id===info.comparison.otherId)
    assert.equal(peer.kind,'map')
    assert.deepEqual([peer.width,peer.height,peer.placeIds],[info.width,info.height,info.placeIds])
    assert.equal(new Set(info.comparison.labels).size,2)
  }
}
const studyMedia=new Set(fieldStudies.flatMap(e=>e.article.sections.flatMap(s=>s.mediaIds||[])))
for(const photo of read('data/reading/field-studies/photographs.json')){
  if(!studyMedia.has(photo.id))continue
  assert.deepEqual(photo,media.find(m=>m.id===photo.id),photo.id+' photo metadata')
  assert(photo.placeIds.every(id=>cardIds.has(id)))
  assert(photo.processing&&photo.originalUrl.startsWith('https://')&&/^[a-f0-9]{64}$/.test(photo.originalSha256))
  if(photo.path.endsWith('.jpg'))assert.equal(createHash('sha256').update(fs.readFileSync('public/'+photo.path)).digest('hex'),photo.originalSha256)
}
const illustrations=read('data/reading/ai-illustrations.json')
for(const item of media){
  assert(['photo','diagram','map','illustration'].includes(item.kind),item.id+' known media kind')
  assert(item.path.startsWith('media/reading/')&&!item.path.includes('..'),item.id+' local asset path')
  assert(item.alt&&item.caption&&item.author&&item.license&&/^https?:\/\//.test(item.licenseUrl),item.id+' attribution and accessible description')
  assert(/^https:\/\//.test(item.sourceUrl)&&item.width>0&&item.height>0,item.id+' source and dimensions')
  const buffer=fs.readFileSync('public/'+item.path)
  if(item.kind==='diagram'||item.kind==='map'){
    const svg=buffer.toString()
    assert(svg.includes('<title'),item.id+' accessible SVG title')
    if(item.kind==='diagram')assert(svg.includes('概念示意'),item.id+' schematic labelled')
    else {
      assert(item.sourceUrls?.length&&item.processing&&item.featureIds?.length,item.id+' real map inputs and processing')
      if(item.id.startsWith('language-')){
        const inputs=item.id==='language-world-areas'?languageAreas:languageLayer
        const ids=new Set(inputs.features.map(f=>f.properties.glottocode))
        assert(item.featureIds.every(id=>ids.has(id)),item.id+' only known language features')
      }else{
        assert(item.inputs?.length&&item.inputVersions?.length,item.id+' versioned map inputs')
        const mapFeatures=new Set()
        for(const input of item.inputs){
          assert.equal(createHash('sha256').update(fs.readFileSync(input.path)).digest('hex'),input.sha256,item.id+' input hash '+input.path)
          if(input.path.endsWith('.geojson')){
            const dataset=read(input.path),valid=new Set(dataset.features.map(feature=>feature.properties.id))
            for(const id of input.featureIds||[]){assert(valid.has(id),item.id+' explicit input feature '+id);mapFeatures.add(id)}
          }
        }
        assert(item.featureIds.every(id=>mapFeatures.has(id)),item.id+' mapped features belong to declared data')
        assert(item.placeIds?.every(id=>cardIds.has(id)),item.id+' known geography labels')
      }
    }
    assert(!/<script|<foreignObject|href="https?:/i.test(svg),item.id+' static, self-contained SVG')
  }else {
    if(item.path.endsWith('.webp')){assert.equal(buffer.subarray(0,4).toString(),'RIFF',item.id+' WebP RIFF header');assert.equal(buffer.subarray(8,12).toString(),'WEBP',item.id+' WebP format')}
    else assert.equal(buffer.subarray(0,2).toString('hex'),'ffd8',item.id+' valid JPEG signature')
    if(item.kind==='illustration'){
      const authored=illustrations.figures.find(figure=>figure.id===item.id)
      assert(authored?.generation.prompt&&authored.generation.generatedAt&&authored.generation.tool,item.id+' generation provenance')
      const {generation,...expected}=authored
      assert.deepEqual(item,expected,item.id+' authored illustration metadata')
      assert(item.processing&&item.sourceUrls?.includes(item.sourceUrl)&&item.caption.includes('示')&&item.author.includes('AI'),item.id+' sourced and disclosed illustration')
      assert(Array.isArray(item.placeIds)&&item.placeIds.every(id=>cardIds.has(id)),item.id+' only explicitly linked exploration places')
    }
  }
}
assert.equal(readingTopics.length,29+fieldStudies.length,'core topics plus local field studies')
assert.deepEqual(readingSources.fieldStudies,fieldReview,'field study version, processing and citations')
for(const {article,places} of fieldStudies){
  assert(readingTopics.some(t=>t.id===article.id))
  for(const place of places)assert.deepEqual(bindings[place.id],place.featureIds,place.id+' exact geometry binding')
}
assert(readingTopics.some(t=>t.id==='beijing-water'))
assert.deepEqual(bindings['danjiangkou-reservoir'],['lake-1159125505'])
assert.deepEqual(bindings['guanting-reservoir'],['lake-1159125653'])
assert.deepEqual(bindings['miyun-reservoir'],[],'Miyun only has an independently identified reference point')
assert.deepEqual(knowledge.find(c=>c.id==='miyun-reservoir').coordinates,[116.89642,40.50993])
const revisedLandforms=read('data/reading/landform-articles.json')
const revisedGuides=read('data/reading/landform-map-guides.json')
const revisedWorldGeography=read('data/reading/world-geography-articles.json')
const worldGuides=read('data/reading/world-geography-map-guides.json')
const worldSourceReview=read('data/reading/world-geography-sources.json')
for(const [topicId,inputKey] of [['world-continents','continents'],['world-oceans','oceans']]){
  const article=revisedWorldGeography.find(article=>article.id===topicId)
  const chart=article.sections.flatMap(section=>section.visuals||[]).find(visual=>visual.kind==='bars')
  const input=worldSourceReview.areaInputs[inputKey]
  assert.equal(chart.unit,'万平方千米',topicId+' comparable area units')
  assert.deepEqual(chart.rows.map(row=>({id:row.place,areaKm2:Math.round(row.value*10000)})),input.values,topicId+' chart matches the recorded area input')
  assert(chart.sources.some(source=>source.url===input.sourceUrl),topicId+' original area source retained')
}
assert.equal(worldSourceReview.areaInputs.oceans.southernBoundary,'60°S','ocean area convention matches IHO reference')
assert.deepEqual(readingSources.worldGeographyRevision,worldSourceReview,'world geography review preserved')
const redirects=read('src/data/topic-redirects.json')
for(const entry of Object.values(redirects))for(const route of [entry,...Object.values(entry.chapters)]){
  const destination=read(`public/reading/topics/${route.topicId}.json`)
  assert(['introduction','questions'].includes(route.sectionId)||destination.sections.some(s=>s.id===route.sectionId),'valid legacy chapter destination')
}
const editorialIds=readingTopics.map(t=>t.id)
assert.equal(fs.readdirSync('data/reading/edited-topics').length,32,'previous editorial sources retained as provenance')
assert.deepEqual(new Set(readingSources.editorialRevision.topicIds),new Set(editorialIds),'editorial review covers the remaining catalogue')
assert.deepEqual(new Set(fs.readdirSync('public/reading/topics')),new Set(readingTopics.map(t=>t.id+'.json')),'no retired public articles')
for(const input of readingSources.inputs)assert.equal(createHash('sha256').update(fs.readFileSync(input.path)).digest('hex'),input.sha256,input.path+' authored input hash')
for(const topic of readingTopics){
  assert(topic.reading&&mediaIds.has(topic.reading.coverId),topic.id+' real cover asset')
  for(const id of topic.reading.relatedTopicIds)assert(topicIds.has(id)&&id!==topic.id,topic.id+' related article')
  const {sectionSources={},...article}=read(`public/reading/topics/${topic.id}.json`)
  const citations=readingSources.supplementalSources.topics[topic.id]??[]
  const numbered=Object.entries(sectionSources).flatMap(([section,numbers])=>{
    assert(article.sections.some(s=>s.id===section)&&numbers.length,topic.id+' valid chapter citations')
    return numbers.map(n=>{
      assert(Number.isInteger(n)&&n>=1&&n<=article.sources.length,topic.id+' citation number')
      return section+' '+article.sources[n-1].url
    })
  })
  assert.deepEqual(numbered.sort(),citations.flatMap(s=>s.sections.map(id=>id+' '+s.url)).sort(),topic.id+' published section citations')
  assert.deepEqual(article,[chinaSeasArticle,...fieldStudies.map(e=>e.article),...revisedWorldGeography].find(a=>a.id===topic.id)||revisedLandforms.find(a=>a.id===topic.id)||read(`data/reading/edited-topics/${topic.id}.json`),topic.id+' authored prose survives generation')
  assert.equal(article.id,topic.id);assert.equal(article.title,topic.title)
  assert(topic.mapGuide,topic.id+' map guide')
  assert(topic.mapGuide.sections.length>=3&&topic.mapGuide.sections.length<=4,topic.id+' concise guide structure')
  const guideSize=topic.mapGuide.sections.reduce((n,s)=>n+s.body.length,0)
  assert(guideSize>=160&&guideSize<=400,topic.id+' substantive but bounded map guide')
  for(const section of topic.mapGuide.sections){
    const original=article.sections.find(s=>s.id===section.sectionId)
    assert(original,topic.id+' traceable guide excerpt')
    const authored=(fieldStudies.find(e=>e.article.id===topic.id)?.guide||(topic.id==='china-near-seas'?chinaSeasGuide:null)||worldGuides[topic.id]||revisedGuides[topic.id]||read('data/reading/map-essays.json')[topic.id]).sections.find(s=>s.sectionId===section.sectionId)
    assert.deepEqual(section,authored,topic.id+' authored short essay preserved')
  }
  assert.equal(topic.mapGuide.cases.length,3,topic.id+' three observation entries')
  assert.equal(new Set(topic.mapGuide.cases.map(c=>c.id)).size,3,topic.id+' distinct observation entries')
  for(const item of topic.mapGuide.cases){
    assert(topic.stops.includes(item.id)&&cardIds.has(item.id),topic.id+' existing map entry '+item.id)
    assert(item.prompt.trim().length>=12,topic.id+' observation prompt')
  }
  assert(article.sections.length>=5&&article.questions.length,topic.id+' explanation chapters and case study')
  assert.equal(new Set(article.sections.map(s=>s.id)).size,article.sections.length,topic.id+' stable unique chapter IDs')
  assert(article.sections.reduce((n,s)=>n+s.paragraphs.join('').length,0)>=650,topic.id+' substantive reading')
  if(article.parts){
    assert.deepEqual(article.parts,topic.reading.parts,topic.id+' matching chapter index')
    for(const part of article.parts)assert(article.sections.some(s=>s.id===part.sectionId&&s.partId===part.id),topic.id+' reachable chapter group')
    for(const section of article.sections)assert(article.parts.some(part=>part.id===section.partId),topic.id+' valid chapter group')
  }
  assert.equal(new Set(article.sections.flatMap(s=>s.mediaIds||[])).size,article.sections.flatMap(s=>s.mediaIds||[]).length,topic.id+' no duplicate figures')
  assert(!article.sections[0].continuation && !article.parts?.some(part=>article.sections.find(s=>s.id===part.sectionId)?.continuation),topic.id+' chapter groups start at visible headings')
  const cases=new Set()
  for(const section of article.sections){
    if(section.mediaPlacement!==undefined)assert(section.mediaPlacement==='before-text'&&section.mediaIds?.length,topic.id+' valid opening figure placement')
    assert(/^[a-z][a-z0-9-]{0,79}$/.test(section.id)&&section.title&&section.paragraphs.every(p=>p.length>=20),topic.id+' valid chapter')
    for(const visual of section.visuals||[]){assert(visual.title);if(visual.kind==='comparison'){assert(visual.columns.length>=2&&visual.rows.length>=2);for(const row of visual.rows)assert.equal(row.length,visual.columns.length,topic.id+' complete comparison row')}else{assert.equal(visual.kind,'bars');assert(visual.unit&&visual.sources.length&&visual.rows.every(row=>Number.isFinite(row.value)&&row.value>=0));for(const source of visual.sources)assert(sourceUrls.has(source.url),topic.id+' sourced numeric chart')}}
    for(const id of section.mediaIds||[])assert(mediaIds.has(id),topic.id+' missing figure '+id)
    for(const [id,after] of Object.entries(section.mediaAfterParagraph||{}))assert(section.mediaIds.includes(id)&&Number.isInteger(after)&&after>=0&&after<section.paragraphs.length,topic.id+' valid inline figure position')
    for(const id of section.caseIds||[]){assert(cardIds.has(id),topic.id+' missing case '+id);cases.add(id)}
  }
  assert.deepEqual(cases,new Set(topic.stops),topic.id+' all map cases available from reading')
  for(const source of article.sources)assert(sourceUrls.has(source.url),topic.id+' missing article source')
}
for(const card of knowledge){
  assert(card.readingTopicIds?.length,card.id+' no route to full reading')
  for(const id of card.readingTopicIds)assert(topicIds.has(id),card.id+' dangling reading link')
  for(const id of card.mediaIds||[])assert(mediaIds.has(id),card.id+' missing image')
}
for(const note of notes){assert.equal(note.sections?.length,2,note.code+' curve and comparison explanation');assert(note.sections.every(s=>s.body.length>35),note.code+' substantive explanation')}
for(const output of readingSources.outputs)assert.equal(createHash('sha256').update(fs.readFileSync(output.path)).digest('hex'),output.sha256,output.path+' reading artifact hash')
console.log(`Verified ${readingTopics.length} full reading articles, ${media.length} attributed local figures, every case link, all reading routes and climate-note comparisons.`)

await import('./check-transport.mjs')

const traceSources=read('public/data/river-trace/sources.json')
assert.equal(content.riverTraceSourceManifest,'/data/river-trace/sources.json')
assert.equal(traceSources.license,'ODbL 1.0')
const traceFile='public/data/river-trace/'+traceSources.output
assert.equal(createHash('sha256').update(fs.readFileSync(traceFile)).digest('hex'),traceSources.sha256)
const riverTrace=read(traceFile).features
const stationPoints=new Map()
for(const reach of riverTrace){
  assert.equal(reach.geometry.type,'LineString')
  const line=reach.geometry.coordinates
  assert(line.length>2&&line.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=104&&x<=123&&y>27&&y<35))
  for(const [station,point] of [[reach.properties.from,line[0]],[reach.properties.to,line.at(-1)]]){
    if(stationPoints.has(station))assert.deepEqual(point,stationPoints.get(station),'shared river node at '+station)
    stationPoints.set(station,point)
  }
}
assert.deepEqual(riverTrace.map(reach=>[reach.properties.from,reach.properties.to]),[
  ['danjiangkou','xiangyang'],['xiangyang','wuhan'],['yichang','wuhan'],['wuhan','hukou'],['hukou','nanjing'],['nanjing','estuary'],
])
assert.deepEqual(stationPoints.get('wuhan'),[114.29454,30.56782])
assert.deepEqual(stationPoints.get('estuary'),[122.36847,30.9935])
console.log('Verified six directed river reaches, seven checkpoints and the shared Han–Yangtze confluence.')
