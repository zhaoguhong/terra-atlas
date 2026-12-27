import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {waterways,downstream,closestReach,surfaceDistance,position,resolveView,relief} from '../src/explore/river.ts'
import {indexPassages,makeTopicIndex,matchingStories,searchTopics,topicTerm} from '../src/lib/topic-search.ts'
import {filterHash,readFilters} from '../src/lib/directory-link.ts'
import topics from '../src/data/topic-index.json' with {type:'json'}
import cards from '../src/data/knowledge.json' with {type:'json'}
import passages from '../public/data/topic-passages.json' with {type:'json'}
import stories from '../data/reading/explore/stories.json' with {type:'json'}
import guides from '../src/data/topic-guides.json' with {type:'json'}
import {createHash} from 'node:crypto'

const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const network=JSON.parse(read('public/explore-data/yangtze/reaches.geojson'))
const rivers=waterways(network)
const records=makeTopicIndex(topics,new Map(cards.map(card=>[card.id,card])))
const full=indexPassages(passages)
const search=q=>searchTopics(records,q,full,passages)

test('two directed river paths use the same exact confluence node and downstream vertices',()=>{
  const nodes=new Map()
  for(const {geometry,properties:{from,to,km}} of network.features){
    assert.equal(geometry.type,'LineString')
    assert.ok(km>0)
    assert.notEqual(from,to)
    for(const [id,coord] of [[from,geometry.coordinates[0]],[to,geometry.coordinates.at(-1)]]){
      if(nodes.has(id))assert.deepEqual(nodes.get(id),coord,id+' would break connectivity')
      nodes.set(id,coord)
    }
  }
  assert.equal(nodes.size,18)
  assert.equal(network.features.length,nodes.size-1)
  assert.equal(new Set(rivers.markers.map(s=>s.id)).size,nodes.size)
  for(const mark of rivers.markers)assert.deepEqual([mark.lon,mark.lat],nodes.get(mark.id))
  const tail=route=>route.points.slice(route.points.findIndex(p=>p.x===rivers.junction.x&&p.y===rivers.junction.y)).map(p=>[p.lon,p.lat])
  assert.ok(tail(rivers.main).length>100)
  assert.deepEqual(tail(rivers.main),tail(rivers.han))
  assert.ok(Math.abs(rivers.main.total-6154.244)<1e-5)
  assert.ok(Math.abs(rivers.han.total-2436.858)<1e-5)
  assert.equal(downstream(rivers,'hanzhong','yichang'),null)
  assert.equal(downstream(rivers,'wuhan','xiangyang'),null)
  assert.equal(downstream(rivers,'xiangyang','nanjing').branch,'han')
  assert.equal(downstream(rivers,'wuhan','hukou').markers.length,2)
})

test('display distance, pointer selection and geographic coordinates stay consistent at river bends',()=>{
  for(const channel of [rivers.main,rivers.han]){
    const {points,markers,total}=channel
    assert.equal(position(channel,-100),points[0])
    assert.equal(position(channel,total+100),points.at(-1))
    for(let i=0;i<points.length;i++){
      const p=points[i]
      assert.ok(p.x>=0&&p.x<=relief.width&&p.y>=0&&p.y<=relief.height)
      if(i)assert.ok(p.km>points[i-1].km&&p.px>points[i-1].px,'no duplicate vertices')
    }
    for(const [i,m] of markers.entries()){
      const p=position(channel,m.km)
      assert.ok(surfaceDistance(m,p)<1e-7)
      if(i)assert.ok(surfaceDistance(markers[i-1],m)<m.km-markers[i-1].km)
    }
    for(let i=0;i<=40;i++){
      const km=total*i/40,point=position(channel,km)
      const hit=closestReach(channel,point)
      assert.ok(hit.distance<1e-6&&Math.abs(hit.km-km)<1e-5)
    }
  }
  const view=hash=>resolveView(rivers,new URLSearchParams(hash))
  assert.equal(view('stop=ankang').branch,'han')
  assert.equal(view('stop=danjiangkou&km=NaN').station.id,'danjiangkou')
  assert.equal(view('route=han&km=9000').station.id,'estuary')
  assert.equal(view('route=other&stop=unknown&km=-1').station.id,'tuotuo')
})

test('topic aliases and activities lead to unique sections even before the body arrives',()=>{
  assert.equal(topicTerm('秦岭 — 淮河'),topicTerm('秦岭－淮河'))
  assert.equal(matchingStories('长江')[0].id,'yangtze')
  assert.equal(matchingStories('胡焕庸线')[0].id,'population')
  assert.equal(searchTopics(records,'四大盆地')[0].jumps[0].id,'part-china-basins')
  assert.equal(searchTopics(records,'秦岭—淮河')[0].jumps[0].id,'part-china-north-south')
  for(const story of stories){
    const result=searchTopics(records,story.title).find(r=>r.topic.id===story.topic)
    assert.ok(result?.jumps.some(c=>c.id===story.chapter),story.id)
  }
  for(const q of ['长江','喀斯特','胡焕庸线','地球','秦岭','四大盆地','青藏高原','卫星']){
    const hits=search(q)
    assert.ok(hits.length)
    for(const {topic,jumps} of hits){
      assert.equal(new Set(jumps.map(j=>j.id)).size,jumps.length)
      assert.ok(jumps.every(j=>Object.hasOwn(passages[topic.id].chapters,j.id)))
    }
  }
  assert.equal(search('   ').length,topics.length)
  assert.equal(search('？？').length,0)
})

test('full-text matches keep the original spelling, paragraph number and original line breaks',()=>{
  assert.equal(indexPassages(passages),full)
  for(const q of ['南水北调中线','南水 北调中线','南水北调“中线”']){
    const [direct,{topic,jumps:[hit]}]=search(q)
    assert.equal(direct.topic.id,'beijing-water')
    assert.equal(direct.jumps[0].id,'canal')
    assert.equal(topic.id,'china-rivers')
    assert.equal(hit.id,'china-rivers-module-water-transfer')
    assert.equal(hit.excerpt.match,'南水北调中线')
    assert.equal(hit.paragraph,0)
  }
  const [row]=records
  const id=row.chapters[0].id
  const sample={[row.topic.id]:{chapters:{[id]:'长白山有天池。\n岸边可以看见 São Paulo 的示意图。'},extra:''}}
  const run=q=>searchTopics([row],q,indexPassages(sample),sample)
  assert.equal(run('天池岸边').length,0)
  const hit=run('saopaulo')[0].jumps[0]
  assert.equal(hit.paragraph,1)
  assert.equal(hit.excerpt.match,'São Paulo')
})

test('directory sharing round-trips Chinese, reserved characters and filters, and rejects invalid options',()=>{
  const groups=[{id:'water'}]
  const chosen={scope:'china',group:'water',onlyActivities:true,query:'长江 #1 & 2 + ?'}
  assert.deepEqual(readFilters(filterHash(chosen),groups),chosen)
  assert.deepEqual(readFilters('#scope=no&group=toString&activities=0',groups),{
    scope:'all',group:'all',onlyActivities:false,query:''
  })
  assert.equal(filterHash(readFilters('',groups)),'')
  assert.equal(readFilters('#q='+'江'.repeat(1000),groups).query.length,256)
})

test('map descriptions and entire chapters are absent from the small index but recoverable by exact content hash',()=>{
  for(const topic of topics){
    const {path,sha256}=guides[topic.id]
    const payload=read('public/'+path)
    assert.equal(createHash('sha256').update(payload).digest('hex'),sha256)
    assert.ok(JSON.parse(payload).mapGuide)
    assert.ok(!topic.mapGuide&&!topic.sections&&!topic.reading.highlights)
    const article=JSON.parse(read('public/reading/topics/'+topic.id+'.json'))
    for(const s of article.sections){
      assert.equal(passages[topic.id].chapters[s.id],s.paragraphs.join('\n'))
    }
  }
})

import {choose,drawProvinces,fieldSize,harvest,lastYear,metrics,pickRegion,shade,years,width,height} from '../src/explore/grain/model.ts'
import comparisons from '../data/reading/explore/grain.json' with {type:'json'}

test('grain: 217 region-years have unique visible IDs, matching chapters and consistent rounding',()=>{
  const shapes=drawProvinces(JSON.parse(read('public/data/learning-provinces.geojson')))
  const ids=shapes.map(s=>s.id)
  const chapters=JSON.parse(read('public/reading/topics/china-provinces.json')).sections.map(s=>s.id)
  assert.equal(new Set(ids).size,34)
  for(const {x,y,d} of shapes){
    assert(x>0&&x<width&&y>0&&y<height)
    assert.match(d,/^M[\d.,LZM]+Z$/)
  }
  assert.deepEqual(years.map(r=>r.year),[2020,2021,2022,2023,2024,2025,2026])
  for(const year of years){
    const rows=Object.values(year.regions)
    assert.equal(new Set(rows.map(r=>r.id)).size,31)
    assert.deepEqual(ids.filter(id=>!year.regions[id]).sort(),['province-cn-71','province-cn-81','province-cn-82'])
    for(const row of rows){
      assert(chapters.includes('province-'+row.id))
      assert(cards.some(card=>card.id===row.id))
      const [area,output,rate]=row.values
      const e=year.year===2020?.5:.05
      assert((area-e)*(rate-e)/10000<=output+e)
      assert((area+e)*(rate+e)/10000>=output-e)
    }
    for(const season of [true,false]){
      const parts=harvest(year,season)
      assert.equal(parts.length,season?3:6)
      assert(parts.every(p=>p.value>0))
      assert(Math.abs(parts.reduce((sum,p)=>sum+p.share,0)-1)<.0001)
    }
    const {a,b}=choose(new URLSearchParams({year:String(year.year)}))
    assert(a.values[1]>b.values[1]&&a.values[2]<b.values[2])
    for(const {pair} of comparisons.comparisons)for(const id of pair)assert(rows.some(r=>r.id===id))
    for(const metric of metrics)for(const cut of metric.stops){
      assert.notEqual(shade(cut-.1,metric),shade(cut,metric))
      assert.equal(shade(cut+.1,metric),shade(cut,metric))
    }
  }
})

test('grain: equal planted areas compare yield in tonnes and invalid links cannot create duplicate pins',()=>{
  const {a,b,record}=choose(new URLSearchParams('year=x&metric=oops&a=__proto__&b=heilongjiang'))
  assert.equal(record,lastYear)
  assert.deepEqual([a.id,b.id],['heilongjiang','xinjiang'])
  assert.deepEqual(pickRegion(a,b,'a',b.id),{a:b.id,b:a.id,pick:'b'})
  const one=fieldSize(a,b,true),two=fieldSize(b,a,true)
  assert.equal(one.width,two.width)
  assert(Math.abs(two.amount-one.amount-254.57)<.00001)
  assert.equal(fieldSize(a,b,false).amount,8460.7)
  assert(fieldSize(a,b,false).width>fieldSize(b,a,false).width)
})

import {lines, extremes, firstReach, nearest, offshore, offshoreMax, offshorePosition, shoreOffset,
  atLongitude, geography} from '../src/components/reading-labs/seaModel.ts'
import ocean from '../data/reading/explore/ocean-profiles.json' with {type:'json'}

test('ETOPO profiles preserve cell centres, cardinal direction and reported crossing depths',()=>{
  assert.equal(Object.values(lines).reduce((sum,line)=>sum+line.heights.length,0),4725)
  for(const line of Object.values(lines)){
    const n=line.heights.length-1
    assert(Math.abs((line.lat*60)%1-.5)<.00001)
    assert.equal(nearest(line,2),n)
    assert.equal(nearest(line,-1),0)
    assert(Math.abs(atLongitude(line,n)-line.west-n/60)<1e-8)
    if(line!==lines.taiwan)assert(line.heights.every(h=>h<0))
    if([lines.atlantic,lines.pacific].includes(line))continue
    const map=geography(line===lines.taiwan)
    assert(map.y(line.lat)>0&&map.y(line.lat)<map.height)
    assert(map.x(line.west)>0&&map.x(atLongitude(line,n))<300)
  }
  const crossings=ocean.shelf.areas.map(({id,mean,scale})=>{
    const line=lines[id],first=firstReach(line,mean)
    assert(first>0&&-line.heights[first]>=mean)
    assert(line.heights.slice(0,first).every(h=>-h<mean))
    assert(-line.heights[extremes(line).deepest]<scale)
    return Math.round(first*line.stepKm)
  })
  assert.deepEqual(crossings,[65,206,486,129])
  assert.equal(lines.pacific.heights[extremes(lines.pacific).deepest],-10541)
  assert.equal(lines.atlantic.heights[extremes(lines.atlantic).highest],-2073)
})
test('Taiwan transect measures both sides from the first wet/dry midpoint with symmetric samples',()=>{
  const {heights,stepKm}=lines.taiwan
  const {west:left,east:right}=offshore(0)
  assert(heights.slice(left+1,right).every(h=>h>=0))
  for(let n=0;n<=offshoreMax;n++){
    const {west,east,km}=offshore(n)
    assert.equal(left-west,east-right)
    assert(heights[west]<0&&heights[east]<0)
    assert.equal(km,(n+.5)*stepKm)
    assert.equal(offshorePosition(km),n)
    assert.equal(shoreOffset(west),n)
    assert.equal(shoreOffset(east),n)
  }
  const {west,east}=offshore(offshorePosition(40))
  assert.deepEqual([heights[west],heights[east]],[-106,-4766])
})

import {layoutOutlines,outlineShape} from '../src/components/reading-labs/ProvinceSizeModel.ts'
import comparison from '../data/reading/explore/province-size.json' with {type:'json'}

test('province areas agree with independent spherical geometry and both layouts use one scale',()=>{
  const features=path=>JSON.parse(readFileSync('public/data/'+path+'.geojson')).features
  const provinces=new Map(features('learning-provinces').map(f=>[f.properties.code,outlineShape(f)]))
  const countries=new Map(features('countries').filter(f=>comparison.countries.includes(f.properties.id.slice(8)))
    .map(f=>[f.properties.id.slice(8),outlineShape(f)]))
  assert.equal(provinces.size,34)
  assert.equal(countries.size,comparison.countries.length)
  // Independent calculations using pyproj.Geod(a=6371008.8,f=0) on each oriented ring.
  for(const [id,area] of [['33',101451.10954],['44',175858.18771],['51',485324.11052],['65',1628135.9958],
    ['82',27.58139],['fra',537087.83327],['isl',100903.71742],['irn',1623134.67326],['grl',2154100.95319]]){
    assert(Math.abs((provinces.get(id)??countries.get(id)).area-area)<.001,id+' spherical area')
  }
  for(const {code,country} of comparison.pairs)assert(provinces.has(code)&&countries.has(country))
  for(const shape of [...provinces.values(),...countries.values()]){
    assert(shape.area>0&&shape.path.endsWith('Z')&&!/NaN|Infinity/.test(shape.path))
  }
  for(const a of provinces.values())for(const b of countries.values())for(const apart of [false,true]){
    const {left,right,bar,width,height}=layoutOutlines(a,b,apart)
    assert(bar>0&&bar<=width/4&&height>Math.max(a.height,b.height))
    assert(Math.abs(left)+a.width/2<width/2&&Math.abs(right)+b.width/2<width/2)
    assert(apart?left+a.width/2<right-b.width/2:left===0&&right===0)
  }
})
