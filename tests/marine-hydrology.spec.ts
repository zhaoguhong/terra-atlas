import {expect, test} from '@playwright/test'
import {baseReady, mapSettled, selectedGeometry, sourceLoaded} from './map-readiness'

test.use({reducedMotion:'reduce'})

test('the visible Black Sea label opens its real area, and marine searches load on demand',async({page,isMobile})=>{
  const requests:string[] = []
  page.on('request', r=>{if(r.url().includes('marine-reference-regions.geojson'))requests.push(r.url())})
  await page.goto('/#lng=33.8038&lat=44.136&z=4.2&view=world&layers=terrain')
  await baseReady(page)
  await sourceLoaded(page,'regions')
  await mapSettled(page)
  const sample=await page.evaluate(()=>{
    const map=window.__terraAtlas!.map
    const center=map.project([33.8038,44.136])
    const box=map.getCanvas().getBoundingClientRect()
    const targets=map.queryRenderedFeatures(center,{layers:['place-hit']})
    for(const offset of [16,-16,11,-11,21,-21,6,-6]){
      for(const [dx,dy] of [[0,offset],[offset,0]]){
        const point:[number,number]=[center.x+dx,center.y+dy]
        const label=map.queryRenderedFeatures(point,{layers:['place-labels']}).find(f=>f.properties.name==='黑海')
        if(label)return {x:box.x+point[0],y:box.y+point[1],masked:targets.some(f=>f.properties.id===label.properties.id)}
      }
    }
    throw Error('Black Sea label missing')
  })
  expect(requests).toHaveLength(0)
  expect(sample.masked).toBe(false)
  if(isMobile)await page.touchscreen.tap(sample.x,sample.y)
  else await page.mouse.click(sample.x,sample.y)
  await expect(page.locator('.knowledge-panel h2')).toHaveText('黑海')
  await sourceLoaded(page,'marine-regions')
  await selectedGeometry(page)
  const outlines=()=>page.evaluate(()=>{
    const source=window.__terraAtlas!.map.getSource('selection') as import('maplibre-gl').GeoJSONSource
    const collection=source.serialize().data as GeoJSON.FeatureCollection
    return collection.features.filter(f=>f.geometry.type.endsWith('Polygon')).map(f=>f.properties?.name)
  })
  await expect.poll(outlines).toEqual(['黑海'])
  await expect(page.locator('.map-extent-description')).toContainText('海域标注参考范围')
  await page.getByRole('combobox',{name:'搜索地理对象'}).fill('孟加拉湾')
  await page.getByRole('option').filter({has:page.getByText('孟加拉湾',{exact:true})}).first().click()
  await expect(page.locator('.knowledge-panel h2')).toHaveText('孟加拉湾')
  await expect.poll(outlines).toEqual(['孟加拉湾'])
  expect(requests).toHaveLength(1)
})

test('a visible basin outside China takes priority over the invisible province fallback',async({page,isMobile})=>{
  await page.goto('/#lng=22&lat=1&z=5&view=world&layers=provinces,basins')
  await baseReady(page)
  await sourceLoaded(page,'basins')
  await mapSettled(page)
  const sample=await page.evaluate(()=>{
    const map=window.__terraAtlas!.map
    const box=map.getCanvas().getBoundingClientRect()
    const center=map.project([22,1])
    const hits=map.queryRenderedFeatures(center,{layers:['country-hit','basin-fill']})
    const basin=hits.find(f=>f.layer.id==='basin-fill')
    return {x:box.x+center.x,y:box.y+center.y,country:hits.some(f=>f.layer.id==='country-hit'),name:basin?.properties.name}
  })
  expect(sample.country).toBe(true)
  expect(sample.name).toMatch(/汇水分区/)
  if(isMobile)await page.touchscreen.tap(sample.x,sample.y)
  else await page.mouse.click(sample.x,sample.y)
  await expect(page.locator('.knowledge-panel h2')).toHaveText(sample.name)
})

test('a base geometry response arriving during context loss is submitted after style restoration',async({page})=>{
  let resume!:()=>void
  const gate=new Promise<void>(resolve=>{resume=resolve})
  let requests=0
  await page.route(/\/data\/countries\.geojson(?:\.gz)?$/,async route=>{
    requests++
    await gate
    await route.continue()
  })
  await page.goto('/')
  await sourceLoaded(page,'land')
  await page.evaluate(()=>{
    const gl=window.__terraAtlas!.map.getCanvas().getContext('webgl2')!
    const ext=gl.getExtension('WEBGL_lose_context')!
    window.addEventListener('restore-style',()=>ext.restoreContext(),{once:true})
    ext.loseContext()
  })
  await expect(page.locator('.app')).toHaveAttribute('data-map-status',/地图绘制暂时中断/)
  resume()
  await page.waitForFunction(()=>!!window.__terraAtlas!.data.countries?.features.length)
  await page.evaluate(()=>window.dispatchEvent(new Event('restore-style')))
  await baseReady(page)
  await sourceLoaded(page,'countries')
  await mapSettled(page)
  expect(await page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['country-borders']}).length)).toBeGreaterThan(0)
  expect(requests).toBe(1)
})
