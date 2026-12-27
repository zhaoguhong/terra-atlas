import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady,baseReady,renderFrames} from './map-readiness'

test.use({reducedMotion:'reduce'})

// Option-Tab includes links in WebKit with the default macOS keyboard settings.
const next=(page:Page,engine:string)=>page.keyboard.press(engine==='webkit'?'Alt+Tab':'Tab')

test('a gallery return restores the launch link and Tab continues through the same list',async({page,browserName})=>{
  await page.goto('/explore/')
  const story=page.locator('[data-story="grain"]')
  const cover=story.locator('.works-cover')
  await cover.evaluate(el=>el.scrollIntoView({block:'center'}))
  await cover.press('Enter')
  await page.getByRole('link',{name:'返回互动地理'}).press('Enter')
  await expect(cover).toBeFocused()
  await expect(cover).toBeInViewport()
  await next(page,browserName)
  await expect(story.locator('.works-reading')).toBeFocused()

  await page.locator('.works-intro a[href="#activities"]').press('Enter')
  const river=page.locator('.works-labs a[href$="#world-river-contrast-section-1"]')
  await river.evaluate(el=>el.scrollIntoView({block:'center'}))
  await river.press('Enter')
  await articleReady(page,'world-rivers')
  const activity=page.locator('#world-river-contrast-section-1 .activity-anchor')
  await expect(activity).toBeFocused()
  await expect(activity.locator('button').first()).toBeVisible()
  await next(page,browserName)
  await expect(activity.locator(':focus')).toBeInViewport()
  await page.goBack()
  await expect(river).toBeFocused()
  await expect(river).toBeInViewport()
  await next(page,browserName)
  await expect(page.locator('.works-labs a:focus')).toBeInViewport()
  await expect(river).not.toBeFocused()
})

test('the gallery resume link keeps focus when a new river stop changes its address',async({page})=>{
  await page.goto('/explore/')
  const cover=page.locator('[data-story="yangtze"] .works-cover')
  const resume=page.locator('.works-return')
  const station=page.getByRole('combobox',{name:'跳到沿江地点'})
  const back=page.getByRole('link',{name:'返回互动地理'})
  await cover.press('Enter')
  await station.selectOption('wuhan')
  await back.press('Enter')
  await expect(cover).toBeFocused()
  await expect(resume).toHaveAttribute('href',/stop=wuhan/)
  await resume.press('Enter')
  await station.selectOption('yichang')
  await back.press('Enter')
  await expect(resume).toHaveAttribute('href',/stop=yichang/)
  await expect(resume).toBeFocused()
  await expect(resume).toBeInViewport()
})

test('returning to the article restores the story shortcut instead of its initial paragraph',async({page})=>{
  await page.goto('/topics/china-rivers/?paragraph=0#china-water-journey-section-3')
  await articleReady(page,'china-rivers')
  const chapter=page.locator('#china-water-journey-section-3')
  await expect(chapter.locator('[data-reading-anchor="paragraph-0"]')).toBeFocused()
  const shortcut=chapter.locator('[data-reading-anchor="story-yangtze"]')
  await shortcut.evaluate(el=>el.scrollIntoView({block:'center'}))
  await shortcut.press('Enter')
  await page.getByRole('link',{name:'返回专题',exact:true}).press('Enter')
  await articleReady(page,'china-rivers')
  await expect(shortcut).toBeFocused()
  await expect(shortcut).toBeInViewport()
})

test('direct chapters and paragraph links start keyboard navigation at the reading point',async({page,browserName})=>{
  await page.goto('/topics/china-provinces/#province-gansu')
  await articleReady(page,'china-provinces')
  const province=page.locator('#province-gansu')
  await expect(province.locator('h2').first()).toBeFocused()
  await next(page,browserName)
  await expect(province.locator(':focus')).toBeInViewport()

  await page.goto('/topics/earth-hazards/?paragraph=0#section-2')
  await articleReady(page,'earth-hazards')
  await expect(page.locator('#section-2 [data-reading-anchor="paragraph-0"]')).toBeFocused()
  const selector=page.getByRole('combobox',{name:'跳转专题章节'})
  const menu=page.locator('.reading-toc-flat button')
  if(await selector.isVisible())await selector.selectOption('section-1')
  else await menu.nth(1).press('Enter')
  await expect(page.locator('#section-1 h2').first()).toBeFocused()
  if(await selector.isVisible())await selector.selectOption('introduction')
  else await menu.first().press('Enter')
  await expect(page.locator('#introduction h1')).toBeFocused()
  await expect(page.locator('#introduction h1')).toBeInViewport()
})

test('an article opened from a search leaves a new selection alone while the text loads',async({page})=>{
  const article=/\/reading\/topics\/china-rivers\.json(?:\?.*)?$/
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route(article,async route=>{await gate;await route.continue()})
  const search=page.getByRole('combobox',{name:'搜索地理对象'})
  try{
    await page.goto('/topics/')
    await page.getByRole('searchbox',{name:'搜索主题和主题成员'}).fill('南水北调中线')
    const hit=page.locator('[data-topic="china-rivers"] .topic-chapter-match').filter({hasText:'南水北调中线'})
    await Promise.all([page.waitForRequest(article),hit.press('Enter')])
    await search.fill('秦岭')
    await search.selectText()
  }finally{release()}
  await articleReady(page,'china-rivers')
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('秦岭')
  expect(await search.evaluate((el:HTMLInputElement)=>[el.selectionStart,el.selectionEnd])).toEqual([0,2])
})

test('a second tab and a rotation leave a manually selected sharing link intact',async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await page.goto('/topics/china-provinces/#province-gansu')
  await articleReady(page,'china-provinces')
  const share=page.getByRole('button',{name:'分享专题阅读'})
  await share.press('Enter')
  const input=page.locator('.share-link-dialog input')
  await expect(input).toBeFocused()
  const other=await context.newPage()
  await other.goto(await input.inputValue())
  await articleReady(other,'china-provinces')
  await expect(other.locator('#province-gansu h2').first()).toBeFocused()
  await other.close()
  await page.bringToFront()
  const {width,height}=page.viewportSize()!
  await page.setViewportSize(width>height?{width:390,height:844}:{width:844,height:390})
  await renderFrames(page)
  await expect(input).toBeFocused()
  expect(await input.evaluate((el:HTMLInputElement)=>el.selectionStart===0&&el.selectionEnd===el.value.length)).toBe(true)
  await input.press('Escape')
  await expect(share).toBeFocused()
  await expect(share).toBeInViewport()
})

test('enlarged phone text keeps map controls and directory choices reachable',async({page,isMobile})=>{
  const activate=(target:Locator)=>isMobile?target.tap():target.click()
  const enlarge=async()=>{
    await page.evaluate(()=>{
      const root=document.documentElement
      const probe=document.querySelector('.study-navigation a')!
      const size=()=>parseFloat(getComputedStyle(probe).fontSize)
      const before=size()
      root.style.setProperty('-webkit-text-size-adjust','200%','important')
      if(size()>=1.9*before)return
      // Some engines do not expose system text zoom. Sample each element
      // before changing anything so inherited sizes are doubled only once.
      root.style.removeProperty('-webkit-text-size-adjust')
      const targets=Array.from(document.querySelectorAll('body,body *')).filter(el=>el instanceof HTMLElement)
      const sizes=targets.map(el=>parseFloat(getComputedStyle(el).fontSize))
      targets.forEach((el,i)=>el.style.setProperty('font-size',2*sizes[i]+'px','important'))
    })
    await renderFrames(page)
  }
  await page.setViewportSize({width:320,height:668})
  await page.goto('/')
  await baseReady(page)
  await enlarge()
  await activate(page.getByRole('combobox',{name:'搜索地理对象'}))
  await activate(page.getByRole('button',{name:'关闭搜索'}))
  const launches=page.locator('.topic-launch:visible')
  await expect(launches).toHaveCount(2)
  const [explore,topics]=await launches.evaluateAll(els=>els.map(el=>el.getBoundingClientRect().toJSON()))
  expect(explore.right).toBeLessThanOrEqual(topics.left)
  await activate(launches.first())
  await activate(page.getByRole('button',{name:'关闭探索面板'}))

  await page.goto('/topics/')
  const directory=page.locator('.study-library')
  await expect(directory.getByRole('searchbox')).toBeVisible()
  await enlarge()
  expect(await directory.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  const region=directory.getByRole('button',{name:'世界地理',exact:true})
  await expect(region).toBeInViewport({ratio:1})
  await activate(region)
  await expect(region).toHaveAttribute('aria-pressed','true')
})
