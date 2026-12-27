import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
function index(path, rows) {
  if (process.argv.includes('--check')) assert.deepEqual(read(path), rows, path + ' is stale')
  else writeFileSync(path, JSON.stringify(rows) + '\n')
}

// Preserve complete attribution and processing records in the source manifests.
const fields = ['id','path','kind','title','alt','caption','author','license','licenseUrl','sourceUrl','width','height','placeIds','comparison']
const media = read('src/data/reading-media.json').map(item =>
  Object.fromEntries(fields.filter(key => key in item).map(key => [key, item[key]])))
index('src/data/reading-figures.json', media)

const {note, categories, countries} = read('public/data/language-overview.json')
index('src/data/language-colors.json', {note, categories, countries: countries.map(({countryId, displayId}) => ({countryId, displayId}))})

// Browser history predates some name reviews. Restore only those corrected
// points synchronously, leaving the full city search index lazy.
const reviewedNames = read('scripts/city-name-review.json')
const cityRecords = new Map(read('public/data/auxiliary-cities.geojson').features.map(({properties}) => [properties.id, properties]))
// Identify namesakes across the entire catalogue, even when only one of
// them ranks high enough for the compact list. Country names here qualify
// the search result. They never change a city's ID, coordinate or binding.
const cityCounts = new Map()
for(const {name} of cityRecords.values())cityCounts.set(name,(cityCounts.get(name) || 0)+1)
const countryRecords = read('public/data/countries.geojson').features.map(f=>f.properties)
const countryKeys = new Map([['China','country-chn'],['Guinea Bissau','country-gnb'],['Congo (Kinshasa)','country-cod']])
const hints = {}
for(const {id,name,country} of cityRecords.values()){
  if(cityCounts.get(name)<2)continue
  const key = countryKeys.get(country)
  const matches = countryRecords.filter(p=>key ? p.id===key : p.nameEn===country)
  assert.equal(matches.length,1,'Check country label for '+id)
  hints[id] = key==='country-chn'?'中国':matches[0].name
}
const common = [...cityRecords.values()]
  .filter(city => city.rank <= 3 && city.center)
  .sort((a,b) => a.rank - b.rank)
  .map(({id,name,center}) => ({id,name,center}))
index('src/data/route-cities.json',{common,hints})
index('src/data/reviewed-cities.json', Object.entries(reviewedNames).map(([id, review]) => {
  const city = cityRecords.get('city-ne-' + id)
  assert.equal(city?.name, review.name, 'Rebuild corrected city ' + id)
  return city
}))

// Keep searchable metadata synchronous. Explanations and citations are bundled
// with the lazy panels that display them, never fetched from a second service.
const cards = read('src/data/knowledge.json')
const cardFacts = {}
const cardNotes = {}
const cardIndex = cards.map(({formation, facts, location, connections, sources, sections, questions, mapObservations, ...card}) => {
  // The two-place comparison uses the same facts, without opening the full
  // card or loading every passage, observation and citation.
  cardFacts[card.id] = {formation, facts}
  const group = cardNotes[card.category] ??= {}
  group[card.id] = {location, connections, sources, sections, questions, ...(mapObservations ? {mapObservations} : {})}
  return card
})
assert.deepEqual(cardIndex.map(card => ({...card, ...cardFacts[card.id], ...cardNotes[card.category][card.id]})), cards)
index('src/data/place-index.json', cardIndex)
index('src/data/place-facts.json', cardFacts)
const directory = 'src/data/place-notes'
if (!process.argv.includes('--check')) mkdirSync(directory, {recursive: true})
const files = Object.keys(cardNotes).map(category => {
  assert.match(category, /^[a-z]+$/)
  const file = 'places-' + category + '.json'
  index(directory + '/' + file, cardNotes[category])
  return file
})
assert.deepEqual(readdirSync(directory).filter(name=>name.endsWith('.json')).sort(), files.sort())

const bindings = read('src/data/feature-bindings.json')
// The relief layer needs the labels. Only selections and topic overlays
// need the Natural Earth polygons. Keep the geometry type for the data card.
const curatedIds = new Set(cards.flatMap(card => bindings[card.id] || []))
const regionKinds = new Set(['range','mountain','plateau','basin','desert','plain'])
const labels = read('public/data/regions.geojson').features
  .filter(({properties:p}) => regionKinds.has(p.kind) && /[\u3400-\u9fff]/.test(p.name) && !curatedIds.has(p.id) && p.center)
  .map(({properties:{id,name,nameEn,center,rank,minZoom,kind,subkind},geometry}) =>
    ({id,name,nameEn,center,rank,minZoom,kind,subkind,geometryType:geometry.type}))
assert.equal(new Set(labels.map(label => label.id)).size, labels.length)
index('src/data/region-labels.json', labels)

// These labelled river stops use the exact vertex selected in the card's
// basin observation. Keep the general gazetteer locators separately available.
const riverStops = {'han-river':'汉中段', 'wei-river':'西安附近'}
index('src/data/route-river-points.json', Object.entries(riverStops).map(([id, section]) => {
  const card = cards.find(item => item.id === id)
  assert.equal(card?.category, 'rivers')
  assert.equal(bindings[id]?.length, 1, id + ' needs one verified channel')
  assert.deepEqual(card.mapObservations?.find(o => o.layer === 'basins')?.camera.center, card.coordinates, id)
  return {id:bindings[id][0], name:card.name + '（' + section + '）', aliases:[card.name, ...card.aliases], center:card.coordinates}
}))

const topics = read('src/data/topics.json')
// The catalogue only renders cover thumbnails. Captions, licences, figure
// comparisons and map links belong to the on-demand reader and map guide.
const directoryCovers = read('data/reading/explore/previews.json')
const previews = topics.map(topic=>{
  const {cover,original,sha256,native} = directoryCovers[topic.id]
  const entry = media.find(m=>m.id===cover)
  const path = native ? entry.path : 'media/previews/'+cover+'.webp'
  const hash = file=>createHash('sha256').update(readFileSync('public/'+file)).digest('hex')
  assert.equal(hash(entry.path),original,'Regenerate thumbnails: '+cover)
  if(native) assert.equal(cover,topic.reading.coverId)
  else assert.equal(hash(path),sha256,'Invalid thumbnail: '+cover)
  return {id:topic.id, path, alt:entry.alt, mediaId:cover, isMap:entry.path.endsWith('.svg')}
})
index('src/data/topic-covers.json', previews)
// Search and place cards share a small table of valid, local stops. Derive
// the repetitive entries from the same station and province IDs as the maps.
const explore=id=>read('data/reading/explore/'+id+'.json')
const aliases=explore('aliases')
for(const {id} of read('data/reading/field-studies/index.json')){
  assert(!Object.hasOwn(aliases,id),'Conflicting chapter aliases for '+id)
  aliases[id]=read('data/reading/field-studies/'+id+'.json').aliases
}
index('src/data/chapter-aliases.json',aliases)
const destinations=explore('destinations')
const places=new Set(cards.map(c=>c.id))
for(const [id,{label}] of Object.entries(explore('yangtze').stations)){
  const han=['hanzhong','ankang','danjiangkou','xiangyang'].includes(id)
  destinations.yangtze.push({label,terms:[label],places:id==='chongqing'?[id]:[],hash:(han?'route=han&':'')+'stop='+id})
}
destinations.provinces=explore('provinces').items.map(({id,name})=>{
  const card=cards.find(c=>c.id===id)
  const short=card.name.split('：')[0]
  return {label:name,terms:[...new Set([name,short])],places:[id],hash:'mode=pair&a='+id}
})
assert.deepEqual(new Set(Object.keys(destinations)),new Set(explore('stories').map(s=>s.id)))
const targets=[]
for(const [story,links] of Object.entries(destinations)){
  const seen=new Set()
  for(const {label,terms,places:ids=[],hash=''} of links){
    assert(terms.length&&label)
    for(const term of terms){assert(term&&!seen.has(term),'Duplicate search destination: '+story+'/'+term);seen.add(term)}
    for(const id of ids)assert(places.has(id),'Missing card: '+id)
    assert(!hash||/^[a-z]+=[\w.-]+(?:&[a-z]+=[\w.-]+)*$/.test(hash),'Invalid state '+hash)
    targets.push({story,label,terms,places:ids,hash})
  }
}
// These are reading links from specific city points. Never infer locations
// from a substring (e.g. the river 黑河 and the city 黑河) or attach geometry.
const climateSites=new Map(read('public/data/learning-climate.json').places.map(p=>[p.id,p]))
const curatedCities=new Map()
for(const card of cards.filter(c=>c.cityId)){
  const city=cityRecords.get(card.cityId)
  assert(city&&city.name===card.name&&city.country===card.country,card.id+' exact city reference')
  assert.deepEqual(card.coordinates,city.center)
  assert(!curatedCities.has(city.id),'Duplicate city '+city.id)
  curatedCities.set(city.id,card.id)
}
const linked=new Set()
for(const {city,name,country,station,links} of explore('city-story-links')){
  const place=cityRecords.get(city)
  assert(place&&place.name===name&&place.country===country,'Check story city '+city)
  if(station){
    const site=climateSites.get(station)
    assert(site?.name===name&&site.coordinates.every((n,i)=>Math.abs(n-place.center[i])<0.6),'Check climate site '+station)
  }
  const ids=station?[city,station]:[city]
  if(curatedCities.has(city))ids.push(curatedCities.get(city))
  for(const [story,hash] of Object.entries(links)){
    const target=targets.find(t=>t.story===story&&t.hash===hash&&t.terms.includes(name))
    assert(target,'Check stop for '+city+' / '+story)
    for(const id of ids){
      const key=id+'#'+story
      assert(!linked.has(key),'Duplicate place link '+key)
      linked.add(key)
      target.places.push(id)
    }
  }
}
index('src/data/story-destinations.json',targets)
// The start page needs titles, stop IDs and chapter names. Detailed module
// text belongs to just one map guide. Full-text search is opt-in.
const guides = {}
const passages = {}
const guideDir = 'public/reading/guides'
if (!process.argv.includes('--check')) mkdirSync(guideDir, {recursive:true})
const topicIndex = topics.map(({mapGuide, sections, sources, takeaway, modules, geometryNote, reading, ...topic}) => {
  const descriptions = {}
  const explanations = {}
  const summaries = modules.map(({detail,description,...entry}) => {
    if (detail !== undefined) explanations[entry.id] = detail
    descriptions[entry.id] = description
    return entry
  })
  const {highlights,...metadata} = reading
  const guide = {mapGuide,sections,sources,takeaway,explanations,descriptions,geometryNote,highlights}
  assert.deepEqual({...topic,mapGuide,sections,sources,takeaway,geometryNote,reading:{...metadata,highlights},
    modules:summaries.map(entry=>({...entry,description:guide.descriptions[entry.id],
      ...(Object.hasOwn(explanations,entry.id)?{detail:explanations[entry.id]}:{})}))},
    topics.find(t=>t.id===topic.id))
  const path = 'reading/guides/'+topic.id+'.json'
  index('public/'+path,guide)
  guides[topic.id] = {path,sha256:createHash('sha256').update(readFileSync('public/'+path)).digest('hex')}
  const article = read('public/reading/topics/'+topic.id+'.json')
  // Keep verbatim passages for context and snippets, without metadata or URLs.
  const paragraphs = article.sections.map(s=>s.paragraphs.join('\n'))
  const extra = Object.values(descriptions).filter(text=>!paragraphs.some(p=>p.includes(text)))
  const supplementary = {introduction:'主题概览'}
  for (const s of article.sections) {
    if(!metadata.chapters.some(c=>c.id===s.id))supplementary[s.id]=s.title
  }
  passages[topic.id] = {
    chapters:{introduction:article.introduction,...Object.fromEntries(article.sections.map((s,i)=>[s.id,paragraphs[i]]))},
    supplementary,extra:extra.join('\n')
  }
  const activities = article.sections.filter(s=>s.activity).map(s=>({kind:s.activity,sectionId:s.id}))
  return {...topic, reading:{...metadata,updatedAt:article.updatedAt,...(activities.length?{activities}:{})}, modules:summaries}
})
assert.deepEqual(readdirSync(guideDir).filter(name=>name.endsWith('.json')).sort(),Object.keys(guides).map(id=>id+'.json').sort())
index('src/data/topic-index.json', topicIndex)
index('src/data/topic-guides.json', guides)
index('public/data/topic-passages.json', passages)

// Let the standalone gallery link to the experiments without importing
// geocoding, card data or any article body.
const activityTitles = read('data/reading/explore/activities.json')
const experiments = Object.entries(activityTitles).map(([kind,name])=>({
  kind,name,links:topicIndex.flatMap(topic=>(topic.reading.activities??[])
    .filter(a=>a.kind===kind)
    .map(a=>({topic:topic.id,title:topic.title,chapter:a.sectionId})))
}))
assert(experiments.every(a=>a.links.length))
index('src/data/interaction-index.json',experiments)

// Map objects bound to a curated card are excluded from the raw search list.
// Keep each province's full official name as a search term on that same card.
const provinces=read('public/data/learning-provinces.geojson').features
const provinceNames=Object.fromEntries(provinces.map(({properties:p})=>[p.id,p.name]))
assert.equal(Object.keys(provinceNames).length,34)
index('src/data/province-names.json',provinceNames)

// Once a feature has a card it no longer appears as a raw result. Keep only
// the additional names of explicitly bound features, never the full gazetteer.
const wanted=new Set(Object.values(bindings).flat())
const features=new Map()
for(const name of ['gazetteer.json','china-reference-regions.geojson','landform-reference-regions.geojson','marine-reference-regions.geojson','strait-reference-regions.geojson','theme-peaks.geojson']){
  const data=read('public/data/'+name)
  for(const row of data.features??data){
    const place=row.properties??row
    if(wanted.has(place.id))features.set(place.id,place)
  }
}
const rivers=new Map(read('public/data/river-names.json').flatMap(group=>group.rivers.map(row=>[row.id,row])))
const additionalNames={}
const pinyin=read('src/data/place-pinyin.json')
const key=s=>s.toLowerCase().normalize('NFKD').replace(/[\s\-_'’().,·]/g,'')
for(const card of cards){
  const original=[card.name,card.englishName,...card.aliases,...card.tags??[],pinyin[card.id]].filter(Boolean).map(key)
  const names=new Map()
  for(const id of bindings[card.id]??[]){
    if(provinceNames[id])continue
    const feature=features.get(id)
    assert(feature,'Unknown search binding '+id)
    const review=rivers.get(id)
    if(review)assert.equal(feature.nameEn,review.original,'Stale river translation for '+id)
    const values=[review?.name,feature.name,feature.nameEn,...feature.aliases??[]].filter(Boolean)
    for(const value of values){
      if(review?.discard?.includes(value))continue
      for(const term of value.split('|').map(s=>s.trim())){
        if(!term||review?.discard?.includes(term))continue
        const normalized=key(term)
        // A substring already works. Promoting it to an exact match can
        // displace an unrelated card (e.g. Qinghai province vs Qinghai Hu).
        if(!original.some(s=>s.includes(normalized)))names.set(normalized,term)
      }
    }
  }
  if(names.size)additionalNames[card.id]=[...names.values()]
}
index('src/data/bound-place-names.json',additionalNames)
