import {expect,test} from '@playwright/test'
import {baseReady,selectedGeometry} from './map-readiness'
import {clickHeaderAction} from './header-actions'

test('city points are searchable, saved and shared without opening the city layer',async({page,context})=>{
  await context.grantPermissions(['clipboard-read','clipboard-write'])
  const requests:string[]=[]
  page.on('request',request=>{if(request.url().includes('auxiliary-cities.geojson'))requests.push(request.url())})
  await page.goto('/')
  await baseReady(page)
  expect(requests).toHaveLength(0)
  const input=page.getByRole('combobox',{name:'搜索地理对象'})
  const first=page.getByRole('option').first()
  await input.fill('伦敦')
  await expect(first).toContainText('United Kingdom')
  await expect(page.getByRole('option').filter({hasText:'月气候参考点'})).toBeVisible()
  await input.fill('北京市')
  await expect(first).toContainText('区域范围')
  await input.fill('广西壮族自治区')
  await expect(first).toContainText('广西')
  await expect(first).toContainText('区域范围')
  await input.fill('成都市')
  await expect(first).toContainText('Chengdu')
  await input.fill('Urumqi')
  await expect(first).toContainText('乌鲁木齐')
  await input.fill('扬州市')
  await expect(first).toContainText('Yangzhou')
  await first.click()
  const card=page.locator('.knowledge-panel')
  const restored=async()=>{
    await expect(card.locator('h2')).toHaveText('扬州')
    await selectedGeometry(page)
    await expect.poll(()=>page.evaluate(()=>{
      const map=window.__terraAtlas!.map
      return map.getLayoutProperty('city-dots','visibility')==='none'&&
        map.queryRenderedFeatures({layers:['selection-dot']}).some(f=>f.properties.id==='city-ne-1159130217')
    })).toBe(true)
  }
  await restored()
  expect(requests).toHaveLength(1)
  await card.getByRole('button',{name:'收藏地点'}).click()
  await card.getByRole('button',{name:'分享这个地点'}).click()
  const url=await page.evaluate(()=>navigator.clipboard.readText())
  expect(new URLSearchParams(new URL(url).hash.slice(1)).get('place')).toBe('city-ne-1159130217')
  await clickHeaderAction(page,'打开收藏')
  await page.getByLabel('地图视图名称').fill('运河城市')
  await page.getByRole('button',{name:'保存命名地图视图'}).click()
  await expect(page.getByRole('button',{name:'运河城市',exact:true})).toBeVisible()
  await page.reload()
  await baseReady(page)
  await clickHeaderAction(page,'打开收藏')
  await page.getByRole('button',{name:'运河城市',exact:true}).click()
  await restored()
  await page.goto('about:blank')
  await page.goto(url)
  await baseReady(page)
  await restored()
  await expect(card.getByRole('button',{name:'已收藏'})).toBeVisible()
})
