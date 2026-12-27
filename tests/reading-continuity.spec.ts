import {test,expect,type Locator} from '@playwright/test'
import {articleReady} from './map-readiness'

test.use({reducedMotion:'reduce',colorScheme:'light'})

test('slow or failed directory script leaves working links and offers a retry',async({page})=>{
  const bundle=/\/assets\/TopicLibrary-[^/]+\.js(?:\?.*)?$/
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route(bundle,async route=>{await gate;await route.abort()})
  try{
    await Promise.all([page.waitForRequest(bundle),page.goto('/topics/',{waitUntil:'commit'})])
    const directory=page.locator('main.static-directory')
    const article=directory.locator('a[href$="/china-provinces/"]')
    await expect(article).toBeVisible()
    await expect(directory.locator('a[href$="/explore/yangtze/"]')).toBeVisible()
    release()
    const retry=page.getByRole('button',{name:'目录搜索未加载，点此刷新'})
    await expect(retry).toBeVisible()
    await expect(article).toBeVisible()
    await page.unroute(bundle)
    await retry.click()
    await expect(page.getByRole('searchbox',{name:'搜索主题和主题成员'})).toBeEnabled()
    await expect(directory).toHaveCount(0)
  }finally{release()}
})

function offset(target:Locator){
  return target.evaluate(el=>{
    const panel=el.closest('.reading-body')!
    return el.getBoundingClientRect().top-panel.getBoundingClientRect().top
  })
}
async function visibleInPanel(target:Locator){
  await expect.poll(()=>target.evaluate(el=>{
    const box=el.getBoundingClientRect(),panel=el.closest('.reading-body')!.getBoundingClientRect()
    return box.top>=panel.top&&box.bottom<=panel.bottom
  })).toBe(true)
}

test('resize, reload and rotate back retain a deep chapter even after touching the article',async({page})=>{
  const size=page.viewportSize()!
  const other=size.width>size.height?{width:390,height:844}:{width:844,height:390}
  await page.goto('/topics/china-provinces/#province-gansu')
  await articleReady(page,'china-provinces')
  const chapter=page.locator('[data-reading-section="province-gansu"]')
  const nearTop=()=>expect.poll(async()=>Math.abs((await offset(chapter))-18)).toBeLessThan(6)
  await nearTop()
  await chapter.locator('h2').click()
  await page.setViewportSize(other)
  await nearTop()
  await page.reload()
  await articleReady(page,'china-provinces')
  await nearTop()
  await page.setViewportSize(size)
  await nearTop()
})

test('a reading case remains on screen after rotating on the map and traversing browser history',async({page})=>{
  const size=page.viewportSize()!
  await page.goto('/topics/world-rivers/#world-lakes-module-rift')
  await articleReady(page,'world-rivers')
  const card=page.locator('[data-reading-section="world-lakes-module-rift"] [data-place-id="baikal"]')
  await card.evaluate(el=>el.scrollIntoView({block:'center'}))
  await card.click()
  const back=page.locator('.reading-return-button')
  await expect(back).toBeVisible()
  await page.setViewportSize(size.width>size.height?{width:390,height:844}:{width:844,height:390})
  await back.click()
  await expect(card).toBeFocused()
  await visibleInPanel(card)
  await page.goBack()
  await expect(back).toBeVisible()
  await page.goBack()
  await expect(card).toBeFocused()
  await visibleInPanel(card)
})

test('a previously open catalogue can follow later progress without replacing an active reading tab',async({page,context})=>{
  await page.goto('/topics/')
  const card=page.locator('[data-topic="china-provinces"] .topic-card-open')
  await expect(card).toBeVisible()
  const other=await context.newPage()
  await other.goto('/topics/china-provinces/#province-gansu')
  await articleReady(other,'china-provinces')
  await other.close()
  await page.bringToFront()
  await expect(page.locator('.study-resume').filter({hasText:'继续阅读'})).toContainText('甘肃')
  await card.click()
  await articleReady(page,'china-provinces')
  const chapter=page.locator('[data-reading-section="province-gansu"]')
  await expect.poll(async()=>Math.abs((await offset(chapter))-18)).toBeLessThan(6)
})

test('keyboard jumps into a series and returns to the originating card on browser back',async({page})=>{
  await page.goto('/topics/')
  const jump=page.locator('button.journal-jump').filter({hasText:'系列'})
  await jump.press('Enter')
  await expect(page.locator('.journal-series h2')).toBeFocused()
  await expect(page.locator('.journal-series h2')).toBeInViewport()
  const card=page.locator('[data-topic="map-population"] .topic-card-open')
  await card.evaluate(el=>el.scrollIntoView({block:'center'}))
  await card.press('Enter')
  await articleReady(page,'map-population')
  await page.goBack()
  await expect(card).toBeFocused()
  await expect(card).toBeInViewport()
})

test('night mode persists from gallery to work and article without replacing bookmarks',async({page})=>{
  await page.addInitScript(()=>{
    if(!localStorage.getItem('terra-atlas-v1'))localStorage.setItem('terra-atlas-v1',JSON.stringify({savedTopics:['china-regions']}))
  })
  await page.goto('/explore/')
  const html=page.locator('html')
  await page.getByRole('button',{name:'切换夜间模式'}).click()
  await expect(html).toHaveAttribute('data-theme','dark')
  await page.locator('.works-cover[href*="/qinling/"]').first().click()
  await expect(page.locator('.story-bar h1')).toBeVisible()
  await expect(html).toHaveAttribute('data-theme','dark')
  await page.reload()
  await expect(page.getByRole('button',{name:'切换日间模式'})).toBeVisible()
  await page.locator('.story-bar a[aria-label^="阅读全文"]').click()
  await articleReady(page,'china-regions')
  await expect(html).toHaveAttribute('data-theme','dark')
  await expect(page.getByRole('button',{name:'取消收藏专题',exact:true})).toBeVisible()
})

test('reload remembers a measured depth but a freshly opened copy of that link has its own controls',async({page,context})=>{
  const url='/topics/china-near-seas/?activity=1#four-seas'
  await page.goto(url)
  const lab=page.locator('.sf-shelf-profile')
  await lab.getByRole('button',{name:'黄海'}).click()
  await lab.getByRole('button',{name:'剖面最深处'}).click()
  await page.reload()
  await expect(lab.getByRole('button',{name:'黄海'})).toHaveAttribute('aria-pressed','true')
  await expect(lab.locator('.sf-readout b')).toHaveText('104 米')
  const fresh=await context.newPage()
  await fresh.goto(url)
  await expect(fresh.locator('.sf-shelf-profile .sf-readout b')).toHaveText('114 米')
  await fresh.close()
})
