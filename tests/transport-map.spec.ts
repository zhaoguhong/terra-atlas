import {expect,test} from '@playwright/test'
import {baseReady,mapSettled} from './map-readiness'

test('the national network, a local G30 segment and its full route are navigable',async({page,isMobile})=>{
  const requests:string[]=[]
  page.on('request',request=>{
    if (request.url().includes('/transport/network.pmtiles')) requests.push(request.headers().range||'')
  })
  await page.goto('/')
  await baseReady(page)
  await page.evaluate(()=>{const issues:string[]=[]; Object.assign(window,{transportMapIssues:issues}); window.__terraAtlas!.map.on('error',event=>issues.push(event.error.message))})
  expect(requests).toHaveLength(0)
  const settings=page.getByRole('button',{name:'打开图层面板',exact:true})
  await settings.click()
  await page.getByRole('button',{name:'看全国路网'}).click()
  const lines=['expressway','rail','highspeed'].map(kind=>'transport-line-'+kind)
  await expect.poll(()=>page.evaluate(ids=>{
    const map=window.__terraAtlas!.map
    return ids.every(id=>map.getLayer(id) && map.queryRenderedFeatures({layers:[id]}).some(feature=>feature.properties.major===true))
  },lines)).toBe(true)
  await mapSettled(page)
  await expect.poll(()=>page.evaluate(()=>{
    const names=new Set(window.__terraAtlas!.map.queryRenderedFeatures({layers:['city-labels']}).map(f=>f.properties.name))
    return ['北京','上海','广州','武汉','郑州','成都'].filter(name=>names.has(name)).length
  })).toBeGreaterThanOrEqual(isMobile?3:6)
  await page.screenshot({path:test.info().outputPath('national-network.png')})
  const nationalZoom=await page.evaluate(()=>window.__terraAtlas!.map.getZoom())
  expect(nationalZoom).toBeLessThanOrEqual(3.4)
  expect(await page.evaluate(()=>window.__terraAtlas!.map.getCenter().lng)).toBeCloseTo(104.5,0)
  expect(requests.every(range=>range.startsWith('bytes='))).toBe(true)
  await page.emulateMedia({colorScheme:'dark'})
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.getPaintProperty('transport-line-highspeed','line-color'))).toBe('#ff8d86')
  await page.emulateMedia({colorScheme:'light'})
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.getPaintProperty('transport-line-highspeed','line-color'))).toBe('#b54038')

  // Zhangye is on the Lianyungang–Khorgos corridor. Pick an actual displayed
  // G30 segment in exposed canvas, independently of sidebar size and pixel ratio.
  await page.evaluate(()=>window.__terraAtlas!.map.jumpTo({center:[100.44,38.90],padding:{left:0,right:0,top:0,bottom:0},zoom:8}))
  await mapSettled(page)
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['transport-label-highspeed','transport-label-rail','transport-label-expressway']}).length)).toBeGreaterThan(0)
  const sample=await page.evaluate(()=>{
    const map=window.__terraAtlas!.map, canvas=map.getCanvas(), rect=canvas.getBoundingClientRect()
    const lines=map.queryRenderedFeatures({layers:['transport-line-expressway']})
    const targets=lines.filter(feature=>feature.properties.ref==='G30')
    for (const feature of targets) {
      const geometry=feature.geometry
      const parts=geometry.type==='MultiLineString'?geometry.coordinates:geometry.type==='LineString'?[geometry.coordinates]:[]
      for (const line of parts) for (let i=1;i<line.length;i++) {
        const a=line[i-1], b=line[i]
        const p=map.project([(a[0]+b[0])/2,(a[1]+b[1])/2]), x=p.x+rect.x, y=p.y+rect.y
        if (document.elementFromPoint(x,y)!==canvas) continue
        if (map.queryRenderedFeatures(p,{layers:['city-dots','city-labels','place-dots','place-labels','relation-member-labels','relation-member-hit']}).length) continue
        const labels=map.queryRenderedFeatures(p,{layers:['transport-label-highspeed','transport-label-rail','transport-label-expressway']})
        if (labels.length && labels[0].properties.id!==feature.properties.id) continue
        return {x,y,name:feature.properties.name,id:feature.properties.id}
      }
    }
    return null
  })
  await page.screenshot({path:test.info().outputPath('zhangye-network.png')})
  expect(await page.evaluate(()=>(window as Window & {transportMapIssues?:string[]}).transportMapIssues)).toEqual([])
  expect(sample).not.toBeNull()
  if (isMobile) await page.touchscreen.tap(sample!.x,sample!.y)
  else await page.mouse.click(sample!.x,sample!.y)
  await expect(page.locator('.knowledge-panel h2')).toHaveText(sample!.name)
  await mapSettled(page)
  await expect.poll(()=>page.evaluate(id=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['transport-selected']}).some(f=>f.properties.id===id),sample!.id)).toBe(true)
  expect(await page.evaluate(()=>window.__terraAtlas!.map.getZoom())).toBeCloseTo(8,1)
  await page.getByRole('button',{name:'查看全线',exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.getZoom())).toBeLessThan(5)
  await settings.click()
  for (const name of ['高铁图层','普速铁路图层','高速公路图层']) await page.getByRole('checkbox',{name,exact:true}).uncheck()
  await expect.poll(()=>page.evaluate(()=>!!window.__terraAtlas!.map.getSource('transport'))).toBe(false)
})

test('retry recovers the transport archive after its header cannot load',async({page})=>{
  let fail=true
  await page.route('**/transport/network.pmtiles',async route=>{
    if (fail) await route.fulfill({status:503,body:'temporary failure'})
    else await route.continue()
  })
  await page.goto('/')
  await baseReady(page)
  await page.getByRole('button',{name:'打开图层面板',exact:true}).click()
  await page.getByRole('button',{name:'看全国路网'}).click()
  const error=page.locator('.map-status:visible').filter({hasText:'中国交通线路'}).first()
  await expect(error).toBeVisible()
  fail=false
  await error.getByRole('button',{name:'重试'}).click()
  await expect.poll(()=>page.evaluate(()=>{
    const map=window.__terraAtlas!.map
    return map.queryRenderedFeatures({layers:['transport-line-highspeed']}).length
  })).toBeGreaterThan(0)
  await expect(error).toHaveCount(0)
})
