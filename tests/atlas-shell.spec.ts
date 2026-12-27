import catalogue from '../src/data/topic-index.json' with {type:'json'}
import {expect, test} from '@playwright/test'
import {baseReady, mapSettled, selectedGeometry} from './map-readiness'
import {openDiscoveries} from './theme-controls'

test.use({reducedMotion:'reduce'})

test('the current view restricts recommendations and random exploration to visible reference points', async ({page}) => {
  await page.goto('/')
  await baseReady(page)
  await page.evaluate(()=>window.__terraAtlas!.map.jumpTo({center:[-125,0], zoom:7}))
  await mapSettled(page)
  await openDiscoveries(page)
  const nearby = page.getByRole('region', {name:'附近探索'})
  const only = nearby.getByRole('checkbox',{name:'只看图内'})
  await only.check()
  await expect(nearby.locator('.suggestions button')).toHaveCount(0)
  await expect(nearby.getByRole('button',{name:'随机探索一个地方'})).toBeDisabled()
  await page.evaluate(()=>window.__terraAtlas!.map.jumpTo({center:[100.2,36.9], zoom:8}))
  await mapSettled(page)
  await expect(nearby.locator('.suggestions strong')).toHaveText(['青海湖'])
  await nearby.getByRole('button',{name:'随机探索一个地方'}).click()
  await expect(page.locator('.knowledge-panel h2')).toHaveText('青海湖')
  await selectedGeometry(page)
})

test('visible legend leaves the selected card and map tools usable', async ({page}) => {
  await page.goto('/#place=yangtze')
  await baseReady(page)
  await selectedGeometry(page)
  const area = await page.evaluate(() => {
    const rect = (selector:string)=>document.querySelector(selector)!.getBoundingClientRect()
    const legend=rect('.map-legend')
    return ['.knowledge-panel','.map-tools','.map-attribution'].map(selector=>{
      const r=rect(selector)
      return Math.max(0, Math.min(r.right, legend.right)-Math.max(r.left, legend.left))
        * Math.max(0, Math.min(r.bottom,legend.bottom)-Math.max(r.top, legend.top))
    })
  })
  expect(area).toEqual([0,0,0])
  await page.getByRole('button',{name:'展开图例'}).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button',{name:'展开图例'})).toBeFocused()
})

test('map topics open directly on phones and keep the same viewport', async ({page,isMobile})=>{
  test.skip(!isMobile,'The desktop has a permanently visible map tab')
  await page.goto('/')
  await baseReady(page)
  await mapSettled(page)
  const camera=()=>page.evaluate(()=>window.__terraAtlas!.map.getCenter().toArray())
  const before=await camera()
  await page.getByRole('button',{name:'主题地图',exact:true}).click()
  await expect(page.locator('.map-topic-library .topic-card-open')).toHaveCount(catalogue.length)
  expect(await camera()).toEqual(before)
})

test('cold reading keeps the static article when the reader bundle is unavailable',async({page})=>{
  const bundle=/\/assets\/TopicReader-[^/]+\.js/
  await page.route(bundle,route=>route.abort())
  await page.goto('/topics/landform-landscapes/#karst')
  const reload=page.getByRole('button',{name:'互动内容未加载，点此刷新'})
  await expect(reload).toBeVisible()
  await expect(page.locator('.static-reader #karst h2')).toContainText('地下水路')
  await page.unroute(bundle)
  await reload.click()
  await expect(page.locator('.app #karst h2')).toBeVisible()
})

test('navigation updates sharing metadata without carrying a map fragment', async ({page})=>{
  await page.goto('/#place=yangtze')
  await baseReady(page)
  const meta=page.locator('meta[property="og:url"]')
  await expect(meta).toHaveAttribute('content', 'https://terraatlas.zhaoguhong.com/')
  await page.getByRole('link',{name:'学主题',exact:true}).click()
  await expect(meta).toHaveAttribute('content', 'https://terraatlas.zhaoguhong.com/topics/')
  await page.locator('.study-library .topic-card-open').first().click()
  await expect(page.locator('.app .topic-reading-page h1')).toBeVisible()
  const data = JSON.parse(await page.locator('#topic-structured-data').innerText())
  expect(data.dateModified).toBeTruthy()
  await expect(meta).toHaveAttribute('content',data.mainEntityOfPage)
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content',data.headline+' · 山河图')
})

test('a pinned panel on a small tablet leaves room for its controls and legend', async ({page},info) => {
  test.skip(info.project.name !== 'desktop', 'Tablet width, desktop sidebar')
  await page.setViewportSize({width:760, height:900})
  await page.goto('/')
  await baseReady(page)
  await page.getByRole('button',{name:'固定探索面板'}).click()
  const input = page.getByRole('combobox',{name:'搜索地理对象'})
  await input.fill('长江')
  await page.locator('.search-results>button').first().click()
  await selectedGeometry(page)
  await expect(page.locator('.knowledge-panel h2')).toHaveText('长江')
  const legend = page.getByRole('complementary',{name:'地图图例'})
  await expect(legend).toBeVisible()
  const dimensions = await page.evaluate(() => {
    const element = (selector:string) => document.querySelector<HTMLElement>(selector)!
    const rect = (selector:string) => element(selector).getBoundingClientRect()
    return {fits:rect('.collapse-explorer').right<=rect('.explorer').right,
      between:rect('.map-legend').left>=rect('.explorer').right&&rect('.map-legend').right<=rect('.knowledge-panel').left,
      legendOverflow:element('.map-legend').scrollWidth-element('.map-legend').clientWidth}
  })
  expect(dimensions).toEqual({fits:true, between:true, legendOverflow:0})
  await legend.getByRole('button',{name:'展开图例'}).click()
  await expect(legend.locator('.map-legend-body')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'收起探索面板'}).click()
  await expect(page.locator('.explorer')).toBeHidden()
})
