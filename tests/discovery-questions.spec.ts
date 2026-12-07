import {test,expect} from '@playwright/test'
import {openDiscoveries} from './theme-controls'
import {baseReady} from './map-readiness'

test.beforeEach(async({page})=>{await page.goto('./');await baseReady(page);await openDiscoveries(page)})

test('viewport questions open a local observation map and keep free navigation on return',async({page})=>{
  const explorer=page.getByRole('region',{name:'地图问题'})
  await expect(explorer.getByRole('button',{name:/两江相会/})).toBeVisible()
  await explorer.getByRole('button',{name:/两江相会/}).click()
  const dialog=page.getByRole('dialog',{name:'地图观察'})
  await expect(dialog.locator('.discovery-map-stage')).toHaveAttribute('data-ready','true')
  await dialog.getByRole('button',{name:'选择地图上的 1 号位置'}).click()
  await expect(dialog.getByRole('status')).toContainText('这里是汉口')
  await dialog.getByRole('button',{name:'选择地图上的 2 号位置'}).click()
  await expect(dialog.getByRole('status')).toContainText('把武昌和另外两镇隔在两岸')
  await expect(dialog.locator('.discovery-pin').filter({hasText:'汉阳'})).toBeVisible()
  await dialog.getByRole('button',{name:'在主地图继续探索'}).click()
  await expect(dialog).toBeHidden()
  await expect.poll(()=>page.evaluate(()=>Math.abs(window.__terraAtlas!.map.getCenter().lng-114.29))).toBeLessThan(.65)
  await page.evaluate(()=>window.__terraAtlas!.map.jumpTo({center:[-5.6,35.96],zoom:6}))
  await openDiscoveries(page)
  await expect(explorer.getByRole('button',{name:/直布罗陀海峡/})).toBeVisible()
  await expect(explorer.getByRole('button',{name:/两江相会/})).toHaveCount(0)
})

test('trace branches at the confluence, follow the downstream reach to the sea and inspect its channel',async({page},info)=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.getByRole('region',{name:'地图问题'}).getByRole('button',{name:'追踪汉江与长江'}).click()
  const dialog=page.getByRole('dialog',{name:'地图观察'})
  await dialog.getByRole('button',{name:'溯汉江至襄阳'}).click()
  await expect(dialog.locator('.discovery-map-stage')).toHaveAttribute('data-station','xiangyang')
  await dialog.getByRole('button',{name:'溯汉江至丹江口'}).click()
  await dialog.getByRole('button',{name:'顺汉江至襄阳'}).click()
  await dialog.getByRole('button',{name:'顺汉江至武汉'}).click()
  await dialog.getByRole('button',{name:'溯长江至宜昌'}).click()
  await dialog.getByRole('button',{name:'顺长江至武汉'}).click()
  for(const name of ['顺长江至湖口','顺长江至南京','顺长江至长江口'])await dialog.getByRole('button',{name}).click()
  await expect(dialog.getByRole('heading',{name:'长江口',exact:true})).toBeVisible()
  const cursor=dialog.locator('.discovery-water-cursor')
  const position=await cursor.evaluate(el=>getComputedStyle(el).transform)
  await dialog.getByRole('slider',{name:'沿当前河段移动'}).press('Home')
  await expect.poll(()=>cursor.evaluate(el=>getComputedStyle(el).transform)).not.toBe(position)
  await page.screenshot({path:info.outputPath('estuary.png')})
  await dialog.getByRole('button',{name:'关闭地图观察'}).click()
  await expect(page.locator('.atlas-map[data-embedded]')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('river data failures offer a usable retry',async({page})=>{
  await page.route('**/river-trace/reaches.geojson',route=>route.abort())
  await page.getByRole('region',{name:'地图问题'}).getByRole('button',{name:'追踪汉江与长江'}).click()
  const dialog=page.getByRole('dialog',{name:'地图观察'})
  await expect(dialog.getByRole('alert')).toBeVisible()
  await page.unroute('**/river-trace/reaches.geojson')
  await dialog.getByRole('button',{name:'重试观察地图'}).click()
  await expect(dialog.getByRole('button',{name:'溯汉江至襄阳'})).toBeEnabled()
})
