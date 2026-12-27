import {expect,test} from '@playwright/test'
import {baseReady,mapSettled,selectedGeometry,sourceLoaded} from './map-readiness'

test('Yangtze observations keep the selected river, draw the Yichang basin and locate the estuary coast',async({page})=>{
  await page.goto('./#place=yangtze')
  await baseReady(page)
  await selectedGeometry(page)
  const detail=page.getByRole('complementary',{name:'地理知识卡片'})
  await detail.getByRole('button',{name:'看宜昌所在汇水分区'}).click()
  await sourceLoaded(page,'basins')
  await expect.poll(()=>page.evaluate(()=>{
    const map=window.__terraAtlas!.map
    const point=map.project([111.2,30.7])
    return {
      centered:Math.abs(map.getCenter().lng-111.2)<.03,
      basin:map.queryRenderedFeatures(point,{layers:['basin-fill']}).some(f=>f.properties.id==='basin-hybas-4030009880'),
      river:map.queryRenderedFeatures({layers:['selection-line']}).some(f=>f.properties.id==='river-yangtze'),
    }
  })).toEqual({centered:true,basin:true,river:true})
  const legend=page.getByRole('complementary',{name:'地图图例'})
  await expect(legend).toContainText('当前选中 · 长江河段')
  await expect(legend).toContainText('概化汇水分界')
  const handle=detail.getByRole('button',{name:'调整阅读面板大小'})
  if(await handle.isVisible())await handle.press('End')
  await detail.getByRole('button',{name:'查看 434 号分区资料'}).click()
  await selectedGeometry(page)
  await expect(detail.locator('h2')).toContainText('434')
  await page.goBack()
  await expect(detail.locator('h2')).toHaveText('长江')
  if(await handle.isVisible())await handle.press('End')
  await detail.getByRole('button',{name:'看上海河口岸线'}).click()
  await mapSettled(page)
  await expect.poll(()=>page.evaluate(()=>{
    const map=window.__terraAtlas!.map
    return Math.abs(map.getCenter().lng-121.72)<.03 && Math.abs(map.getCenter().lat-31.38)<.03 && Math.abs(map.getZoom()-7.5)<.02 &&
      map.queryRenderedFeatures({layers:['land-fill']}).length>0
  })).toBe(true)
})

test('Qinling tributaries keep their own channel when comparing the two drainage regions',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await baseReady(page)
  const search=page.getByRole('combobox',{name:'搜索地理对象'})
  const detail=page.getByRole('complementary',{name:'地理知识卡片'})
  for(const row of [
    {alias:'汉水',name:'汉江',id:'river-han-270',button:'看汉中所在汇水分区',region:'434',basin:'basin-hybas-4030009880',point:[107.0156,33.0384]},
    {alias:'渭水',name:'渭河',id:'river-wei',button:'看西安附近的汇水分区',region:'432',basin:'basin-hybas-4030007850',point:[108.8424,34.3824]},
  ]){
    await search.fill(row.alias)
    await page.getByRole('option').filter({has:page.getByText(row.name,{exact:true})}).first().click()
    await expect(detail.locator('h2')).toHaveText(row.name)
    await selectedGeometry(page)
    await detail.getByRole('button',{name:row.button}).click()
    await sourceLoaded(page,'basins')
    await expect.poll(()=>page.evaluate(({point})=>{
      const map=window.__terraAtlas!.map
      const pos=map.project(point as [number,number])
      const features=(id:string)=>map.queryRenderedFeatures(pos,{layers:[id]}).map(f=>f.properties.id)
      return [features('selection-line')[0],features('basin-fill')[0]]
    },row)).toEqual([row.id,row.basin])
    await expect(page.locator('.map-legend')).toContainText('当前选中 · '+row.name+'河段')
    const handle=detail.getByRole('button',{name:'调整阅读面板大小'})
    if(await handle.isVisible())await handle.press('End')
    await detail.getByRole('button',{name:'查看 '+row.region+' 号分区资料'}).click()
    await selectedGeometry(page)
    await expect(detail.locator('h2')).toContainText(row.region)
    await page.goBack()
    await expect(detail.locator('h2')).toHaveText(row.name)
    await selectedGeometry(page)
  }
  await search.fill('汉江')
  await page.getByRole('option').filter({hasText:'汉江（韩国）'}).first().click()
  await expect(detail.locator('h2')).toHaveText('汉江（韩国）')
  await selectedGeometry(page)
  await expect.poll(()=>page.evaluate(()=>{
    const source=window.__terraAtlas!.map.getSource('selection') as import('maplibre-gl').GeoJSONSource
    return (source.serialize().data as GeoJSON.FeatureCollection).features.map(f=>f.properties!.id)
  })).toEqual(['river-han-626'])
})

test('river article follows only the reaches downstream of the selected branch',async({page,hasTouch})=>{
  await page.emulateMedia({reducedMotion:'reduce',colorScheme:hasTouch?'dark':'light'})
  await page.goto('/topics/china-rivers/#part-china-water-journey')
  const lab=page.getByRole('region',{name:'长江与汉江河道节点漫游'})
  const course=lab.locator('.ta-river-journey')
  const choose=async(name:string)=>{
    const stop=lab.getByRole('button',{name,exact:true})
    if(hasTouch)await stop.tap()
    else await stop.press('Enter')
    await expect(stop).toHaveAttribute('aria-pressed','true')
  }
  await choose('丹江口')
  await expect(course).toHaveText('丹江口 → 襄阳 → 武汉 → 湖口 → 南京 → 长江口')
  await expect(lab.locator('.ta-river-han[data-downstream=true]')).toHaveCount(2)
  await expect(lab.locator('.ta-river-yangtze[data-downstream=true]')).toHaveCount(3)
  await lab.locator('.ta-river-map').scrollIntoViewIfNeeded()
  await page.screenshot({path:test.info().outputPath('downstream.png')})
  await choose('宜昌')
  await expect(course).toHaveText('宜昌 → 武汉 → 湖口 → 南京 → 长江口')
  await expect(lab.locator('.ta-river-han[data-downstream=true]')).toHaveCount(0)
  await expect(lab.locator('.ta-river-yangtze[data-downstream=true]')).toHaveCount(4)
  await choose('长江口')
  await expect(course).toHaveText('长江口 → 东海')
  await expect(lab.locator('path[data-downstream=true]')).toHaveCount(0)
  expect(await lab.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
})
