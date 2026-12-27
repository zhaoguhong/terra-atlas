import { test, expect } from '@playwright/test'
import { baseReady, mapSettled, selectedGeometry, sourceLoaded } from './map-readiness'
import { chooseTheme } from './theme-controls'
import { clickHeaderAction } from './header-actions'

test('older WebViews can load the base map and fill the screen with the production styles', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(AbortSignal.prototype, 'throwIfAborted')
    Reflect.deleteProperty(AbortSignal.prototype, 'reason')
  })
  // Exercise the minified CSS. A current browser with an old user agent still parses new syntax.
  await page.route('**/*.css', async route => {
    const response = await route.fetch()
    const body = (await response.text())
      .replace(/@media[^{]*[<>][^{]*\{/g, '@media not all{')
      .replace(/(\d)[ds]vh\b/g, '$1unsupportedvh')
      .replaceAll(':has(', ':unsupported-has(')
    await route.fulfill({ response, body })
  })
  await page.goto('./')
  await baseReady(page)
  await mapSettled(page)
  const layout = await page.evaluate(() => {
    const canvas = window.__terraAtlas!.map.getCanvas().getBoundingClientRect()
    const header = document.querySelector('.header')!.getBoundingClientRect()
    return { top: canvas.top, headerBottom: header.bottom, bottom: canvas.bottom, screen: innerHeight }
  })
  expect(layout.top).toBeCloseTo(layout.headerBottom, 0)
  expect(layout.bottom).toBeCloseTo(layout.screen, 0)
  await expect(page.getByRole('combobox', { name: '搜索地理对象' })).toBeInViewport({ ratio: 1 })
  if (isMobile) {
    await expect(page.getByRole('button', { name: '更多操作' })).toBeInViewport({ ratio: 1 })
    const topics = page.getByRole('button', { name: '主题地图', exact: true })
    await expect(topics).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: '展开图例' }).click()
    await expect(topics).toBeHidden()
    await page.getByRole('button', { name: '收起图例' }).click()
    await expect(topics).toBeVisible()
  }
})

test('static topic HTML renders lazy activities without server diagnostics', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false })
  try {
    const response = await page.goto(new URL('topics/china-regions/', baseURL).href)
    expect(response?.ok()).toBe(true)
    const html = await response!.text()
    expect(html).not.toContain(process.cwd())
    expect(html).not.toMatch(/<template\b[^>]*\bdata-(?:stck|msg)=/)
    await expect(page.getByRole('button', { name: '北纬 30° 看海拔' })).toBeVisible()
  } finally {
    await page.close()
  }
})

test('bundled full articles, local images and case navigation work below the configured base path',async({page,baseURL})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('response',response=>{if(response.status()>=400)errors.push(`HTTP ${response.status()}: ${response.url()}`)})
  const expectedHome = new URL(new URL(baseURL!).pathname, process.env.SITE_ORIGIN || 'https://terraatlas.zhaoguhong.com')
  const response = await page.goto('./')
  expect(await response!.text()).toContain(`rel="canonical" href="${expectedHome.href}"`)
  await baseReady(page)
  await page.getByRole('link',{name:'学主题',exact:true}).click()
  await page.getByRole('searchbox',{name:'搜索主题和主题成员'}).fill('喀斯特')
  await page.getByRole('link',{name:'阅读专题：常见地貌与中国典型景观',exact:true}).click()
  const article=page.locator('.topic-reading-page:not([hidden])')
  await expect(article.locator('h1')).toHaveText('常见地貌与中国典型景观')
  const articleUrl = new URL('topics/landform-landscapes/', expectedHome).href
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', articleUrl)
  expect(JSON.parse(await page.locator('#topic-structured-data').innerText()).mainEntityOfPage).toBe(articleUrl)
  const cover=article.locator('img').first()
  await expect.poll(()=>cover.evaluate((image:HTMLImageElement)=>image.naturalWidth)).toBeGreaterThan(0)
  expect(await cover.getAttribute('src')).toContain(new URL('media/reading/',baseURL).pathname)
  const chapterSelect=article.getByRole('combobox',{name:'跳转专题章节',exact:true})
  if(await chapterSelect.isVisible())await chapterSelect.selectOption('karst')
  else await article.getByRole('navigation',{name:'专题章节'}).getByRole('button',{name:'喀斯特：从地表峰林到地下水路',exact:true}).click()
  await article.locator('[data-reading-section="karst"]').getByRole('button',{name:'在地图上看 · 桂林喀斯特 · 漓江段',exact:true}).click()
  await expect(page.locator('.knowledge-panel h2')).toHaveText('桂林喀斯特 · 漓江段')
  await selectedGeometry(page)
  await page.locator('.reading-return-button').click()
  await expect(article).toBeVisible()
  expect(errors).toEqual([])
})

test('production map, reading, bookmarks and shared links work', async ({ page, context }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`)
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('./')
  await baseReady(page)
  await mapSettled(page)
  await page.waitForFunction(() => window.__terraAtlas!.map.queryRenderedFeatures({ layers: ['place-labels'] }).some(feature => /[\u3400-\u9fff]/.test(String(feature.properties?.name || ''))))
  expect(await page.evaluate(() => window.__terraAtlas!.map.queryRenderedFeatures({ layers: ['land-fill'] }).length)).toBeGreaterThan(0)
  await page.getByRole('combobox', { name: '搜索地理对象' }).fill('长江')
  await page.locator('.search-results>button').first().click()
  await expect(page.locator('.knowledge-panel h2')).toHaveText('长江')
  await selectedGeometry(page)
  await expect(page.locator('.sources a').first()).toHaveAttribute('href', /^https:/)
  const handle = page.getByRole('button', { name: '调整阅读面板大小', exact: true })
  if (await handle.isVisible()) await handle.press('End')
  await page.getByRole('button', { name: '收藏地点', exact: true }).click()
  await page.getByRole('button', { name: '分享这个地点', exact: true }).click()
  await expect(page.locator('.toast')).toContainText('已复制')
  const link = await page.evaluate(() => navigator.clipboard.readText())
  const original = new URL(page.url())
  expect(new URL(link).pathname).toBe(original.pathname)
  expect(new URL(link).hash).toContain('place=')
  await page.goto(link)
  await baseReady(page)
  await selectedGeometry(page)
  await expect(page.locator('.knowledge-panel h2')).toHaveText('长江')
  await page.reload()
  await baseReady(page)
  await selectedGeometry(page)
  if (await handle.isVisible()) await handle.press('End')
  await expect(page.getByRole('button', { name: '已收藏', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: info.outputPath(`${info.project.name}.png`) })
  expect(errors, 'runtime and resource errors').toEqual([])
})

test('theme, rendered climate legend and bundled licenses work', async ({ page, request }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('./')
  await baseReady(page)
  await chooseTheme(page, '气候分布与成因')
  await sourceLoaded(page, 'climate')
  await mapSettled(page)
  await expect(page.getByRole('complementary', { name: '地图图例', exact: true })).toBeVisible()
  await expect(page.locator('.map-legend')).toContainText('气候')
  expect(await page.evaluate(() => window.__terraAtlas!.map.getLayoutProperty('climate-fill', 'visibility'))).toBe('visible')
  expect(await page.evaluate(() => window.__terraAtlas!.map.queryRenderedFeatures({ layers: ['climate-fill'] }).length)).toBeGreaterThan(0)
  for (const [path, text] of [
    ['third-party-notices.txt', 'BasinATLAS v1.0'],
    ['licenses/LICENSE', 'Terra Atlas contributors'],
    ['licenses/LICENSE-CONTENT.md', 'CC BY 4.0'],
    ['licenses/CC-BY-4.0.txt', 'Attribution 4.0 International'],
  ]) {
    const response = await request.get(path)
    expect(response.ok(), path).toBe(true)
    expect(await response.text(), path).toContain(text)
  }
  await clickHeaderAction(page, '资料与关于')
  const links = page.getByRole('dialog').locator('.source-links a')
  const basePath = new URL(page.url()).pathname
  for (const href of await links.evaluateAll(nodes => nodes.map(node => node.getAttribute('href')!))) {
    expect(href.startsWith(basePath), href).toBe(true)
    const response = await request.get(href)
    expect(response.ok(), href).toBe(true)
  }
  expect(errors, 'theme runtime errors').toEqual([])
})

test('static exploration, every canonical route and activity deep links respect the configured prefix',async({page,baseURL,request})=>{
  const problems:string[]=[]
  page.on('pageerror',e=>problems.push(e.message))
  page.on('response',r=>{if(r.status()>=400)problems.push(r.url())})
  const prefix=new URL(baseURL!).pathname
  const publicOrigin=process.env.SITE_ORIGIN||'https://terraatlas.zhaoguhong.com'
  const response=await page.goto('explore/')
  const html=await response!.text()
  expect(html).toContain('class="works-catalogue"')
  await expect(page.locator('.story-bar')).toBeVisible()
  const works=await page.locator('.works-catalogue .works-cover').evaluateAll(items=>items.map(a=>a.getAttribute('href')!))
  expect(works.length).toBeGreaterThanOrEqual(8)
  for(const href of works){
    expect(href.startsWith(prefix+'explore/')).toBe(true)
    const file=await request.get(href)
    expect(file.ok(),href).toBe(true)
    const source=await file.text()
    expect(source).toContain('rel="canonical" href="'+new URL(href,publicOrigin).href+'"')
    expect(source).toContain('href="'+prefix+'topics/')
    expect(source).not.toContain(process.cwd())
  }
  await page.locator('.works-cover[href$="/yangtze/"]').click()
  await expect(page.getByRole('combobox',{name:'跳到沿江地点'})).toHaveValue('tuotuo')
  await expect(page.locator('.water-projection img')).toHaveJSProperty('naturalWidth',3233)
  await page.locator('.story-back').click()
  const experiment=page.locator('.works-labs a[href$="#china-water-journey-section-3"]')
  await experiment.click()
  const panel=page.locator('.topic-reading-page:not([hidden])')
  await expect(panel.locator('[data-reading-section="china-water-journey-section-3"] .activity-anchor')).toBeInViewport()
  expect(new URL(page.url()).pathname).toBe(prefix+'topics/china-rivers/')
  const sources=await request.get('data/explore-sources.json')
  expect((await sources.json()).works.length).toBe(works.length)
  expect(problems).toEqual([])
})
