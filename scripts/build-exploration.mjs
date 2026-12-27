// Connect editorial sources, data locks, directory shortcuts and interactive routes.
// Normal builds check the published copies without fetching any remote archives.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const check=process.argv.includes('--check')
const directory='data/reading/explore'
const json=path=>JSON.parse(readFileSync(path,'utf8'))
const input=id=>json(join(directory,id+'.json'))
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
function verify(file,expected){
  assert.match(expected,/^[a-f0-9]{64}$/,file)
  assert.equal(sha(file),expected,'Check the source or rebuild '+file)
}
function validateFiles(files){
  for(const [file,digest] of Object.entries(files)){
    // External inputs are checked by each data rebuild. The static site
    // build verifies the bundled files offline and requires a full input lock.
    if(file.startsWith('data/raw/')||file.startsWith('https://')){
      assert.match(digest,/^[a-f0-9]{64}$/,file)
      if(file.startsWith('https://'))assert(new URL(file).hostname)
    }else verify(file,digest)
  }
}
function publish(path,data){
  const formatted=JSON.stringify(data,null,2)+'\n'
  if(check){
    const current=readFileSync(path,'utf8')
    if(current!==formatted){
      const previous=JSON.parse(current)
      const changed=['inputs','files'].flatMap(section=>Object.keys(data[section]).filter(file=>previous[section]?.[file]!==data[section][file]))
      throw new Error(path+' is stale. Run npm run reading:build'+(changed.length?' after changes to '+changed.join(', '):''))
    }
  }
  else writeFileSync(path,formatted)
}

const works=input('stories')
const series=input('series')
const readingLinks=input('reading-links')
const aliases=json('src/data/chapter-aliases.json')
const activities=input('activities')
const directoryCovers=input('previews')
const smallFigures=input('inline-previews')
const media=json('src/data/reading-figures.json')
for(const [id,info] of Object.entries(smallFigures)){
  const item=media.find(m=>m.id===id)
  assert(item?.kind==='illustration'&&info.width===560&&item.width>info.width)
  assert.equal(info.path,'media/previews/'+id+'.webp')
  verify('public/'+item.path,info.original)
  verify('public/'+info.path,info.sha256)
}
const covers=input('story-covers')
const topics=json('src/data/topic-index.json')
const stops=json('src/data/story-destinations.json')
const articles=new Map(topics.map(t=>[t.id,json('public/reading/topics/'+t.id+'.json')]))
const chapter=(id,section)=>assert(articles.get(id)?.sections.some(s=>s.id===section),'Broken destination: '+id+'#'+section)
assert.equal(new Set(works.map(w=>w.id)).size,works.length)
assert.equal(new Set(series.map(g=>g.id)).size,series.length)
const contexts=new Set()
for(const link of readingLinks){
  chapter(link.topic,link.chapter)
  const key=link.story+'/'+link.topic+'.'+link.chapter
  assert(link.label&&!contexts.has(key),'Duplicated reading link '+key)
  assert(stops.some(s=>s.story===link.story&&s.hash===link.hash),'Broken reading link '+key)
  contexts.add(key)
}
for(const group of series){
  assert.match(group.id,/^[a-z][a-z0-9-]+$/)
  assert(group.title&&group.question&&group.items.length>=2)
  assert.equal(group.items.length,new Set(group.items.map(item=>item.topic+'#'+item.chapter)).size)
  const links=new Set()
  for(const item of group.items){
    assert(item.title)
    chapter(item.topic,item.chapter)
    if(item.activity){
      assert(!item.story&&activities[item.activity],'Each lesson opens a single named experiment')
      assert.equal(articles.get(item.topic).sections.find(s=>s.id===item.chapter).activity,item.activity)
    }
    if(!item.story){assert(!item.hash);continue}
    const key=item.story+'/'+item.chapter
    assert(!links.has(key),'Ambiguous story lesson: '+key)
    links.add(key)
    assert(works.some(w=>w.id===item.story),'Unknown story: '+key)
    if(item.hash)assert(stops.some(s=>s.story===item.story&&s.hash===item.hash),'Unknown story view: '+key)
  }
}
for(const [id,sections] of Object.entries(aliases))for(const [section,terms] of Object.entries(sections)){
  chapter(id,section)
  assert(terms.length&&terms.every(t=>typeof t==='string'&&t.trim()))
}
const allActivities=topics.flatMap(t=>(t.reading.activities||[]).map(({kind,sectionId})=>{
  assert(articles.get(t.id).sections.some(s=>s.id===sectionId&&s.activity===kind))
  return kind
}))
assert.deepEqual(new Set(allActivities),new Set(Object.keys(activities)))
const climatePlaces=new Map(json('public/data/learning-climate.json').places.map(p=>[p.id.slice('climate-place-'.length),p]))
for(const [mode,{pairs,month}] of Object.entries(input('climate-views'))){
  assert(allActivities.includes(mode+'-climate-compare')&&month>=1&&month<=12&&pairs.length)
  for(const {a,b,note} of pairs){
    assert(a!==b&&note)
    for(const id of [a,b]){
      const place=climatePlaces.get(id)
      assert(place?.climateValue&&(mode!=='provinces'||place.inChina),mode+' missing location '+id)
    }
  }
}
const globe=input('globe-sources')
const relief=input('terrain')
const qinling=input('qinling-sources')
const passage=input('passage-sources')
const rivers=json('public/explore-data/yangtze/sources.json')
const satellite=input('satellite')
const population=input('population')
const provinces=input('provinces')
const datasets=Object.fromEntries(['grain','rail','hexi','transect','sichuan','ocean'].map(id=>[id,input(id+'-sources')]))
const labs={
  'world-globe':['continent-globe','ocean-globe'],
  'rain-lab':['storm-peak','urban-rain'],
  'sea-ice':['polar-ice','arctic-trend'],
  'river-climate':['river-climate'],
  'city-shape':['city-shape'],
  'quake-depth':['quake-depth'],
  'province-size':['province-size'],
  'plate-boundary':['plate-boundary-lab'],
  'weather-front':['weather-front-lab'],
  'sichuan-tibet':['sichuan-tibet'],
  'coast-measure':['coast-measure'],
  'mountain-rain':['mountain-rain'],
  'sahara-amazon':['sahara-amazon'],
  'china-seasons':['china-seasons'],
  'sea-level':['sea-level'],
  'atacama-coast':['atacama-coast'],
  'nile-desert':['nile-desert'],
  'australia-coast':['australia-coast'],
  'japan-arc':['japan-arc'],
  'atlantic-winter':['atlantic-winter'],
  'climate-class':['climate-class'],
  'beijing-water':['city-water','reservoirs'],
  'power-loss':['power-loss'],
  'migration':['migration'],
  'solar-lab':['noon-shadow','solar-clock'],
  'water-storage':['water-balance-lab','baseflow','lake-salt'],
  'map-projection':['map-projection'],
  'enso-history':['enso-history'],
  'contours':['contours'],
  'cyclone-history':['cyclone-history'],
  'ocean-profiles':['shelf-profile','strait-crossing','ridge-trench'],
}
const seaChart=articles.get('china-near-seas').sections.find(s=>s.id==='four-seas').visuals[0]
assert.deepEqual(input('ocean-profiles').shelf.areas.map(a=>[a.name,a.mean]),seaChart.rows.map(r=>[r.label,r.value]))
const embedded=Object.entries(labs).map(([id,kinds])=>{
  const record=input(id)
  if(record.inputs)validateFiles(record.inputs)
  if(record.outputs)validateFiles(record.outputs)
  const sources=Object.values(record.sources)
  assert(sources.length&&sources.every(ref=>ref.title&&ref.url.startsWith('https://')),id+' missing sources')
  for(const kind of kinds)assert(allActivities.includes(kind),kind+' needs a chapter')
  return {id,kinds,sources,inputs:record.inputs,outputs:record.outputs,processing:record.processing??record.basis}
})
const photos=satellite.sites.map(site=>({
  name:site.name,author:site.author,sensor:site.sensor,processing:site.processing,
  frames:site.frames.map(({path,date,originalUrl,originalSha256,sha256})=>{
    verify('public/'+path,sha256)
    assert.match(originalSha256,/^[a-f0-9]{64}$/)
    assert(originalUrl.startsWith('https://'))
    return {path,date,originalUrl,originalSha256,sha256}
  })
}))

for(const manifest of [qinling,passage,globe,...Object.values(datasets)]){
  if(manifest.inputs)validateFiles(manifest.inputs)
  validateFiles(manifest.outputs)
}
validateFiles(relief.inputs.sourceFiles)
for(const [name,item] of Object.entries(relief.maps))verify('public/explore-data/terrain/'+name,item.sha256)
verify('public/explore-data/yangtze/'+rivers.output,rivers.sha256)
for(const {path,inputs,sha256} of Object.values(covers)){
  validateFiles(inputs)
  verify('public/'+path,sha256)
}
const supplements={
  ...Object.fromEntries(Object.entries(datasets).map(([id,meta])=>[id,meta.sources])),
  qinling:[...qinling.sources,...relief.sources],
  latitude:globe.sources,seasons:globe.sources,passage:passage.sources,
  yangtze:[{title:rivers.title,url:rivers.input,license:rivers.license,licenseUrl:rivers.licenseUrl,
    processing:rivers.processing},...relief.sources],
}
const sources=works.map(work=>{
  const {id,topic,chapter:section,title}=work
  assert.match(id,/^[a-z][a-z0-9-]+$/)
  chapter(topic,section)
  assert.equal(articles.get(topic).title,work.reading)
  assert.equal(covers[id]?.path,'media/previews/interactive-'+id+'.webp','Missing gallery image for '+id)
  assert(existsSync('src/explore/'+id.split('-').map(part=>part[0].toUpperCase()+part.slice(1)).join('')+'.tsx'),id+' needs an entry point')
  const record=input(id)
  assert.equal(record.title,title,'Check the title for '+id)
  const references=new Map()
  for(const entry of [...Object.values(record.sources),...supplements[id]||[]]){
    assert(entry.title&&entry.url.startsWith('https://'),id+' missing a source URL')
    references.set(entry.url,{...references.get(entry.url),...entry})
  }
  assert(references.size>0)
  return {id,title,topic,section,path:'explore/'+id+'/',sources:[...references.values()]}
})

function listFiles(dir){
  return readdirSync(dir,{withFileTypes:true}).flatMap(file=>{
    const path=dir+'/'+file.name
    return file.isDirectory()?listFiles(path):[path]
  }).sort()
}
const records=paths=>Object.fromEntries(paths.map(path=>[path,sha(path)]))
const content={
  title:'山河图 · 互动地理与专题系列',
  version:'2026-12-26',
  notes:'作品中的原创讲解、地理数据、照片与底图分属不同许可。格网估算与简化河道仅供地理学习。清单记录输入文件和发布前图层的 SHA-256。',
  works:sources,readingLinks,
  series:series.map(s=>({id:s.id,title:s.title,chapters:s.items.map(i=>i.topic+'#'+i.chapter),
    activities:s.items.flatMap(i=>i.activity?[{chapter:i.topic+'#'+i.chapter,activity:i.activity}]:[]),
    stories:s.items.flatMap(i=>i.story?[{chapter:i.topic+'#'+i.chapter,story:i.story,hash:i.hash}]:[])})),
  inlineActivities:allActivities.length,
  embedded,
  sources:{
    ...datasets,
    terrain:{...relief.inputs,license:relief.license,credit:relief.credit,processing:relief.processing},
    globe,
    qinling:{sources:qinling.sources,inputs:qinling.inputs,beckArchiveSha256:qinling.beckArchiveSha256},
    latitude:{processing:[input('latitude').climate,input('latitude').method,input('latitude').sampling],
      dataSourceManifest:'data/learning-data-sources.json'},
    seasons:{processing:input('seasons').model},
    population:{processing:population.method,inputs:'scripts/build-population-story.py',sources:population.sources},
    provinces:{processing:provinces.methods,scope:provinces.scope,sourceManifest:'data/reading-sources.json'},
    passage:{sources:passage.sources,officialDistancesSha256:passage.officialDistancesSha256},
    yangtze:{sourceManifest:'explore-data/yangtze/sources.json',version:rivers.snapshot,license:rivers.license,
      licenseUrl:rivers.licenseUrl,credit:rivers.attribution,processing:rivers.processing},
    satellite:{license:satellite.license,licenseUrl:satellite.licenseUrl,alignment:satellite.alignment,sites:photos},
    previews:{processing:'七大洲和五大洋保留原始专题图，其余专题封面和窄屏正文中的景观插图按比例缩小、转为 WebP，放大仍用原图。互动目录从相应作品的地图图层、河道、统计数据与照片制图。图源、作者与许可见各作品来源、data/reading-sources.json 及 licenses/reading-images.txt。',directory:directoryCovers,inline:smallFigures,works:covers},
  },
  inputs:records(listFiles(directory)),
  files:records([...listFiles('public/explore-data'),...listFiles('src/explore/population').filter(p=>/\.(json|webp|png)$/.test(p)),
    ...[...Object.values(datasets),...embedded].flatMap(item=>Object.keys(item.outputs||{}).filter(p=>p.startsWith('src/'))),
    'src/explore/provinces/profiles.json','public/data/learning-climate.json','public/data/climate-grid.json','public/data/topic-passages.json'])
}
for(const path of ['data/research/explore-sources.json','public/data/explore-sources.json'])publish(path,content)
if(check){
  const manifest=json('public/data/content-sources.json')
  assert.equal(manifest.exploreSourceManifest,'/data/explore-sources.json')
  const registered=new Map(manifest.sources.map(s=>[s.url,s.usedBy]))
  for(const work of content.works)for(const ref of work.sources)assert(registered.get(ref.url)?.includes('explore:'+work.id),work.id+' missing reference '+ref.url)
  for(const lab of embedded)for(const ref of lab.sources)assert(registered.get(ref.url)?.includes('activity:'+lab.id),lab.id+' missing reference '+ref.url)
}
console.log('Verified '+works.length+' independent interactive stories, '+series.length+' reading series and '+allActivities.length+' inline activities.')
