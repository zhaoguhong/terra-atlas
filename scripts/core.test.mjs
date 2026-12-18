import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
const bindings=read('src/data/feature-bindings.json')
const knowledge=read('src/data/knowledge.json')
const rivers=read('public/data/rivers.geojson').features
const lakes=read('public/data/lakes.geojson').features
import {createFeatureCardIndex,createSearchIndex,searchCatalog} from '../src/lib/search.ts'
import {coordinateMatches} from '../src/lib/exploration-search.ts'
test('country homonyms remain separate from river names in map and learning data',()=>{
  const countries=read('public/data/countries.geojson').features
  const gazetteer=read('public/data/gazetteer.json')
  const tables=[read('public/data/learning-human.json').religion.countries,read('public/data/learning-country-languages.json').countries,read('public/data/learning-country-indicators.json').countries]
  for(const [id,name,riverName] of [['country-jor','约旦','约旦河'],['country-ner','尼日尔','尼日尔河'],['country-sen','塞内加尔','塞内加尔河'],['country-cog','刚果共和国','刚果河']]){
    for(const p of [countries.find(f=>f.id===id)?.properties,gazetteer.find(p=>p.id===id)]){
      assert.equal(p?.name,name);assert(!p.aliases.includes(riverName))
    }
    for(const rows of tables)for(const row of rows.filter(r=>r.countryId===id))assert.equal(row.name,name)
  }
  for(const [id,name] of [['river-jordan','约旦河'],['river-niger','尼日尔河'],['river-congo-41','刚果河']])assert.equal(rivers.find(f=>f.id===id)?.properties.name,name)
})
test('coordinate search labels both valid axis orders and rejects unplottable coordinates',()=>{
  const coordinates=query=>coordinateMatches(query).map(hit=>hit.coordinate)
  assert.deepEqual(coordinates('30.57，104.06'),[[104.06,30.57]])
  assert.deepEqual(coordinates('-12.5 48'),[[-12.5,48],[48,-12.5]])
  assert.deepEqual(coordinates('0,0'),[[0,0]])
  for(const value of ['95,104','181,-4','2,3,4','长江'])assert.deepEqual(coordinates(value),[])
})
test('exact romanized initials take precedence over a longer abbreviation',()=>{
  const places=[{name:'青海湖',terms:['qhh','qinghaihu']},{name:'青海省',terms:['qh','qinghai']}]
  const index=createSearchIndex(places,place=>[place.name,...place.terms])
  for(const query of ['qh','Qing Hai'])assert.equal(searchCatalog(query,index,[],[])[0].name,'青海省')
})
test('search uses real feature bindings, preserving shared IDs and empty decisions',()=>{
  const cards=createFeatureCardIndex(knowledge,bindings)
  assert.equal(cards.get('river-yangtze')?.id,'yangtze')
  assert.equal(cards.get('lake-1159114015')?.id,'poyang-lake')
  assert.equal(cards.get('river-pearl'),undefined)
  assert.equal(cards.get('inner-mongolian-plateau'),undefined)
  const shared=createFeatureCardIndex([{id:'first'},{id:'second'},{id:'unbound'}],{first:['shared'],second:['shared'],unbound:[]})
  assert.equal(shared.get('shared').id,'first');assert.equal(shared.size,1)
})
test('indexed search keeps exact Chinese names first and supports English aliases and tags',()=>{
  const curated=createSearchIndex(knowledge,k=>[k.name,k.englishName,...k.aliases,...(k.tags||[])])
  for(const [query,id] of [['青海湖','qinghai-lake'],['  aLpS  ','alps'],['Himalayas','himalayas'],['长江','yangtze'],['中华人民共和国','china-country'],["People's Republic of China",'china-country']])assert.equal(searchCatalog(query,curated,[],[])[0]?.id,id)
  const values=[{name:'长江流域',aliases:[]},{name:'长江',aliases:['Yangtze (River)']},{name:'其他地点',aliases:['长江观察']}]
  const index=createSearchIndex(values,p=>[p.name,...p.aliases])
  assert.deepEqual(searchCatalog('长江',index,[],[]).map(p=>p.name),['长江','长江流域','其他地点'])
  assert.equal(searchCatalog('ＹＡＮＧＴＺＥ-river',index,[],[])[0]?.name,'长江')
  for(const query of ['', '   ', '- ( )'])assert.deepEqual(searchCatalog(query,index,[],[]),[])
})
test('search preserves group priority and reference deduplication across the full language catalog',()=>{
  const cards=createFeatureCardIndex(knowledge,bindings)
  const curated=createSearchIndex(knowledge,k=>[k.name,k.englishName,...k.aliases,...(k.tags||[])])
  const references=createSearchIndex([{name:'青海湖'},{name:'青海湖观测点'}],p=>[p.name])
  const mapObjects=[...read('public/data/gazetteer.json'),...read('public/data/learning-languages.geojson').features.map(f=>f.properties)].filter(p=>!cards.has(p.id))
  const features=createSearchIndex(mapObjects,p=>[p.name,p.nameEn,...(p.aliases||[])])
  assert.deepEqual(searchCatalog('青海湖',curated,references,features).map(p=>p.name),['青海湖','青海湖观测点'])
  assert.equal(searchCatalog('官话',curated,[],features)[0]?.id,'language-mand1415')
  const broad=searchCatalog('a',curated,[],features)
  assert.equal(broad.length,10);assert(broad.every(p=>knowledge.includes(p)))
  assert.deepEqual(searchCatalog('约旦河',[],[],features).map(p=>p.id),['river-jordan'])
  assert(searchCatalog('约旦',[],[],features).some(p=>p.id==='country-jor'))
})
test('city search covers province seats and source capitals, distinguishes homonyms and keeps province cards',async()=>{
  const {cityPlaces,cityNames}=await import('../src/lib/city-search.ts')
  const rows=cityPlaces(read('public/data/auxiliary-cities.geojson'))
  const cities=createSearchIndex(rows,cityNames)
  const provinces=read('src/data/province-names.json')
  const cards=createFeatureCardIndex(knowledge,bindings)
  const curated=createSearchIndex(knowledge,p=>[p.name.split('：')[0],p.englishName,...p.aliases,...(bindings[p.id]||[]).map(id=>provinces[id])])
  const climate=createSearchIndex(read('public/data/learning-climate.json').places,p=>[p.name])
  const results=query=>searchCatalog(query,curated,climate,cities)
  for(const [id,name] of Object.entries(provinces))assert.equal(results(name)[0].id,cards.get(id).id,name)
  const seats='北京 天津 上海 重庆 石家庄 太原 呼和浩特 沈阳 长春 哈尔滨 南京 杭州 合肥 福州 南昌 济南 郑州 武汉 长沙 广州 南宁 海口 成都 贵阳 昆明 拉萨 西安 兰州 西宁 银川 乌鲁木齐 台北 香港 澳门'.split(' ')
  for(const name of seats){
    const city=results(name).find(p=>p.kind==='city')
    assert(city&&['China','中国'].includes(city.country),name)
  }
  const capitals=rows.filter(p=>p.capital)
  assert.equal(capitals.length,199)
  for(const p of capitals)assert(results(p.name).some(item=>item.id===p.id),p.id)
  for(const [query,name] of [['扬州市','扬州'],['成都市','成都'],['Urumqi','乌鲁木齐'],['Wulumuqi','乌鲁木齐'],['Sao Paulo','圣保罗'],['华盛顿','华盛顿哥伦比亚特区'],['努尔苏丹','阿斯塔纳'],['臺北','台北'],['大荔','大荔县']]){
    assert.equal(results(query)[0]?.name,name,query)
  }
  assert.equal(results('大理').filter(p=>p.name==='大理').length,1)
  assert.equal(results('Sydney')[0].country,'Australia')
  assert.equal(results('伦敦')[0].country,'United Kingdom')
  assert(results('伦敦').some(p=>p.id==='climate-place-london'))
})
test('reviewed cities keep the real point and reject misplaced aliases',async()=>{
  const {cityPlaces,cityNames}=await import('../src/lib/city-search.ts')
  const index=createSearchIndex(cityPlaces(read('public/data/auxiliary-cities.geojson')),cityNames)
  for(const [id,center,valid,wrong] of [
    [1159149783,[106.61333,23.89972],['百色','百色市','Baise','Bose'],['白城','白城市','Baicheng']],
    [1159146993,[113.15806,30.652],['天门','天門市','Tianmen'],['荆门','荊門市','Jingmen City','Jianmen']],
    [1159139161,[126.38664,38.33669],['平山','平山邑','Pyongsan'],['平壤','Pyongyang']],
    [1159139827,[115.18412,-8.71511],['库塔','Kuta'],['登巴萨','Denpasar']],
  ]){
    const city=index.find(e=>e.value.id==='city-ne-'+id)
    assert.deepEqual(city.value.center,center)
    for(const query of valid)assert(searchCatalog(query,[],[],index).includes(city.value),query)
    for(const query of wrong)assert(!searchCatalog(query,[],[],index).includes(city.value),query)
  }
  for(const [query,id] of [['白城市',1159147121],['荆门',1159140765],['平壤',1159151303],['登巴萨',1159146905]]){
    assert.equal(searchCatalog(query,[],[],index)[0].id,'city-ne-'+id,query)
  }
})
test('same-country homonyms have distinct locations without changing shared city records',async()=>{
  const {cityPlaces,cityResultLabel}=await import('../src/lib/city-search.ts')
  const raw=read('public/data/auxiliary-cities.geojson')
  const rows=cityPlaces(raw)
  const groups=Object.values(Object.groupBy(rows,p=>[p.country==='China'?'中国':p.country,p.name].join('/'))).filter(g=>g.length>1)
  assert.equal(groups.length,50)
  assert.equal(groups.flat().length,107)
  for(const group of groups){
    assert.equal(new Set(group.map(cityResultLabel)).size,group.length)
    for(const p of group)assert.match(cityResultLabel(p),/\d+\.\d{2}°[NS] \d+\.\d{2}°[EW]$/)
  }
  assert.equal(raw.features.some(f=>'searchPosition' in f.properties),false)
})
test('ambiguous names never bind to the wrong geography',()=>{
  assert.deepEqual(bindings['poyang-lake'],['lake-1159114015'])
  assert(!bindings['pearl-river'].some(id=>id.includes('pearl')))
  assert(bindings['pearl-river'].includes('river-xi'))
  assert.deepEqual(bindings['inner-mongolian-plateau'],['region-cn-zhang2025-inner-mongolian-plateau'])
  assert.deepEqual(bindings['ganges-plain'],[])
})
test('Yangtze trunk retains real upstream source segments',()=>{
  const f=rivers.find(f=>f.properties.id==='river-yangtze')
  assert(f)
  const text=JSON.stringify(f.properties)
  for(const name of ['Tuotuo','Tongtian','Jinsha'])assert(text.includes(name),name)
})
test('five great lakes are five actual lake bodies, Caspian has real shoreline',()=>{
  assert.equal(bindings['great-lakes'].length,5)
  for(const id of bindings['great-lakes'])assert(lakes.some(f=>f.properties.id===id))
  const caspian=lakes.find(f=>f.properties.id==='lake-caspian-sea')
  assert(caspian && caspian.geometry.type==='Polygon')
  assert.equal(caspian.properties.sourceId,'natural-earth-50m-land')
})
test('climate content agrees with a single A–E classification',()=>{
  assert.deepEqual(knowledge.filter(k=>k.category==='climate').map(k=>k.id),['climate-a','climate-b','climate-c','climate-d','climate-e'])
  const codes=read('public/data/climate-legend.json')
  assert.equal(codes.filter(c=>c.presentAtResolution).length,28)
  assert(!codes.some(c=>c.family==='H'))
})

import {geometryBounds} from '../src/lib/geo.ts'
import {greatCircleDistance,greatCircleRoute,routeDistance} from '../src/lib/measure.ts'
import {climateForCard,gridIndex,nearestClimate,numberText} from '../src/lib/learning.ts'
import {defaultLayers,parsePreferences,validCamera} from '../src/lib/storage.ts'
test('reading records migrate old preferences and reject invalid imported positions',()=>{
  const old=parsePreferences({favorites:['yangtze'],notes:{yangtze:'原有记录'}})
  assert.deepEqual(old.savedTopics,[])
  assert.deepEqual(old.readingProgress,{})
  assert.deepEqual(old.favorites,['yangtze'])
  assert.equal(old.notes.yangtze,'原有记录')
  const restored=parsePreferences({savedTopics:['landform-karst','landform-karst',null,'../bad'],readingProgress:{
    'landform-karst':{sectionId:'section-3',offset:.42,updatedAt:1700000000000},
    'earth-rocks':{sectionId:'introduction',offset:10,updatedAt:-1},
    'bad-section':{sectionId:'../section',offset:0,updatedAt:1},
    'bad-offset':{sectionId:'section-1',offset:'0.5',updatedAt:1},
    'bad-time':{sectionId:'section-1',offset:0,updatedAt:Infinity},
    '../bad-id':{sectionId:'section-1',offset:0,updatedAt:1},
  }})
  assert.deepEqual(restored.savedTopics,['landform-landscapes'])
  assert.deepEqual(restored.readingProgress,{
    'landform-landscapes':{sectionId:'karst',offset:0,updatedAt:1700000000000},
    'landform-processes':{sectionId:'introduction',offset:1,updatedAt:0},
  })
})
import {legacyTopic,singleOverlay,topicOverlays} from '../src/lib/theme-state.ts'
test('theme overlays are exclusive including language and preserve auxiliary layers',()=>{
  const base={...defaultLayers,grid:true,provinces:true}
  for(const overlay of [...topicOverlays,null]){
    const next=singleOverlay({...base,climate:true,population:true,religion:true,language:true},overlay)
    assert.deepEqual(topicOverlays.filter(key=>next[key]),overlay?[overlay]:[])
    for(const key of ['terrain','mountains','rivers','lakes','borders','grid','provinces'])assert.equal(next[key],base[key])
    assert.equal(legacyTopic(next),overlay?'map-'+overlay:null)
  }
})
test('legacy overlapping thematic layers migrate to one theme without losing records or cameras',()=>{
  const camera={center:[111,30],zoom:4.6}
  const layers={...defaultLayers,religion:true,language:true}
  const migrated=parsePreferences({favorites:['yangtze'],notes:{yangtze:'保留笔记'},camera,layers,savedViews:[{id:'legacy',name:'宗教和语言',camera,layers,view:'china'}]})
  assert.equal(migrated.topicId,'map-religion')
  assert.equal(migrated.layers.religion,true);assert.equal(migrated.layers.language,false)
  assert.equal(migrated.savedViews[0].topicId,'map-religion')
  assert.equal(migrated.savedViews[0].layers.language,false)
  assert.deepEqual(migrated.favorites,['yangtze']);assert.equal(migrated.notes.yangtze,'保留笔记')
  assert.deepEqual(migrated.camera.center,camera.center);assert.equal(migrated.camera.zoom,camera.zoom)
})
test('collection themes and an explicit exit persist in saved and exported preferences',()=>{
  const camera={center:[86,29],zoom:5.4}
  const value={topicId:'world-high-peaks',layers:defaultLayers,savedViews:[{id:'summits',name:'世界高峰',topicId:'world-high-peaks',layers:defaultLayers,camera,view:'world'}]}
  const migrated=parsePreferences(JSON.parse(JSON.stringify(value)))
  assert.equal(migrated.topicId,'world-high-peaks');assert.equal(migrated.savedViews[0].topicId,'world-high-peaks')
  assert.equal(parsePreferences({...value,topicId:null}).topicId,null)
  assert.equal(parsePreferences({...value,topicId:[],layers:{...defaultLayers,language:true}}).topicId,'map-language')
})
test('real geometry bounds follow the small interval across the antimeridian',()=>{
  const b=geometryBounds([{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:[[178,12],[-179,16]]}}])
  assert.deepEqual(b,[178,12,181,16])
  assert.equal(geometryBounds([]),null)
})
test('distance and visible route agree including crossing and antipodal cases',()=>{
  assert(Math.abs(greatCircleDistance([0,0],[1,0])-111.195)<.001)
  assert(Math.abs(routeDistance([[0,0],[1,0],[2,0]])-222.390)<.002)
  const lines=greatCircleRoute([[179,0],[-179,0]])
  assert.equal(lines.length,2)
  for(const line of lines)for(let i=1;i<line.length;i++)assert(Math.abs(line[i][0]-line[i-1][0])<2)
  assert(greatCircleRoute([[0,0],[180,0]]).flat().every(p=>p.every(Number.isFinite)))
})
test('grid edge selection preserves missing versus zero and bounds',()=>{
  const grid={width:720,height:360,west:-180,north:90,resolutionDegrees:.5}
  assert.equal(gridIndex(grid,[-180,90]),0)
  assert.equal(gridIndex(grid,[180,90]),719)
  assert.equal(gridIndex(grid,[0,-90]),null)
  assert.equal(gridIndex(grid,[181,0]),null)
  assert.equal(numberText(null),'暂无资料')
  assert.equal(numberText(0),'0')
})
test('old preferences migrate without losing favorites or saved views',()=>{
  const migrated=parsePreferences({favorites:['yangtze'],layers:{terrain:true,rivers:true},camera:{center:[104,35],zoom:4},savedViews:[{id:'old',name:'旧视图',view:'china',camera:{center:[104,35],zoom:4},layers:{terrain:true,climate:true}}]})
  assert.deepEqual(migrated.favorites,['yangtze'])
  assert.equal(migrated.layers.population,false)
  assert.equal(migrated.savedViews[0].layers.climate,true)
  assert.equal(migrated.savedViews[0].layers.language,false)
  assert.deepEqual(migrated.notes,{})
  assert.deepEqual(migrated.display,{basemap:'natural',terrain3d:false})
  assert.deepEqual(migrated.savedViews[0].display,{basemap:'natural',terrain3d:false})
  assert.equal(migrated.camera.pitch,0)
})
test('saved online modes retain camera tilt and reject invalid camera values',()=>{
  const camera={center:[104,35],zoom:5.2,pitch:35,bearing:18}
  const display={basemap:'detail',terrain3d:true}
  const preferences=parsePreferences({camera,display,savedViews:[{id:'3d',name:'三维视图',camera,display,layers:{},view:'china'}]})
  assert.deepEqual(preferences.display,display)
  assert.deepEqual(preferences.camera,camera)
  assert.deepEqual(preferences.savedViews[0].display,display)
  assert.deepEqual(preferences.savedViews[0].camera,camera)
  assert.equal(parsePreferences({camera,display:{basemap:'unknown',terrain3d:'true'}}).camera.pitch,0)
  assert(validCamera({...camera,pitch:0}))
  assert(validCamera({...camera,pitch:60}))
  for(const invalid of [NaN,Infinity,-1,61])assert(!validCamera({...camera,pitch:invalid}))
  assert(!validCamera({...camera,bearing:NaN}))
})
test('religion records retain different denominators and language points are language-level',()=>{
  const data=read('public/data/learning-human.json').religion.countries
  assert(data.some(c=>c.year===null))
  assert(data.some(c=>c.scope!=='population'))
  assert(data.some(c=>Object.values(c.shares).includes(null)))
  const langs=read('public/data/learning-languages.geojson').features
  assert.equal(langs.length,8070)
  assert(langs.every(f=>f.geometry.type==='Point'&&f.properties.level==='language'))
})

test('etymology and creole names never become country language tags',()=>{
  const countries=read('public/data/learning-country-languages.json').countries
  const aruba=countries.find(c=>c.countryId==='country-abw').languages.map(l=>l.id)
  assert(aruba.includes('pap'));assert(!aruba.includes('por'));assert(!aruba.includes('fra'))
  const dominica=countries.find(c=>c.countryId==='country-dma').languages.map(l=>l.id)
  assert(!dominica.includes('fra'))
})

test('country language overviews retain source entries and formerly omitted languages',()=>{
  const countries=read('public/data/learning-country-languages.json').countries
  for(const country of countries){
    assert(country.languages.length+country.untranslatedEntries.length>0,country.countryId)
    for(const entry of [...country.languages.map(language=>language.sourceLabel),...country.untranslatedEntries]){
      assert(country.sourceEntries.includes(entry));assert(country.sourceText.includes(entry))
    }
  }
  for(const [countryId,languageId] of [['country-grc','ell'],['country-swe','swe'],['country-nor','nob'],['country-afg','pus']]){
    assert(countries.find(country=>country.countryId===countryId).languages.some(language=>language.id===languageId))
  }
  const afghanistan=countries.find(country=>country.countryId==='country-afg')
  assert(afghanistan.untranslatedEntries.some(entry=>entry.startsWith('Nuristani')))
})

import {daylightHours,solarTimeOffsetMinutes,scaleDistanceKm} from '../src/lib/earth.ts'
test('daylight teaching model handles equinoxes, hemisphere reversal and polar limits',()=>{
  for(const latitude of [-80,-40,0,40,80])assert(Math.abs(daylightHours(latitude,0)-12)<1e-10)
  assert(daylightHours(40,23.44)>14&&daylightHours(40,23.44)<16)
  assert(Math.abs(daylightHours(40,23.44)+daylightHours(-40,23.44)-24)<1e-10)
  assert.equal(daylightHours(80,23.44),24);assert.equal(daylightHours(80,-23.44),0)
  assert.equal(solarTimeOffsetMinutes(120),480);assert.equal(solarTimeOffsetMinutes(-30),-120)
  assert.equal(scaleDistanceKm(4,50000),2);assert.equal(scaleDistanceKm(4,1000000),40)
})
test('every theme member is reachable through explicit modules without duplicates inside a module',()=>{
  const topics=read('src/data/topics.json')
  assert.equal(new Set(topics.map(t=>t.id)).size,topics.length)
  for(const topic of topics){
    const modules=topic.modules||[],members=modules.flatMap(module=>module.stops)
    assert(modules.length,topic.id)
    for(const module of modules)assert.equal(module.stops.length,new Set(module.stops).size,topic.id+' duplicate member inside module')
    assert.deepEqual(new Set(members),new Set(topic.stops),topic.id+' incomplete module coverage')
    for(const id of members)assert(knowledge.some(card=>card.id===id),topic.id+' unknown member '+id)
  }
})

import {allTopicPresentationIds,getTopicPresentation,presentationForMember} from '../src/lib/topic-presentation.ts'
import {buildMapLegend} from '../src/lib/map-legend.ts'
import {climateGroups,languageFamilies,majorLanguages,languageOverview,languageMembers,familyColor,languageColor,otherLanguageColor} from '../src/lib/map-presentation.ts'
import {validThematic} from '../src/lib/storage.ts'
test('all themes explain every actual member geometry and colour without inventing ranges',()=>{
  const topics=read('src/data/topics.json')
  assert.deepEqual(new Set(allTopicPresentationIds),new Set(topics.map(topic=>topic.id)))
  for(const topic of topics){
    const presentation=getTopicPresentation(topic)
    const mapped=topic.kind==='distribution'?[]:topic.stops.map(id=>knowledge.find(card=>card.id===id)).filter(card=>card.mapRole!=='concept'&&(!['climate','population','religion','language'].includes(card.category)||bindings[card.id]?.length))
    for(const card of mapped){
      const member=presentationForMember(topic,card),entry=presentation.memberEntries.find(entry=>entry.legendId===member.legendId)
      assert(entry,topic.id+' missing legend '+card.id)
      assert.equal(entry.color,member.color);assert.equal(entry.kind,member.kind);assert.equal(entry.symbol,member.symbol)
      if(!bindings[card.id]?.length)assert(!['area','line','peak'].includes(member.kind),card.id+' invented geometry')
    }
    assert(presentation.memberEntries.length<=8,topic.id+' excessive categorical colours')
  }
})
test('language category colours have an explicit other category instead of recycled meanings',()=>{
  for(const categories of [languageFamilies,majorLanguages])assert.equal(new Set(categories.map(category=>category.color)).size,categories.length)
  assert.equal(familyColor('unlisted-family'),otherLanguageColor)
  assert.equal(languageColor('unlisted-language'),otherLanguageColor)
})
test('language legends describe the filtered language and family views',()=>{
  const languageMeta=read('public/data/language-areas-meta.json')
  const input={layers:{...defaultLayers,language:true},thematic:validThematic({language:'sino1245',languageMode:'areas'}),topic:null,selection:null,human:null,languageMeta}
  const entries=buildMapLegend(input).sections[0].entries
  assert(entries.some(entry=>entry.id==='action:language:group:zh'))
  assert(!entries.some(entry=>entry.id==='action:language:group:en'))
  assert.equal(entries.find(entry=>entry.id==='language-other').color,otherLanguageColor)
  const selected=buildMapLegend({...input,thematic:validThematic({languageMode:'points',languageId:'nucl1643'})}).sections[0].entries
  assert.equal(selected.length,1);assert.equal(selected[0].symbol,'point');assert.equal(selected[0].color,languageColor('nucl1643'))
})
test('climate legends reflect the selected displayed classification and keep foreground symbols',()=>{
  const topic=read('src/data/topics.json').find(topic=>topic.id==='drylands')
  const input={layers:{...defaultLayers,climate:true},thematic:validThematic({climateMode:'groups'}),topic,selection:null,human:null,languageMeta:null}
  const overview=buildMapLegend(input)
  assert.deepEqual(overview.sections[0].entries.map(entry=>entry.color),climateGroups.map(group=>group.color))
  const detailed=buildMapLegend({...input,thematic:validThematic({climateMode:'types'})})
  assert.equal(detailed.sections[0].entries.length,28)
  assert(detailed.sections.some(section=>section.id==='members'))
  assert(detailed.sections.some(section=>section.id==='symbols'))
})
test('thematic modes validate old records and persist explicit language and climate views',()=>{
  const old=validThematic({religion:'muslim',language:'sino1245',opacity:.5})
  assert.equal(old.languageMode,'overview');assert.equal(old.climateMode,'groups');assert.equal(old.languageId,'all')
  const explicit=validThematic({languageMode:'points',languageId:'mand1415',climateMode:'types',opacity:.3})
  assert.equal(explicit.languageMode,'points');assert.equal(explicit.climateMode,'types');assert.equal(explicit.languageId,'mand1415')
  assert.equal(validThematic({languageMode:'invalid',climateMode:'invalid',opacity:NaN}).opacity,.72)
})

test('world language overview joins Chinese varieties without absorbing other languages',()=>{
  for(const code of ['mand1415','yuec1235','wuch1236','hakk1236','minn1241','hain1238']){
    assert(languageMembers('group:zh').includes(code),code)
    assert.equal(languageColor(code),languageColor('group:zh'))
  }
  for(const code of ['tibe1272','hlai1239','uigh1240','chin1283'])assert(!languageMembers('group:zh').includes(code),code)
  assert.equal(languageColor('egyp1253'),languageColor('group:ar'))
  assert.equal(languageColor('alge1239'),languageColor('group:ar'))
  for(const [id,group] of [['chn','zh'],['usa','en'],['fra','fr'],['idn','id']])assert.equal(languageOverview.countries.find(c=>c.countryId==='country-'+id).displayId,'group:'+group)
  const input={layers:{...defaultLayers,language:true},thematic:validThematic({languageMode:'overview',languageId:'group:zh'}),topic:null,selection:null,human:null,languageMeta:null}
  const legend=buildMapLegend(input)
  assert.equal(legend.sections[0].entries.length,1)
  assert.equal(legend.sections[0].entries[0].label,'汉语')
  assert.equal(legend.sections[0].entries[0].color,languageColor('group:zh'))
  assert.equal(validThematic(input.thematic).languageMode,'overview')
})

import {mapRepresentation,selectionRepresentation} from '../src/lib/geometry-presentation.ts'
test('clicked source geometry takes precedence over a broad lesson or uncurated card',()=>{
  assert.equal(selectionRepresentation({card:knowledge.find(k=>k.id==='climate-a'),source:'climate',featureId:'climate-1'}),'area')
  assert.equal(mapRepresentation({id:'region-unreviewed',name:'Region',summary:'Data',geometryType:'MultiPolygon'}),'area')
  assert.equal(mapRepresentation({id:'river-unreviewed',name:'River',summary:'Data'}),'line')
  assert.equal(mapRepresentation(knowledge.find(k=>k.id==='ganges-plain')),'point')
})
test('area presentation follows reviewed feature identity rather than similar place names',()=>{
  for(const id of ['northern-china','southern-china','northwestern-china','qinghai-tibet-region','brazilian-highlands','deccan-plateau','ethiopian-highlands','great-plains','pampas','gobi-desert','atacama-desert','africa-continent','europe-continent','north-america-continent','south-america-continent'])assert.equal(mapRepresentation(knowledge.find(k=>k.id===id)),'area',id)
  assert.deepEqual(bindings['brazilian-highlands'],['region-1159104225'])
  assert.equal(mapRepresentation(knowledge.find(k=>k.id==='inner-mongolian-plateau')),'area')
  assert.equal(mapRepresentation(knowledge.find(k=>k.id==='yangtze')),'line')
  assert.equal(mapRepresentation({id:'peak-sample',name:'Peak',nameEn:'Peak',geometryType:'Point'}),'point')
  assert.equal(mapRepresentation(knowledge.find(k=>k.id==='sundarbans-mangroves')),'point')
})
test('exact map names are not hidden behind a similarly named curated point',()=>{
  const c=createSearchIndex([{name:'内蒙古高原'}],p=>[p.name])
  const g=createSearchIndex([{name:'蒙古高原',id:'region-1159104229'}],p=>[p.name])
  assert.equal(searchCatalog('蒙古高原',c,[],g)[0].name,'蒙古高原')
  assert.equal(searchCatalog('内蒙古高原',c,[],g)[0].name,'内蒙古高原')
})

import {coordinatesInBounds} from '../src/lib/discovery.ts'
test('nearby discovery handles wrapped and unwrapped map bounds across the dateline',()=>{
  for(const bounds of [[170,60,-170,75],[170,60,190,75],[-190,60,-170,75]]){
    assert.equal(coordinatesInBounds([-179,66],bounds),true)
    assert.equal(coordinatesInBounds([179,66],bounds),true)
    assert.equal(coordinatesInBounds([0,66],bounds),false)
    assert.equal(coordinatesInBounds([179,30],bounds),false)
  }
  assert.equal(coordinatesInBounds([104,35],[-180,-85,180,85]),true)
})
test('saved object references and bookmark names survive migration without trusting invalid coordinates',()=>{
  const value={favorites:['city-ne-1159147031'],placeNames:{'city-ne-1159147031':'丽江',invalid:42},savedViews:[{id:'v',name:'城市视图',camera:{center:[100,27],zoom:5},layers:defaultLayers,place:'city-ne-1159147031',featureId:'city-ne-1159147031',placeCoordinates:[100,27]}]}
  const restored=parsePreferences(value)
  assert.deepEqual(restored.placeNames,{'city-ne-1159147031':'丽江'})
  assert.equal(restored.savedViews[0].featureId,'city-ne-1159147031')
  assert.deepEqual(restored.savedViews[0].placeCoordinates,[100,27])
  assert.equal(parsePreferences({...value,savedViews:[{...value.savedViews[0],placeCoordinates:[200,0]}]}).savedViews[0].placeCoordinates,undefined)
})

test('appearance preferences migrate old records and reject unknown settings',()=>{
  for(const value of [undefined,null,'sepia',{},1]){
    const record=parsePreferences({appearance:value,favorites:['yangtze'],notes:{yangtze:'保留'}})
    assert.equal(record.appearance,'system')
    assert.deepEqual(record.favorites,['yangtze'])
    assert.deepEqual(record.notes,{yangtze:'保留'})
  }
  for(const appearance of ['system','light','dark'])assert.equal(parsePreferences({appearance}).appearance,appearance)
})

import topicPlan from '../data/reading/topic-plan.mjs'
import originalLandforms from '../data/reading/existing-landforms.mjs'
import originalWaterClimate from '../data/reading/water-climate.mjs'
import originalPeopleResources from '../data/reading/people-resources.mjs'
import originalEarthRegions from '../data/reading/earth-regions.mjs'
import originalNewLandforms from '../data/reading/landform-lessons.mjs'
import originalFoundations from '../data/reading/foundations.mjs'
import {resolveTopicReference,migrateReadingProgress} from '../src/lib/topic-redirects.ts'
test('unrecognized URL topic and chapter values cannot use inherited redirect properties',()=>{
  for(const id of ['constructor','toString','__proto__']){
    assert.deepEqual(resolveTopicReference(id,'introduction'),{topicId:id,sectionId:'introduction'})
    assert.deepEqual(resolveTopicReference('world-continents',id),{topicId:'world-continents',sectionId:id})
  }
})
test('retired review chapters restore readable content for shares and saved progress',()=>{
  for(const id of ['china-terrain','map-climate','landform-karst','world-continents']){
    const route=resolveTopicReference(id,'questions')
    assert.equal(route.sectionId,'introduction')
    const migrated=migrateReadingProgress({[id]:{sectionId:'questions',offset:.7,updatedAt:123}})
    assert.deepEqual(migrated[route.topicId],{sectionId:'introduction',offset:0,updatedAt:123})
  }
})
test('consolidation retains topic identities, modules, sources and cases while publishing the edited prose',()=>{
  const old=read('data/reading/topic-inputs.json'),topics=read('src/data/topics.json')
  const lessons={...originalLandforms,...originalWaterClimate,...originalPeopleResources,...originalEarthRegions,...Object.fromEntries([...originalNewLandforms,...originalFoundations].map(item=>[item.id,item]))}
  assert.equal(old.length,59);assert.equal(topics.length,29)
  const used=topicPlan.flatMap(group=>group.from)
  assert.equal(used.length,new Set(used).size)
  const targets=new Set()
  for(const input of old){
    const group=topicPlan.find(group=>group.from.includes(input.id)),id=group?.id||input.id
    targets.add(id)
    const redirected=read('src/data/topic-redirects.json')[input.id]
    if(redirected){
      const destination=topics.find(t=>t.id===redirected.topicId)
      assert(destination,input.id+' migrated topic')
      const destinationIds=new Set([redirected.topicId,...Object.values(redirected.chapters).map(chapter=>chapter.topicId)])
      const destinationArticles=[...destinationIds].map(id=>read('public/reading/topics/'+id+'.json'))
      for(const stop of input.stops)assert(destinationArticles.some(article=>article.sections.some(s=>s.caseIds?.includes(stop))),input.id+' preserved case '+stop)
      for(const chapter of Object.values(redirected.chapters))assert(read('public/reading/topics/'+chapter.topicId+'.json').sections.some(s=>s.id===chapter.sectionId)||['introduction','questions'].includes(chapter.sectionId),'old chapter remains reachable')
      continue
    }
    const target=topics.find(topic=>topic.id===id),article=read('public/reading/topics/'+id+'.json')
    assert(target,input.id+' lost parent')
    for(const stop of input.stops)assert(target.stops.includes(stop),input.id+' lost map case '+stop)
    for(const source of input.sources)assert(target.sources.some(s=>s.url===source.url),input.id+' lost source')
    for(const module of input.modules){
      const kept=target.modules.find(m=>m.id===(group?input.id+'-'+module.id:module.id))
      assert(kept,input.id+' lost module '+module.id)
      assert.deepEqual(kept.stops,module.stops,input.id+' module map entries')
    }
    const text=article.sections.flatMap(s=>s.paragraphs).join('\n')
    const editorialPath='data/reading/edited-topics/'+id+'.json'
    const edited=fs.existsSync(editorialPath)?read(editorialPath):null
    if(edited){
      assert.deepEqual(article,edited,id+' publishes the authored revision')
      assert.equal(target.description,edited.introduction,id+' catalogue uses the revised introduction')
      assert.deepEqual(target.reading.parts,edited.parts,id+' group descriptions match the revision')
      const originalChapterPrefix=group?input.id+'-':''
      if(lessons[input.id].articleSections){
        for(const section of lessons[input.id].articleSections){
          const current=article.sections.find(s=>s.id===section.id)
          assert(current,input.id+' lost authored chapter address '+section.id)
          assert.deepEqual(current.caseIds,section.caseIds,input.id+' authored chapter keeps map cases')
        }
      }else{
        for(let i=1;i<=lessons[input.id].sections.length;i++)assert(article.sections.some(s=>s.id===originalChapterPrefix+'section-'+i),input.id+' lost chapter address')
        for(const module of input.modules)assert(article.sections.some(s=>s.id===originalChapterPrefix+'module-'+module.id),input.id+' lost case chapter address')
      }
    }else if(group){
      assert(text.includes(input.question),input.id+' lost introductory question')
      assert(text.includes(input.takeaway),input.id+' lost learning takeaway')
    }else{
      assert.equal(target.question,input.question)
      assert.equal(target.takeaway,input.takeaway)
    }
    if(!edited){
      for(const [,body] of lessons[input.id].sections)for(const paragraph of body.split('\n\n'))assert(text.includes(paragraph),input.id+' lost original explanation')
      assert(article.questions.some(q=>q.question===lessons[input.id].question[0]),input.id+' lost question')
    }
  }
  assert.equal(targets.size,30)
  for(const id of ['weather-systems','climate-change'])assert(topics.some(t=>t.id===id))
})

test('retired topics keep every published chapter and case reachable',()=>{
  const topics=read('src/data/topics.json')
  const redirects=read('src/data/topic-redirects.json')
  const figures=new Map(read('src/data/reading-media.json').map(figure=>[figure.id,figure]))
  for(const id of ['agriculture-food','world-ocean-monsoon']){
    assert(!topics.some(topic=>topic.id===id))
    const old=read('data/reading/edited-topics/'+id+'.json')
    const entry=redirects[id]
    for(const section of old.sections){
      assert(Object.hasOwn(entry.chapters,section.id),id+' chapter '+section.id)
      const target=resolveTopicReference(id,section.id)
      const article=read('public/reading/topics/'+target.topicId+'.json')
      assert(article.sections.some(section=>section.id===target.sectionId),section.id+' current chapter')
    }
    for(const place of new Set(old.sections.flatMap(section=>section.caseIds||[]))){
      const route=entry.chapters['case-'+place]
      assert(route,id+' place route '+place)
      const article=read('public/reading/topics/'+route.topicId+'.json')
      const chapter=article.sections.find(section=>section.id===route.sectionId)
      assert(chapter?.caseIds?.includes(place)||chapter?.mediaIds?.some(id=>figures.get(id)?.placeIds?.includes(place)),id+' mapped case '+place)
    }
  }
})

test('a bookmark for a retired topic follows the reader’s last chapter',()=>{
  const id='world-ocean-monsoon'
  const data=parsePreferences({savedTopics:[id],readingProgress:{[id]:{sectionId:'section-2',offset:.4,updatedAt:5}}})
  assert.deepEqual(data.savedTopics,['world-oceans'])
  assert.equal(data.readingProgress['world-oceans'].sectionId,resolveTopicReference(id,'section-2').sectionId)
})

test('world geography introduces every continent and ocean after comparable overviews',()=>{
  const topics=read('src/data/topics.json')
  const continents=read('public/reading/topics/world-continents.json')
  const oceans=read('public/reading/topics/world-oceans.json')
  const regional=read('public/reading/topics/world-regional-comparison.json')
  assert.equal(continents.title,'七大洲')
  assert.equal(oceans.title,'五大洋')
  assert.equal(regional.title,'世界区域比较')
  for(const article of [continents,oceans]){
    const topic=topics.find(t=>t.id===article.id)
    const firstChart=article.sections.findIndex(section=>section.visuals?.some(visual=>visual.kind==='bars'))
    const firstPlace=article.sections.findIndex(section=>section.caseIds?.length)
    assert(firstChart>=0&&firstChart<firstPlace,article.id+' area comparison precedes individual places')
    const bars=article.sections[firstChart].visuals.find(visual=>visual.kind==='bars')
    assert.equal(bars.rows.length,article.id==='world-continents'?7:5)
    for(const id of topic.stops){
      const explanation=article.sections.find(section=>section.caseIds?.includes(id))
      assert(explanation&&explanation.paragraphs.join('').length>=150,id+' has a substantive individual explanation')
    }
  }
  const oceanText=oceans.sections.flatMap(section=>section.paragraphs).join('\n')
  for(const marker of ['四大洋','五大洋','2023','60','阿根廷'])assert(oceanText.includes(marker),'explains ocean conventions: '+marker)
  assert(oceans.sources.some(source=>source.url.includes('iho.int')),'current IHO primary source')
  for(const id of ['southeast-asia','middle-east','western-europe','sub-saharan-africa','japan','india','brazil','australia'])assert(regional.sections.some(section=>section.caseIds?.includes(id)),id+' stays in regional comparison')
})

test('packed geography decodes gzip and transparently decoded hosting responses without changing coordinates',async()=>{
  const {unpackJson}=await import('../src/lib/packed-json.ts')
  const {gzipSync}=await import('node:zlib')
  const source=fs.readFileSync('public/data/marine-reference-regions.geojson')
  const expected=JSON.parse(source)
  assert.deepEqual(await unpackJson(new Response(gzipSync(source))),expected)
  assert.deepEqual(await unpackJson(new Response(source)),expected)
  await assert.rejects(unpackJson(new Response(gzipSync(source).subarray(0,16))))
})

test('independent tabs persist individual record changes, deletions and newest reading positions', async()=>{
  const {loadPreferences,createPreferenceWriter}=await import('../src/lib/storage.ts')
  const values=new Map()
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    get length(){return values.size},key:i=>Array.from(values.keys())[i],getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k),
  }})
  try{
    values.set('terra-atlas-v1',JSON.stringify({favorites:['yangtze'],notes:{yangtze:'原有笔记'}}))
    const first=loadPreferences(),second=loadPreferences()
    const a=createPreferenceWriter(first),b=createPreferenceWriter(second)
    const chapter=(offset,updatedAt)=>({sectionId:'karst',offset,updatedAt})
    const savedA={...first,favorites:[],savedTopics:['landform-landscapes'],collections:[{id:'a',name:'河流',places:['yangtze']}],readingProgress:{'landform-landscapes':chapter(.4,100)}}
    a.update('favorites',[]);a.update('savedTopics',savedA.savedTopics);a.update('collections',savedA.collections)
    assert.equal(a.save(savedA),true)
    const savedB={...second,favorites:['yangtze','yellow-river'],savedTopics:['world-oceans'],notes:{...second.notes,lake:'湖岸'},readingProgress:{'landform-landscapes':chapter(.2,50)}}
    b.update('favorites',ids=>[...ids,'yellow-river']);b.update('savedTopics',ids=>[...ids,'world-oceans']);b.update('notes',savedB.notes)
    assert.equal(b.save(savedB),true)
    assert.equal(a.save({...savedA,opacity:.65}),true)
    const result=loadPreferences()
    assert.deepEqual(result.favorites,['yellow-river'])
    assert.deepEqual(result.savedTopics.sort(),['landform-landscapes','world-oceans'])
    assert.deepEqual(result.notes,{yangtze:'原有笔记',lake:'湖岸'})
    assert.deepEqual(result.collections,savedA.collections)
    assert.equal(result.readingProgress['landform-landscapes'].updatedAt,100)
    assert.deepEqual(JSON.parse(values.get('terra-atlas-v1')).favorites,result.favorites)
  }finally{
    if(original)Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  }
})

test('BasinATLAS loads complete regions by position or exact ID, retries failures and wraps the date line',async()=>{
  const {createBasinRegions,intersectsBasinBox}=await import('../src/lib/basin-regions.ts')
  assert.equal(intersectsBasinBox([170,30,195,70],[-178,38,-170,59]),true)
  assert.equal(intersectsBasinBox([170,30,-165,70],[-178,38,-170,59]),true)
  assert.equal(intersectsBasinBox([-80,30,-60,70],[-178,38,-170,59]),false)
  const ids=['basin-east','basin-west'], regions={east:'east.gz',west:'west.gz'}
  const features=ids.map((id,i)=>({type:'Feature',geometry:{type:'Polygon',coordinates:[]},properties:{id,name:id,nameEn:id,i}}))
  const index={regions,features:features.map((f,i)=>({properties:f.properties,region:i?'west':'east',geometryType:'Polygon',boxes:[i?[-178,38,-170,59]:[115,25,130,40]]}))}
  let fail=true
  const calls=[]
  const store=createBasinRegions(async path=>{
    calls.push(path)
    if(path.includes('index'))return index
    const west=path.includes('west')
    if(west&&fail){fail=false;throw Error('Unavailable')}
    return {type:'FeatureCollection',features:[features[west?1:0]]}
  },true)
  await Promise.all([store.load([117,31,124,36],[]),store.load(null,[ids[0]])])
  assert.deepEqual(calls,['basins/index.json.gz','basins/east.gz'])
  assert.deepEqual(store.collection().features,[features[0]])
  assert.deepEqual(store.catalog().map(entry=>entry.id),ids)
  await assert.rejects(store.load(null,[ids[1]]))
  await store.load([170,30,195,70],[])
  assert.equal(store.covered([-190,30,-165,70]),true)
  assert.deepEqual(store.collection().features,features)
})

test('base geometry shares concurrent consumers, evicts oversize input and cancels abandoned reads',async()=>{
  const {readBaseGeometry}=await import('../src/lib/map-base-cache.ts')
  let release, calls=0, fetching
  const read=(signal,size)=>{calls++;fetching=signal;size(800000);return new Promise(resolve=>{release=resolve})}
  const a=new AbortController(),b=new AbortController()
  const first=readBaseGeometry('land.geojson',a.signal,read)
  const second=readBaseGeometry('land.geojson',b.signal,read)
  a.abort();await assert.rejects(first);assert.equal(fetching.aborted,false)
  const feature={type:'FeatureCollection',features:[]}
  release(feature);assert.equal(await second,feature)
  assert.equal(await readBaseGeometry('land.geojson',b.signal,read),feature);assert.equal(calls,1)
  const large=async (_signal,size)=>{calls++;size(1048577);return feature}
  await readBaseGeometry('countries.geojson',b.signal,large)
  await readBaseGeometry('countries.geojson',b.signal,large)
  assert.equal(calls,3)
  const abandoned=readBaseGeometry('countries.geojson',b.signal,read)
  b.abort();await assert.rejects(abandoned);assert.equal(fetching.aborted,true)
  release(feature)
})

test('local landform climate samples only describe the named observation on its grid',()=>{
  const series=read('public/data/learning-climate.json')
  const cities={...series,places:series.places.filter(place=>!place.referenceCardId)}
  for(const card of knowledge){
    const sampled=series.places.find(place=>place.referenceCardId===card.id)
    const chosen=climateForCard(series,card)
    assert.equal(chosen?.id,(sampled||nearestClimate(cities,card.coordinates))?.id,card.id)
    if(sampled)assert.equal(climateForCard(series,sampled)?.id,sampled.id)
  }
})

test('record batches survive interruption, roll back cleanly and do not accumulate removed items',async()=>{
  const {loadPreferences,createPreferenceWriter,preferencesKey}=await import('../src/lib/storage.ts')
  const disk=new Map(),locks=[]
  const originalStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const originalLocks=Object.getOwnPropertyDescriptor(navigator,'locks')
  let failSnapshot=false,failRemoval=false,failAll=false
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:(_name,task)=>new Promise(resolve=>locks.push(()=>{task();resolve()}))}})
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    get length(){if(failAll)throw Error('storage denied');return disk.size},
    key:i=>Array.from(disk.keys())[i],getItem:k=>disk.get(k)??null,
    setItem:(k,v)=>{if(failAll||k===preferencesKey&&failSnapshot)throw Error('quota');disk.set(k,v)},
    removeItem:k=>{if(failRemoval)throw Error('interrupted before cleanup');disk.delete(k)},
  }})
  const drain=()=>{while(locks.length)locks.shift()()}
  const pending=()=>Array.from(disk.keys()).filter(key=>key!==preferencesKey)
  try{
    disk.set(preferencesKey,JSON.stringify({savedTopics:['landform-karst','landform-wind']}))
    const migrated=loadPreferences()
    createPreferenceWriter(migrated).save(migrated);drain()
    assert.deepEqual(JSON.parse(disk.get(preferencesKey)).savedTopics,['landform-landscapes'],'first visit materializes legacy IDs before any user edit')
    disk.clear()
    const initial=loadPreferences(),writer=createPreferenceWriter(initial)
    writer.save(initial);drain()
    const progress=n=>({sectionId:'karst',offset:.4,updatedAt:n})
    const incoming=parsePreferences({savedTopics:['world-oceans'],favorites:['yangtze'],notes:{lake:'湖'},collections:[{id:'r',name:'河流',places:['yangtze']}],readingProgress:{'landform-landscapes':progress(200)}})
    assert(writer.importRecords(incoming))
    const {parseRecordBackup}=await import('../src/lib/record-backup.ts')
    const backup=preferences=>parseRecordBackup(JSON.stringify({format:'terra-atlas-records',version:2,preferences}))
    const topics=Array.from({length:1000},(_,index)=>'t'+index)
    const oldProgress=Object.fromEntries(topics.slice(0,200).map(id=>[id,progress(1)]))
    assert.throws(()=>writer.importRecords(backup({readingProgress:oldProgress,notes:{lake:'被覆盖'}})),/阅读进度超过/)
    assert.throws(()=>writer.importRecords(backup({savedTopics:topics})),/专题超过/)
    assert.throws(()=>backup({placeNames:Object.fromEntries([...topics,'extra'].map(id=>[id,'名称']))}),/超出记录上限/)
    assert.deepEqual(writer.current().readingProgress,incoming.readingProgress)
    assert.deepEqual(writer.current().notes,incoming.notes)
    assert.equal(pending().length,1,'all imported fields use one durable append')
    failSnapshot=true;drain()
    assert.deepEqual(loadPreferences().collections,incoming.collections,'reload replays even after interrupted compaction')
    failSnapshot=false;failRemoval=true
    const second=createPreferenceWriter(loadPreferences())
    second.save(loadPreferences());drain()
    assert.deepEqual(JSON.parse(disk.get(preferencesKey)).favorites,['yangtze'])
    assert.deepEqual(loadPreferences().favorites,['yangtze'],'replaying a mirrored batch is idempotent')
    failRemoval=false
    second.update('favorites',['yangtze']);drain()
    assert.equal(pending().length,0)
    const older=createPreferenceWriter(loadPreferences()),newer=createPreferenceWriter(loadPreferences())
    newer.save({...loadPreferences(),readingProgress:{'landform-landscapes':progress(300)}})
    older.save({...loadPreferences(),readingProgress:{'landform-landscapes':progress(250)}})
    drain()
    assert.equal(loadPreferences().readingProgress['landform-landscapes'].updatedAt,300)
    const legacy=()=>JSON.parse(disk.get(preferencesKey))
    disk.set(preferencesKey,JSON.stringify({...legacy(),favorites:[]}))
    assert.deepEqual(loadPreferences().favorites,[],'old version removed a new favorite')
    second.update('savedTopics',[]);drain()
    disk.set(preferencesKey,JSON.stringify({...legacy(),savedTopics:['world-oceans']}))
    assert.deepEqual(loadPreferences().savedTopics,['world-oceans'],'old version restored a removed topic')
    for(let i=0;i<200;i++){
      second.update('collections',[{id:'r'+i,name:'河流',places:[]}]);drain()
      second.update('collections',[]);drain()
    }
    assert.equal(disk.size,1,'only the old-compatible snapshot remains')
    failAll=true
    assert.equal(second.update('favorites',list=>[...list,'yangtze']),false)
    assert.equal(second.update('favorites',list=>[...list,'yellow-river']),false)
    assert.deepEqual(second.current().favorites,['yangtze','yellow-river'])
    assert.equal(second.importRecords(incoming),false)
    assert.equal(second.save(initial),false,'a failed import cannot report success')
    assert.deepEqual(second.current().collections,incoming.collections,'the entire import is available for export')
    assert.deepEqual(second.current().favorites,['yangtze','yellow-river'])
    assert.equal(second.update('favorites',list=>list.filter(id=>id!=='yangtze')),false)
    failAll=false
    assert.equal(second.save(initial),true)
    drain()
    assert.deepEqual(loadPreferences().favorites,['yellow-river'],'retry respects a deletion while storage was denied')
    assert.deepEqual(loadPreferences().collections,incoming.collections)
    assert.equal(disk.size,1)
  }finally{
    if(originalStorage)Object.defineProperty(globalThis,'localStorage',originalStorage);else delete globalThis.localStorage
    if(originalLocks)Object.defineProperty(navigator,'locks',originalLocks);else delete navigator.locks
  }
})

test('new saves preserve notebook pages and annotated views at the storage limit',async()=>{
  const {addSavedView}=await import('../src/lib/storage.ts')
  const views=Array.from({length:40},(_,index)=>({id:String(index),observation:index===39?'稀有地貌':''}))
  const book={id:'atlas',name:'观察册',views:['38']}
  const updated=addSavedView(views,[book],{id:'new'})
  assert.equal(updated.length,40)
  assert.deepEqual(updated.slice(-2),views.slice(-2))
  assert.equal(updated.some(view=>view.id==='37'),false)
  assert.equal(addSavedView(views,[{...book,views:views.map(view=>view.id)}],{id:'new'}),views)
})

import {sampleRoute,terrainSummary} from '../src/lib/route-profile.ts'
test('route gain, loss and covered distance exclude both sides of a terrain gap',()=>{
  const samples=[-10,0,null,70,50].map((elevation,i)=>({km:i*2,coordinate:[i,0],elevation}))
  assert.deepEqual(terrainSummary(samples),{highest:3,lowest:0,gain:10,loss:20,valid:4,maxStepKm:2,coveredKm:4})
})
test('adaptive and saved legacy profiles retain the same stops on long arcs',()=>{
  const {chuanzang}=read('tests/fixtures/route-terrain/routes.json')
  const reference=read('tests/fixtures/route-terrain/expected.json').chuanzang
  const coords=chuanzang.map(stop=>stop.coordinate)
  for(const mode of ['adaptive','legacy']){
    const samples=sampleRoute(coords,mode)
    assert.equal(samples.length,reference[mode].samples)
    assert(Math.abs(samples.at(-1).km-reference.km)<.001)
    for(const point of coords)assert.equal(samples.filter(s=>s.coordinate===point).length,1)
    assert(samples.slice(1).every((s,i)=>s.km>samples[i].km))
  }
})

import {rankDiscoveries,discoveryPage} from '../src/lib/discovery.ts'
test('discoveries respect date-line copies, exclude the current selection, and do not map concepts as points',()=>{
  const card=(id,lon,category='terrain')=>({id,coordinates:[lon,0],category})
  const places=[card('a',179),card('b',178),card('c',-179,'lakes'),card('d',178,'human'),card('far',80),
    {...card('concept',179),mapRole:'concept'}]
  const ranked=rankDiscoveries(places,undefined,[179,0],[172,-5,-170,5],true)
  assert.deepEqual(discoveryPage(ranked,0).map(place=>place.id),['a','d','c'])
  assert.deepEqual(discoveryPage(ranked,1).map(place=>place.id),['b','a','d'])
  assert(!rankDiscoveries(places,places[0],[179,0],[172,-5,190,5],true).some(p=>p.id==='a'))
  assert.deepEqual(discoveryPage([],2),[])
})

test('all curated cards have searchable syllables, including readings specific to geographic names', () => {
  const syllables = read('src/data/place-pinyin.json')
  assert.deepEqual(new Set(Object.keys(syllables)), new Set(knowledge.map(item => item.id)))
  for (const value of Object.values(syllables)) assert.match(value, /^[a-z]+( [a-z]+)*$/)
  const index = createSearchIndex(knowledge, card => [card.name, syllables[card.id]])
  for (const [query, id] of [
    ['tài háng shān', 'taihang'], ['yǎ lǔ zàng bù jiāng', 'brahmaputra'],
    ['changjiangzhongxiayoupingyuan', 'yangtze-middle-lower-plain'], ['chao hu', 'chao-lake'],
  ]) assert.equal(searchCatalog(query, index, [], [])[0].id, id)
})

test('new river cards point at real vertices and the historical Liao channel stays unbound', () => {
  const hasVertex = (id, [x,y]) => {
    const {geometry} = rivers.find(item => item.properties.id === id)
    const points = geometry.type === 'LineString' ? geometry.coordinates : geometry.coordinates.flat()
    return points.some(point => point[0] === x && point[1] === y)
  }
  const ids = read('data/research/reading-sources.json').naturalRevision.placeIds
  assert.equal(ids.length, 24)
  for (const id of ids) {
    const card = knowledge.find(item => item.id === id)
    if (id === 'liao-river') {
      assert.deepEqual(bindings[id], [])
      assert(hasVertex('river-liao', card.coordinates))
    } else if (card.category === 'rivers') {
      assert(bindings[id].some(feature => hasVertex(feature, card.coordinates)), id)
    } else {
      const areas = card.category === 'lakes' ? lakes : read('public/data/regions.geojson').features
      assert(areas.some(({properties}) => bindings[id].includes(properties.id) &&
        properties.center.every((value, index) => value === card.coordinates[index])), id)
    }
  }
  assert.deepEqual(bindings.brahmaputra, ['river-damqogkanbab','river-brahmaputra','river-dihang'])
  assert.deepEqual(bindings.salween, ['river-salween-134','river-nu','river-salween-153'])
  assert.deepEqual(bindings.indus, ['river-shiquan','river-indus'])
  assert.deepEqual(bindings['aral-sea'], ['lake-1729982865','lake-1159126555'])
})

test('reviewed river names agree in search and on the map without changing physical bindings',async()=>{
  const {namedRiver,riverNameNote}=await import('../src/lib/river-names.ts')
  const places=read('public/data/gazetteer.json').filter(p=>p.id.startsWith('river-')).map(namedRiver)
  const map=new Map(rivers.map(f=>[f.properties.id,namedRiver(f.properties)]))
  const index=createSearchIndex(places,p=>[p.name,p.nameEn,...p.aliases])
  const find=term=>searchCatalog(term,[],[],index).map(p=>p.id)
  for(const row of read('public/data/river-names.json').flatMap(group=>group.rivers)){
    assert.equal(map.get(row.id)?.name,row.name,row.id)
    assert.equal(places.find(p=>p.id===row.id)?.name,row.name,row.id)
    assert.equal(namedRiver({id:row.id,name:'old',nameEn:'mismatch'}).name,'old')
  }
  assert.deepEqual(find('瓯江'),['river-ou-886'])
  assert.equal(map.get('river-ou-486').name,'Ou')
  assert.deepEqual(find('第二松花江'),['river-dier-songhua-646'])
  assert.deepEqual(find('嫩江'),['river-nen','river-dier-songhua-967'])
  const line=id=>rivers.find(f=>f.properties.id===id).geometry.coordinates
  assert.deepEqual(line('river-nen').at(-1),line('river-dier-songhua-967')[0])
  assert.match(riverNameNote('river-yi'),/沭河/)
  assert.deepEqual(find('沂河'),[])
  for(const [query,id] of [['富春江','river-fuchun'],['滦河','river-luan'],['永定河','river-yongding'],['马泉河','river-damqogkanbab'],['狮泉河','river-shiquan']]){
    assert(find(query).includes(id),query)
  }
  const cards=createFeatureCardIndex(knowledge,bindings)
  assert.equal(cards.get('river-damqogkanbab')?.id,'brahmaputra')
  assert.equal(cards.get('river-shiquan')?.id,'indus')
})
