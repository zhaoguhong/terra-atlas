import {expect,test,type Locator,type Page} from '@playwright/test'
import {baseReady,renderFrames} from './map-readiness'
import {openDiscoveries} from './theme-controls'

async function position(link:Locator,move=false){
  return link.evaluate((a,move)=>{
    const panel=a.closest<HTMLElement>('.explorer-scroll')||a.closest<HTMLElement>('.knowledge-scroll')!
    const nav=panel.querySelector<HTMLElement>('.topic-sticky-nav')
    const top=panel.getBoundingClientRect().top+panel.clientTop+(nav&&getComputedStyle(nav).position==='sticky'?nav.offsetHeight:0)
    const room=panel.getBoundingClientRect().bottom-top-a.getBoundingClientRect().height
    if(move)panel.scrollTop+=a.getBoundingClientRect().top-top-room*.4
    const rect=a.getBoundingClientRect()
    return {scroll:panel.scrollTop,relative:(rect.top-top)/room,visible:document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)?.closest('a')===a}
  },move)
}

async function leave(page:Page,link:Locator,keyboard=false){
  await expect(link).toBeVisible()
  await renderFrames(page)
  await position(link,true)
  await renderFrames(page)
  const before=await position(link)
  expect(before.visible).toBe(true)
  expect(before.scroll).toBeGreaterThan(20)
  if(keyboard)await link.press('Enter')
  else if(test.info().project.use.hasTouch)await link.tap()
  else await link.click()
  await expect(page.getByRole('link',{name:'返回地图',exact:true})).toBeVisible()
  return before
}

async function returned(page:Page,link:Locator,before:Awaited<ReturnType<typeof position>>,rotated=false){
  await expect(link).toBeVisible()
  await baseReady(page)
  await expect.poll(async()=>{
    const after=await position(link)
    return after.visible&&(rotated?Math.abs(after.relative-before.relative)<.05:Math.abs(after.scroll-before.scroll)<3)
  }).toBe(true)
}

test('map place restores the launching link on browser Back, then yields to the reader',async({page},info)=>{
  await page.goto('/#place=qinling')
  await baseReady(page)
  const link=page.locator('.place-stories a[href*="/explore/qinling/"]')
  await expect(link).toBeVisible()
  const full=page.getByRole('button',{name:'卡片全屏',exact:true}).first()
  if(await full.isVisible())await full.click()
  const before=await leave(page,link,!info.project.use.hasTouch)
  await page.getByRole('navigation',{name:'秦岭六幕'}).getByRole('button').nth(3).click()
  await expect.poll(()=>new URLSearchParams(new URL(page.url()).hash.slice(1)).get('step')).toBe('4')
  if(!info.project.use.hasTouch){
    const copied=await page.context().newPage()
    try{
      await copied.goto('/#place=qinling')
      await expect(copied.locator('.place-stories')).toBeVisible()
      await renderFrames(copied)
      expect(await copied.locator('.knowledge-scroll').evaluate(e=>e.scrollTop)).toBe(0)
    }finally{await copied.close()}
  }
  await page.goBack()
  await returned(page,link,before)
  if(!info.project.use.hasTouch)await expect(link).toBeFocused()
  const panel=page.locator('.knowledge-scroll')
  await panel.evaluate(e=>{e.scrollTop=0})
  await renderFrames(page)
  expect(await panel.evaluate(e=>e.scrollTop)).toBe(0)
  await page.getByRole('button',{name:'关闭知识卡片',exact:true}).first().click()
  await expect(panel).toHaveCount(0)
})

test('map topic member restores the visible link below sticky navigation after rotation',async({page},info)=>{
  await page.goto('/#topic=china-regions&place=qinling')
  await baseReady(page)
  const link=page.locator('.topic-reader .place-stories a[href*="/explore/qinling/"]')
  const before=await leave(page,link)
  if(info.project.use.hasTouch){
    const {width,height}=page.viewportSize()!
    await page.setViewportSize({width:height,height:width})
  }
  await page.getByRole('link',{name:'返回地图',exact:true}).click()
  await returned(page,link,before,!!info.project.use.hasTouch)
  await page.getByRole('button',{name:'主题全览',exact:true}).click()
  await expect(page.locator('.topic-map-guide')).toBeVisible()
  expect(await page.locator('.explorer-scroll').evaluate(e=>e.scrollTop)).toBe(0)
})

for(const interrupt of [false,true])test(interrupt?'map guide lets readers scroll while the response is pending':'map guide restores after a delayed response',async({page})=>{
  await page.goto('/#topic=china-regions')
  await baseReady(page)
  const link=page.locator('.topic-reader .reading-stories a[href*="/explore/qinling/"]')
  const before=await leave(page,link)
  let resume!:()=>void
  const delay=new Promise<void>(done=>{resume=done})
  await page.route('**/reading/guides/china-regions.json*',async route=>{
    await delay
    await route.continue()
  })
  await page.goBack()
  try{
    await expect(page.locator('.topic-reader')).toBeVisible()
    await renderFrames(page)
    if(interrupt){
      const panel=page.locator('.explorer-scroll')
      await panel.dispatchEvent('wheel',{deltaY:-100})
      // Cached pages can already show the full guide on pageshow.
      await panel.evaluate(e=>{e.scrollTop=0})
    }
  }finally{resume()}
  if(interrupt){
    await expect(link).toBeVisible()
    await baseReady(page)
    expect((await position(link)).scroll).toBe(0)
  }else await returned(page,link,before)
})

test('map catalogue search returns to the work selected in the sidebar',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  await openDiscoveries(page)
  await page.locator('.panel-tabs').getByRole('button',{name:'主题地图',exact:true}).click()
  const field=page.getByRole('searchbox',{name:'搜索主题和主题成员'})
  await field.fill('四川盆地')
  const link=page.locator('.map-topic-library .journal-search-stories a').last()
  const before=await leave(page,link)
  await page.goBack()
  await expect(field).toHaveValue('四川盆地')
  await returned(page,link,before)
})
