import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {cardSearchNames} from '../src/lib/card-search.ts'
import {cityNames,cityPlaces} from '../src/lib/city-search.ts'
import {namedRiver} from '../src/lib/river-names.ts'
import {withPlaceFacts} from '../src/lib/place-facts.ts'
import {loadPlaceGroup} from '../src/lib/place-groups.ts'
import {withPlaceNotes} from '../src/lib/place-notes.ts'
import {createFeatureCardIndex,createSearchIndex,keepSearchChoice,normalize,searchCatalog} from '../src/lib/search.ts'

const read=path=>JSON.parse(readFileSync(path,'utf8'))
const knowledge=read('src/data/place-index.json')
const bindings=read('src/data/feature-bindings.json')
const owners=createFeatureCardIndex(knowledge,bindings)
const curated=createSearchIndex(knowledge,cardSearchNames)
const catalogue=read('public/data/gazetteer.json').map(namedRiver)
const raw=createSearchIndex(catalogue.filter(p=>!owners.has(p.id)),p=>[p.name,p.nameEn,...p.aliases||[]])
const climate=createSearchIndex(read('public/data/learning-climate.json').places,p=>[p.name])
const cities=createSearchIndex(cityPlaces(read('public/data/auxiliary-cities.geojson')),cityNames)
const withCities=[...raw,...cities]

test('the map index, comparison and complete cards keep every authored field and source',async()=>{
  const originals=read('src/data/knowledge.json')
  assert.equal(knowledge.length,originals.length)
  for(const [i,card] of knowledge.entries()){
    const source=originals[i]
    assert.equal(card.id,source.id)
    for(const key of ['formation','facts','location','sources','connections','questions','sections','mapObservations'])
      assert.equal(Object.hasOwn(card,key),false,card.id+' loaded '+key+' in the search index')
    const comparison=withPlaceFacts(card)
    assert.deepEqual(comparison,{...card,formation:source.formation,facts:source.facts})
    const pending=loadPlaceGroup(card)
    assert.equal(loadPlaceGroup(comparison),pending)
    const group=await pending
    assert.deepEqual(withPlaceNotes(card,group),source)
    assert.deepEqual(withPlaceNotes(comparison,group),source)
  }
  const feature={...originals[0],id:'feature-only',sources:[],facts:[]}
  assert.equal(loadPlaceGroup(feature),undefined)
  assert.equal(withPlaceNotes(feature),feature)
  assert.equal(withPlaceFacts(feature),feature)
})

test('every explicitly bound feature retains its searchable names on the owning card',()=>{
  const deployed=new Map(catalogue.map(p=>[p.id,p]))
  for(const layer of ['learning-provinces','china-reference-regions','landform-reference-regions','marine-reference-regions','strait-reference-regions','theme-peaks']){
    for(const {properties} of read('public/data/'+layer+'.geojson').features)deployed.set(properties.id,properties)
  }
  const byCard=new Map(curated.map(entry=>[entry.value.id,entry.terms]))
  for(const [id,owner] of owners){
    const p=deployed.get(id)
    assert(p,id)
    const terms=byCard.get(owner.id)
    for(const text of [p.name,p.nameEn,...p.aliases||[]].filter(Boolean)){
      for(const name of text.split('|')){
        assert(terms.some(term=>term.includes(normalize(name))),id+' → '+owner.id+' missing '+name)
      }
    }
  }
})

test('searching an upstream name or a single lake opens its complete curated entry',()=>{
  const find=query=>searchCatalog(query,curated,climate,withCities)
  for(const [query,id] of [
    ['狮泉河','indus'],['Shiquan','indus'],['Maquan','brahmaputra'],['Damqogkanbab','brahmaputra'],
    ['Taihang Mts.','taihang'],['Hongze Hu','hongze-lake'],['Northern Aral Sea','aral-sea'],
    ['Southern Aral Sea','aral-sea'],['Lake Superior','great-lakes'],['Qinghai','qinghai'],
  ])assert.equal(find(query)[0]?.id,id,query)
  assert.deepEqual(find('沂河'),[],'discarded translations must not return')
  assert(!find('辽河').some(place=>place.id==='indus'))
  assert(!find('尼日尔河').some(place=>place.id==='country-ner'))
})

test('a late city index cannot redirect Enter when the chosen reference falls below the result limit',()=>{
  const before=searchCatalog('昌',curated,climate,raw)
  const item=before.find(p=>p.name==='南昌'&&p.id.startsWith('climate-place-'))
  assert(item)
  const choice={item,index:before.indexOf(item)}
  const after=searchCatalog('昌',curated,climate,withCities)
  assert(!after.some(p=>p.id===item.id))
  const retained=keepSearchChoice(after,choice)
  assert.equal(retained.results[retained.index],item)
  const moved=keepSearchChoice([after[0],item],choice)
  assert.equal(moved.index,1)
  assert.equal(moved.results.length,2)
  assert.deepEqual(keepSearchChoice(after,null),{results:after,index:0})
})
