import {readFileSync, writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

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
index('src/data/reviewed-cities.json', Object.entries(reviewedNames).map(([id, review]) => {
  const city = cityRecords.get('city-ne-' + id)
  assert.equal(city?.name, review.name, 'Rebuild corrected city ' + id)
  return city
}))

// Keep searchable metadata synchronous. Explanations and citations are bundled
// with the lazy panels that display them, never fetched from a second service.
const cards = read('src/data/knowledge.json')
const cardNotes = {}
const cardIndex = cards.map(({sections, questions, ...card}) => {
  cardNotes[card.id] = {sections, questions}
  return card
})
assert.deepEqual(cardIndex.map(card => ({...card, ...cardNotes[card.id]})), cards)
index('src/data/place-index.json', cardIndex)
index('src/data/place-notes.json', cardNotes)

const topics = read('src/data/topics.json')
const guides = {}
const topicIndex = topics.map(({mapGuide, sections, sources, takeaway, modules, ...topic}) => {
  const explanations = {}
  const summaries = modules.map(({detail, ...entry}) => {
    if (detail !== undefined) explanations[entry.id] = detail
    return entry
  })
  guides[topic.id] = {mapGuide, sections, sources, takeaway, explanations}
  return {...topic, modules: summaries}
})
assert.deepEqual(topicIndex.map(({modules, ...topic}) => {
  const {explanations, ...guide} = guides[topic.id]
  return {...topic, ...guide, modules: modules.map(entry => Object.hasOwn(explanations, entry.id)
    ? {...entry, detail: explanations[entry.id]} : entry)}
}), topics)
for (const topic of topicIndex) {
  if (topic.reading) topic.reading.updatedAt = read('public/reading/topics/'+topic.id+'.json').updatedAt
}
index('src/data/topic-index.json', topicIndex)
index('src/data/topic-guides.json', guides)

// Map objects bound to a curated card are excluded from the raw search list.
// Keep each province's full official name as a search term on that same card.
const provinces=read('public/data/learning-provinces.geojson').features
const provinceNames=Object.fromEntries(provinces.map(({properties:p})=>[p.id,p.name]))
assert.equal(Object.keys(provinceNames).length,34)
index('src/data/province-names.json',provinceNames)

// Once a feature has a card it no longer appears as a raw result. Keep only
// the additional names of explicitly bound features, never the full gazetteer.
const bindings=read('src/data/feature-bindings.json')
const wanted=new Set(Object.values(bindings).flat())
const features=new Map()
for(const name of ['gazetteer.json','china-reference-regions.geojson','landform-reference-regions.geojson','marine-reference-regions.geojson','theme-peaks.geojson']){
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
