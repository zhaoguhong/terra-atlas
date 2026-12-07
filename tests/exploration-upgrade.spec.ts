import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {baseReady,selectedGeometry} from './map-readiness'

test('load the gazetteer on demand and open a named river, a place note and an article chapter',async({page})=>{
  const gazetteers:string[]=[]
  page.on('request',r=>{if(/\/gazetteer\.json(?:\.gz)?$/.test(r.url()))gazetteers.push(r.url())})
  await page.goto('./');await baseReady(page)
  expect(gazetteers).toHaveLength(0)
  const input=page.getByRole('combobox',{name:'搜索地理对象'})
  await input.fill('嘉陵江')
  await page.getByRole('option').filter({has:page.getByText('嘉陵江',{exact:true})}).first().click()
  await selectedGeometry(page)
  const panel=page.getByRole('complementary',{name:'地理知识卡片'})
  await expect(panel.locator('h2')).toHaveText('嘉陵江')
  expect(gazetteers).toHaveLength(1)
  await input.fill('changjiang')
  await page.getByRole('option').filter({has:page.getByText('长江',{exact:true})}).first().click()
  await expect(panel.locator('h2')).toHaveText('长江')
  const handle=panel.getByRole('button',{name:'调整阅读面板大小'})
  if(await handle.isVisible())await handle.press('End')
  await panel.getByRole('button',{name:'收藏地点'}).click()
  await panel.getByText('添加地点笔记',{exact:true}).click()
  await panel.getByRole('textbox',{name:'地点笔记',exact:true}).fill('观察长江两岸。')
  await panel.getByRole('button',{name:'保存笔记'}).click()
  await page.reload()
  await expect(panel.locator('h2')).toHaveText('长江')
  await panel.getByText('我的地点笔记',{exact:true}).click()
  await expect(panel.getByRole('textbox',{name:'地点笔记',exact:true})).toHaveValue('观察长江两岸。')
  await input.fill('丹霞')
  await page.getByRole('option').filter({hasText:'章节 ·'}).first().click()
  const reader=page.getByRole('region',{name:'完整专题阅读'})
  await expect(reader.locator('.reading-article')).toBeVisible()
  await expect(reader.getByLabel('跳转专题章节')).not.toHaveValue('introduction')
})

test('coordinate search opens local grids and online elevation is explicit',async({page})=>{
  const tiles:string[]=[]
  await page.route('**/terrarium/**',route=>{
    tiles.push(route.request().url())
    return route.fulfill({path:'tests/fixtures/flat-terrain.png',contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'}})
  })
  await page.goto('./');await baseReady(page)
  await page.getByRole('combobox',{name:'搜索地理对象'}).fill('30.57, 104.06')
  await page.getByRole('option',{name:/经度 104.06°，纬度 30.57°/}).click()
  const probe=page.getByRole('complementary',{name:'位置点查'})
  await expect(probe.locator('h2')).toContainText('30.57°N · 104.06°E')
  await expect(probe.locator('.probe-climate')).toBeVisible()
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.getCenter().lng)).toBeCloseTo(104.06,3)
  expect(tiles).toHaveLength(0)
  await probe.getByRole('button',{name:'联网查询该点高程'}).click()
  await expect(probe.locator('section').filter({hasText:'在线高程'}).locator('.probe-number')).toBeVisible()
  expect(tiles).toHaveLength(1)
})

test('distribution shortcut selects exactly one map overlay',async({page})=>{
  await page.goto('./');await baseReady(page)
  await page.getByRole('button',{name:'打开图层面板'}).click()
  await page.locator('.distribution-shortcuts').getByRole('button',{name:'语言'}).click()
  await expect.poll(()=>page.evaluate(()=>{
    const m=window.__terraAtlas!.map
    return ['language-overview-fill','population-raster','religion-fill','climate-fill'].map(id=>m.getLayoutProperty(id,'visibility'))
  })).toEqual(['visible','none','none','none'])
})

test('exported routes preserve stop names, coordinates and dateline crossings',async({page})=>{
  const points=[{name:'西端',coordinate:[179,40]},{name:'东端',coordinate:[-179,41]}]
  await page.route('**/terrarium/**',route=>route.abort())
  await page.goto('./routes/#'+new URLSearchParams({points:JSON.stringify(points)}))
  const download=page.waitForEvent('download')
  await page.getByRole('button',{name:'导出 GeoJSON'}).click()
  const file=await download
  expect(file.suggestedFilename()).toBe('terra-atlas-route.geojson')
  const data=JSON.parse(await readFile((await file.path())!,'utf8'))
  const [route,...stops]=data.features
  expect(route.geometry.type).toBe('MultiLineString')
  expect(route.geometry.coordinates).toHaveLength(2)
  expect(stops.map((s:{properties:{name:string};geometry:{coordinates:number[]}})=>({name:s.properties.name,coordinate:s.geometry.coordinates}))).toEqual(points)
})
