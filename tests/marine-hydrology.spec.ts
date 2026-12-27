import {expect, test} from '@playwright/test'
import {baseReady, mapSettled, renderedPlaceLabel, selectedGeometry, sourceLoaded} from './map-readiness'

test.use({reducedMotion:'reduce'})

test('Bering Strait loads its own water division and highlights the measured eastern channel',async({page,isMobile})=>{
  const requests:string[]=[]
  page.on('request',request=>{
    if(request.url().includes('strait-reference-regions.geojson'))requests.push(request.url())
  })
  await page.goto('/')
  await baseReady(page)
  const search=page.getByRole('combobox',{name:'搜索地理对象'})
  if(isMobile)await search.tap()
  await search.fill('白令海峡')
  const result=page.getByRole('option').filter({hasText:'白令海峡：连接两洋与两洲'}).first()
  await expect(result).toBeVisible()
  expect(requests).toHaveLength(0)
  if(isMobile)await result.tap()
  else await result.click()
  const panel=page.locator('.knowledge-panel')
  await expect(panel.locator('h2')).toHaveText('白令海峡：连接两洋与两洲')
  await expect(panel.locator('.map-extent-description')).toHaveAttribute('data-representation','area')
  await expect(panel.locator('.map-extent-description')).toContainText('SeaVoX v19')
  await expect(panel.locator('.facts div').filter({hasText:'A2-09'})).toContainText('57 米')
  await expect(panel.locator('.sources a[href="https://doi.org/10.14284/590"]')).toHaveCount(1)
  const checkWater=async()=>{
    await sourceLoaded(page,'strait-regions')
    await selectedGeometry(page)
    await expect.poll(()=>page.evaluate(()=>{
      const map=window.__terraAtlas!.map
      const station=map.project([-168.5674,65.781167])
      return map.queryRenderedFeatures(station,{layers:['selection-area']})
        .some(f=>f.properties.id==='region-marine-seavox-24122'&&f.properties.sourceId==='bodc-seavox-v19')
    })).toBe(true)
  }
  await checkWater()
  expect(requests).toHaveLength(1)
  await page.reload()
  await baseReady(page)
  await expect(panel.locator('h2')).toHaveText('白令海峡：连接两洋与两洲')
  await checkWater()
})

test('a Bering Strait link without a camera frames the water and leaves both islands unfilled',async({page})=>{
  await page.goto('/#place=bering-strait')
  await baseReady(page)
  await sourceLoaded(page,'strait-regions')
  await selectedGeometry(page)
  await expect.poll(()=>page.evaluate(()=>{
    const map=window.__terraAtlas!.map
    const p=map.project([-168.5674,65.781167])
    const {clientWidth,clientHeight}=map.getContainer()
    return p.x>0&&p.y>0&&p.x<clientWidth&&p.y<clientHeight&&
      map.queryRenderedFeatures(p,{layers:['selection-area']}).some(f=>f.properties.id==='region-marine-seavox-24122')
  })).toBe(true)
  await page.evaluate(()=>{window.__terraAtlas!.map.jumpTo({center:[-169.01,65.78],zoom:8,padding:{left:0,right:0,top:0,bottom:0}})})
  await mapSettled(page)
  await expect.poll(()=>page.evaluate(()=>{
    const map=window.__terraAtlas!.map
    const {clientWidth,clientHeight}=map.getContainer()
    return [[-169.05,65.78],[-169,65.76],[-168.93,65.76]].map(([lng,lat])=>{
      const p=map.project([lng,lat])
      if(p.x<0||p.y<0||p.x>=clientWidth||p.y>=clientHeight)return 'outside'
      return map.queryRenderedFeatures(p,{layers:['selection-area']}).some(f=>f.properties.id==='region-marine-seavox-24122')
    })
  })).toEqual([false,true,false])
})

test('the visible Black Sea label opens its real area, and marine searches load on demand',async({page,isMobile})=>{
  const requests:string[] = []
  const unrelated:string[] = []
  page.on('request', r=>{if(r.url().includes('marine-reference-regions.geojson'))requests.push(r.url())})
  page.on('request',r=>{if(/\/data\/(?:theme-peaks|peaks|lakes|rivers)\.geojson/.test(r.url()))unrelated.push(r.url())})
  await page.goto('/#lng=33.8038&lat=44.136&z=4.2&view=world&layers=terrain')
  await baseReady(page)
  const sample=await renderedPlaceLabel(page,'region-marine-ne-1159115171',[33.8038,44.136])
  expect(sample.name).toBe('黑海')
  expect(requests).toHaveLength(0)
  expect(unrelated,'a terrain-only link must not start the default layers').toEqual([])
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
  const search=page.getByRole('combobox',{name:'搜索地理对象'})
  if(isMobile)await search.tap()
  else await search.click()
  await expect(search).toBeFocused()
  await page.keyboard.insertText('孟加拉湾')
  await expect(search).toHaveValue('孟加拉湾')
  const bay=page.getByRole('option').filter({has:page.getByText('孟加拉湾',{exact:true})}).first()
  if(isMobile)await bay.tap()
  else await bay.click()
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
