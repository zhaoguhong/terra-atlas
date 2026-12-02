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
