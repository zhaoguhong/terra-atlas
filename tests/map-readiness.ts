import {expect,type Page} from '@playwright/test'
import knowledge from '../src/data/knowledge.json' with {type:'json'}
import bindings from '../src/data/feature-bindings.json' with {type:'json'}

const timeout=45000
export async function renderFrames(page:Page){
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
}
export async function baseReady(page:Page){
  await page.waitForFunction(()=>!!window.__terraAtlas?.data.land?.features.length&&!!window.__terraAtlas?.data.countries?.features.length,undefined,{timeout})
  await expect(page.locator('.app')).toHaveAttribute('data-map-status','ready',{timeout})
  await renderFrames(page)
}
// Treat downloading the lazy article as a load prerequisite, like map data.
export async function articleReady(page:Page,topicId?:string){
  const selector='.app .topic-reading-page'+(topicId?'[data-reading-topic="'+topicId+'"]':'[data-reading-topic]')+':visible h1'
  await page.locator(selector).waitFor({state:'visible',timeout})
  await renderFrames(page)
}
// Reading routes intentionally do not create a map on cold load.
export async function studyReady(page:Page){
  await page.locator('.app').waitFor({state:'visible',timeout})
  const url=new URL(page.url()),screen=await page.locator('.app').getAttribute('data-study-screen')
  if(screen==='article'||/\/topics\/[^/]+\/?$/.test(url.pathname)||new URLSearchParams(url.hash.slice(1)).has('read')){await articleReady(page);return}
  if(screen==='library'){await expect(page.locator('.study-library .topic-library')).toBeVisible();return}
  await baseReady(page)
}
export async function sourceLoaded(page:Page,name:string){
  // An initialized, empty GeoJSON source can already report loaded. The real
  // collection must arrive before MapLibre's worker and rendered frame settle.
  await page.waitForFunction(name=>!!window.__terraAtlas?.data[name]?.features.length&&window.__terraAtlas.map.isSourceLoaded(name),name,{timeout})
  await renderFrames(page)
}
export async function defaultMapReady(page:Page){
  await baseReady(page)
  await Promise.all(['rivers','lakes','peaks','summits'].map(name=>sourceLoaded(page,name)))
  // Natural Earth labels are bundled with the map. Their polygons load
  // independently, only for a selection or a theme that needs them.
  await page.waitForFunction(()=>{
    const map=window.__terraAtlas?.map
    const labels=map?.getSource<import('maplibre-gl').GeoJSONSource>('places')?.serialize().data
    return labels&&typeof labels!=='string'&&labels.type==='FeatureCollection'&&
      labels.features.some(f=>f.properties?.geoSource==='regions')&&map!.isSourceLoaded('places')
  },undefined,{timeout})
  await renderFrames(page)
}
export async function mapSettled(page:Page){
  await renderFrames(page)
  await page.waitForFunction(()=>{const map=window.__terraAtlas?.map;return !!map&&!map.isMoving()&&map.areTilesLoaded()},undefined,{timeout})
  await renderFrames(page)
}
// MapLibre can place a symbol several frames after its tiles are ready.
// Locate the label itself without fetching or clicking the polygon behind it.
export async function renderedPlaceLabel(page:Page,id:string,center:[number,number]){
  await mapSettled(page)
  const result=await page.waitForFunction(({id,center})=>{
    const map=window.__terraAtlas!.map
    const p=map.project(center),box=map.getCanvas().getBoundingClientRect()
    for(const offset of [16,-16,11,-11,21,-21,6,-6]){
      for(const [dx,dy] of [[0,offset],[offset,0]]){
        const pixel:[number,number]=[p.x+dx,p.y+dy]
        const label=map.queryRenderedFeatures(pixel,{layers:['place-labels']}).find(f=>f.properties.id===id)
        if(label){
          const masked=map.queryRenderedFeatures(p,{layers:['place-hit']}).some(f=>f.properties.id===id)
          return {x:box.x+pixel[0],y:box.y+pixel[1],name:label.properties.name,masked}
        }
      }
    }
    return null
  },{id,center},{timeout})
  const sample=await result.jsonValue()
  await result.dispose()
  if(!sample)throw new Error('Missing rendered place label: '+id)
  return sample
}
export async function selectedGeometry(page:Page,expectedId?:string){
  // WebKit can return an empty innerText during the sheet transition even
  // when the card has rendered. Match the geometry by its DOM title.
  const title=await page.locator('.knowledge-panel h2').filter({hasText:/\S/}).textContent({timeout})
  // A shared climate point can have the same title as a city card.
  const card=knowledge.find(card=>expectedId?card.id===expectedId:card.name===title)
  const ids=card?(bindings as Record<string,string[]>)[card.id]||[]:[]
  await page.waitForFunction(({ids,cardId,title})=>{
    const atlas=window.__terraAtlas
    if(!atlas)return false
    const selection=atlas.map.getSource('selection')?.serialize() as {data?:{features?:{properties?:{id?:string;name?:string}}[]}}|undefined
    const features=selection?.data?.features||[]
    if(!features.length||!atlas.map.isSourceLoaded('selection'))return false
    if(!ids.length)return features.some(feature=>cardId?feature.properties?.id===cardId:feature.properties?.name===title)
    return ids.every(id=>{
      const source=Object.entries(atlas.data).find(([name,collection])=>name!=='religion'&&collection.features.some(feature=>feature.properties.id===id))?.[0]
      return !!source&&atlas.map.isSourceLoaded(source)&&features.some(feature=>feature.properties?.id===id)
    })
  },{ids,cardId:expectedId??card?.id,title},{timeout})
  // locate() schedules its fit after two browser frames; wait beyond that
  // scheduling boundary before reading a camera or saving/sharing its view.
  await mapSettled(page)
}
