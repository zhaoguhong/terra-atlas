import {expect,test} from '@playwright/test'
import {baseReady} from './map-readiness'

test('regional BasinATLAS reports a failed visible region, retries and retains exact features across views',async({page})=>{
  const downloads:string[]=[]
  let release!:()=>void
  const blocked=new Promise<void>(resolve=>{release=resolve})
  let fail=true
  await page.route('**/data/basins/*.geojson.gz',async route=>{
    downloads.push(new URL(route.request().url()).pathname)
    if(fail){
      await blocked
      await route.abort()
    } else await route.continue()
  })
  await page.goto('/#lng=112&lat=30&z=5&view=china&layers=basins')
  await baseReady(page)
  await expect(page.locator('.map-legend-status')).toHaveText('正在绘制汇水分区…')
  release()
  await expect(page.getByRole('button',{name:'重试汇水分区'})).toBeVisible()
  fail=false
  await page.getByRole('button',{name:'重试汇水分区'}).click()
  const rendered=()=>page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['basin-fill']}).map(f=>String(f.properties.id)))
  await expect.poll(rendered).toContain('basin-hybas-4030009880')
  await expect(page.locator('.map-legend-status')).toHaveCount(0)
  expect(new Set(downloads).size).toBeLessThan(9)
  // jumpTo is the actual MapLibre camera API. A move across regional boundaries
  // must fetch the new source and render the same feature saved in older links.
  await page.evaluate(()=>{window.__terraAtlas!.map.jumpTo({center:[35.6269,22.44986],zoom:5})})
  await expect.poll(rendered).toContain('basin-hybas-1030000010')
  expect(downloads.some(path=>path.includes('/basins/1-'))).toBeTruthy()
  const count=downloads.length
  await page.evaluate(()=>{window.__terraAtlas!.map.jumpTo({center:[112,30],zoom:5})})
  await expect.poll(rendered).toContain('basin-hybas-4030009880')
  expect(downloads).toHaveLength(count)
})

test('a late result from another basin view leaves the open ocean and the new region usable',async({page})=>{
  let unblock!:()=>void
  const blocked=new Promise<void>(resolve=>{unblock=resolve})
  await page.route('**/data/basins/4-*.geojson.gz',async route=>{
    await blocked
    await route.abort()
  })
  await page.goto('/#lng=112&lat=30&z=6&view=world&layers=basins')
  await baseReady(page)
  await expect(page.locator('.map-legend-status')).toHaveText('正在绘制汇水分区…')
  await page.evaluate(()=>{window.__terraAtlas!.map.jumpTo({center:[-140,-45],zoom:7})})
  await expect(page.locator('.map-legend-status')).toHaveCount(0)
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.isSourceLoaded('basins'))).toBe(true)
  expect(await page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['basin-fill']}).length)).toBe(0)
  await page.evaluate(()=>{window.__terraAtlas!.map.jumpTo({center:[35.6269,22.44986],zoom:6})})
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['basin-fill']}).some(f=>f.properties.id==='basin-hybas-1030000010'))).toBe(true)
  await expect(page.locator('.map-legend-status')).toHaveCount(0)
  const failed=page.waitForEvent('requestfailed',r=>r.url().includes('/basins/4-'))
  unblock()
  await failed
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  await expect(page.locator('.app')).toHaveAttribute('data-map-status','ready')
  await expect(page.locator('.map-legend-status')).toHaveCount(0)
})

test('turning off a pending basin layer clears its progress and ignores a later failure',async({page})=>{
  let unblock!:()=>void, fail=true
  const blocked=new Promise<void>(resolve=>{unblock=resolve})
  await page.route('**/data/basins/4-*.geojson.gz',async route=>{
    if(fail){await blocked;await route.abort()}else await route.continue()
  })
  await page.goto('/#lng=112&lat=30&z=6&view=china&layers=basins')
  await baseReady(page)
  await expect(page.locator('.map-legend-status')).toHaveText('正在绘制汇水分区…')
  await page.getByRole('button',{name:'打开图层面板',exact:true}).click()
  const checkbox=page.getByRole('checkbox',{name:'流域与分水岭图层',exact:true})
  await checkbox.uncheck()
  await expect(page.locator('.map-legend-status')).toHaveCount(0)
  const failed=page.waitForEvent('requestfailed',r=>r.url().includes('/basins/4-'))
  unblock()
  await failed
  await expect(page.locator('.app')).toHaveAttribute('data-map-status','ready')
  fail=false
  await checkbox.check()
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['basin-fill']}).some(f=>f.properties.id==='basin-hybas-4030009880'))).toBe(true)
  await expect(page.locator('.map-legend-status')).toHaveCount(0)
})

test('a rejected basin worker update can retry the same decoded features',async({page})=>{
  await page.goto('/#lng=112&lat=30&z=6&view=china&layers=borders')
  await baseReady(page)
  await page.evaluate(()=>{
    const source=window.__terraAtlas!.map.getSource('basins') as import('maplibre-gl').GeoJSONSource
    const setData=source.setData.bind(source)
    source.setData=async ()=>{throw new Error('Interrupted worker update')}
    window.addEventListener('restore-basin-worker',()=>{source.setData=setData},{once:true})
  })
  await page.getByRole('button',{name:'打开图层面板',exact:true}).click()
  await page.getByRole('checkbox',{name:'流域与分水岭图层',exact:true}).check()
  await page.getByRole('button',{name:'关闭图层面板',exact:true}).click()
  const retry=page.getByRole('button',{name:'重试汇水分区'})
  await expect(retry).toBeVisible()
  // A small camera move (including landscape panel reflow) still needs the same
  // source region. Its failure must remain actionable until the user retries.
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('restore-basin-worker'))
    window.__terraAtlas!.map.jumpTo({center:[112.001,30.001]})
    return new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
  })
  await expect(retry).toBeVisible()
  await retry.click()
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['basin-fill']}).some(f=>f.properties.id==='basin-hybas-4030009880'))).toBe(true)
  await expect(page.locator('.map-legend-status')).toHaveCount(0)
})
