import {expect,test} from '@playwright/test'
import {articleReady} from './map-readiness'

test('a distant satellite picture waits until its chapter is near and keeps its height',async({page})=>{
  const hits:string[]=[]
  page.on('request',r=>{if(r.url().endsWith('/tibet-lakes.webp'))hits.push(r.url())})
  await page.goto('/topics/world-continents/#continents-connections')
  await articleReady(page,'world-continents')
  const picture=page.locator('.app [data-media-id="tibet-lakes"] .reading-image-button img')
  const height=()=>picture.evaluate(img=>img.getBoundingClientRect().height)
  await expect(picture).not.toBeInViewport()
  const initial=await height()
  expect(initial).toBeGreaterThan(120)
  expect(hits).toHaveLength(0)
  await picture.scrollIntoViewIfNeeded()
  await expect.poll(()=>picture.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true)
  expect(hits).toHaveLength(1)
  expect(Math.abs((await height())-initial)).toBeLessThan(1)
})

test('a failed main script leaves the full static article and photos available until retry',async({page})=>{
  const entry=/\/assets\/main-[^/]+\.js(?:\?.*)?$/
  await page.route(entry,route=>route.fulfill({status:503,headers:{'cache-control':'no-store'}}))
  await page.goto('/topics/world-continents/#continents-connections')
  const picture=page.locator('.static-reader [data-media-id="tibet-lakes"] .reading-image-button img')
  await picture.scrollIntoViewIfNeeded()
  await expect.poll(()=>picture.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true)
  await page.unroute(entry)
  await page.getByRole('button',{name:'页面功能未加载，点此刷新'}).click()
  await articleReady(page,'world-continents')
  await expect(page.locator('.app #continents-connections h2')).toBeInViewport()
})

test.describe('static figures',()=>{
  test.use({javaScriptEnabled:false})
  test('readers without JavaScript still get the original caption and satellite image',async({page})=>{
    await page.goto('/topics/world-continents/')
    const figure=page.locator('.static-reader [data-media-id="tibet-lakes"]')
    const image=figure.locator('img[src$="/tibet-lakes.webp"]')
    await image.scrollIntoViewIfNeeded()
    await expect(image).toBeInViewport()
    await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0)
    await expect(figure.locator('figcaption')).toBeVisible()
    await page.locator('.static-chapters a[href="#continents-connections"]').click()
    await expect(page.locator('.static-reader #continents-connections h2')).toBeInViewport()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
  })
})

test('ocean readers load the globe as the chapter approaches and keep the controls while scrolling',async({page})=>{
  const globe=/\/(?:assets\/WorldGlobe-[^/]+\.js|src\/components\/reading-labs\/WorldGlobe\.tsx)(?:\?.*)?$/
  const hits:string[]=[]
  page.on('request',request=>{if(globe.test(request.url()))hits.push(request.url())})
  await page.goto('/topics/world-oceans/')
  await articleReady(page,'world-oceans')
  const chapter=page.locator('[data-reading-section="southern"]')
  const lab=chapter.locator('.wg-ocean')
  await expect(chapter.locator('.reading-lab-start')).toBeAttached()
  expect(hits).toHaveLength(0)
  await chapter.locator('h2').scrollIntoViewIfNeeded()
  await expect(lab).toBeVisible()
  expect(hits).toHaveLength(1)
  const longitude=lab.getByRole('slider',{name:'沿纬线选择经度'})
  const previous=await longitude.inputValue()
  await longitude.press('ArrowUp')
  const value=await longitude.inputValue()
  expect(value).not.toBe(previous)
  await page.locator('.reading-title h1').scrollIntoViewIfNeeded()
  await lab.scrollIntoViewIfNeeded()
  await expect(longitude).toHaveValue(value)
  expect(hits).toHaveLength(1)
})

test('an inline landscape can open the full-size original, even if its small rendition is unavailable',async({page})=>{
  const name='watershed-landscape-illustration'
  const small='/media/previews/'+name+'.webp'
  const original='/media/reading/'+name+'.webp'
  const hits:string[]=[]
  page.on('request',r=>{if(r.url().includes(name+'.webp'))hits.push(new URL(r.url()).pathname)})
  await page.goto('/topics/world-rivers/')
  await articleReady(page,'world-rivers')
  const figure=page.locator('[data-media-id="'+name+'"]')
  const photo=figure.locator('.reading-image-button img')
  await photo.scrollIntoViewIfNeeded()
  const narrow=page.viewportSize()!.width<560
  const current=()=>photo.evaluate((img:HTMLImageElement)=>img.naturalWidth?new URL(img.currentSrc).pathname:'')
  await expect.poll(current).toBe(narrow?small:original)
  if(narrow)expect(hits).not.toContain(original)
  await photo.click()
  await expect.poll(()=>figure.getByRole('dialog').locator('img').evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBe(1536)
  await page.keyboard.press('Escape')
  if(!narrow)return
  await page.route('**'+small,route=>route.abort())
  await page.reload()
  await articleReady(page,'world-rivers')
  await figure.scrollIntoViewIfNeeded()
  await expect.poll(current).toBe(original)
  await expect(figure.locator('.reading-image-error')).toHaveCount(0)
})

test('leaving an article while its activity module is pending produces no runtime errors',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  const bundle=/\/(?:assets\/PopulationLanguageActivities-[^/]+\.js|src\/components\/PopulationLanguageActivities\.tsx)(?:\?.*)?$/
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route(bundle,async route=>{await gate;await route.continue()})
  try{
    const pending=page.waitForRequest(bundle)
    await page.goto('./topics/population/',{waitUntil:'domcontentloaded'})
    await articleReady(page,'map-population')
    await pending
    await page.goto('./topics/religion/',{waitUntil:'domcontentloaded'})
  }finally{release()}
  await articleReady(page,'map-religion')
  await expect(page.locator('.app .topic-reading-page h1')).toHaveText('国家宗教构成')
  await expect(page.locator('.load-recovery')).toHaveCount(0)
  expect(errors).toEqual([])
})
