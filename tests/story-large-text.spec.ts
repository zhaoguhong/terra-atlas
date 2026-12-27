import {expect, test, type Locator, type Page} from '@playwright/test'

test.use({reducedMotion:'reduce'})
test.beforeEach(async({page},info)=>{
  if(info.project.name==='mobile')await page.setViewportSize({width:320,height:668})
  if(info.project.name==='mobile-landscape')await page.setViewportSize({width:568,height:320})
})

async function fit(page:Page, controls:Locator) {
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBe(0)
  const cropped=await controls.evaluateAll(items=>items.flatMap(el=>{
    const rect=el.getBoundingClientRect()
    if(!rect.width||!rect.height)return []
    const hidden=rect.left< -1||rect.right>document.documentElement.clientWidth+1||
      el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2
    return hidden?[el.getAttribute('aria-label')||el.textContent]:[]
  }))
  expect(cropped).toEqual([])
}

async function enlarge(page:Page, story:string, ready:string) {
  await page.goto('/explore/'+story+'/')
  await expect(page.locator(ready).first()).toBeVisible()
  const original=await page.evaluate(async()=>{
    await document.fonts.ready
    const heading=document.querySelector('.story-bar h1')!
    const px=(el:Element)=>parseFloat(getComputedStyle(el).fontSize)
    const size=px(heading)
    document.documentElement.style.setProperty('-webkit-text-size-adjust','200%','important')
    // WebKit in automation does not consistently expose a native text zoom.
    // Take all measurements before applying sizes to avoid multiplying
    // inherited font sizes repeatedly down the tree.
    if(px(heading)<1.8*size){
      document.documentElement.style.removeProperty('-webkit-text-size-adjust')
      const items=Array.from(document.querySelectorAll('body,body *'))
        .filter((el):el is HTMLElement=>el instanceof HTMLElement)
        .map(el=>({el,size:px(el)}))
      for(const item of items)if(item.size)item.el.style.setProperty('font-size',item.size*2+'px','important')
    }
    window.scrollTo(0,0)
    return size
  })
  await expect(page.locator('html')).toHaveAttribute('data-story-text','large')
  const heading=await page.locator('.story-bar h1').evaluate(el=>({
    top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom,
    tools:document.querySelector('.story-bar nav')!.getBoundingClientRect().top,
    size:parseFloat(getComputedStyle(el).fontSize)
  }))
  expect(heading.top).toBeGreaterThanOrEqual(-1)
  expect(heading.bottom).toBeLessThanOrEqual(heading.tools+1)
  expect(heading.size).toBeGreaterThanOrEqual(original*1.9)
  await fit(page,page.locator('.story-bar :is(h1,a,button)'))
}

async function tools(page:Page) {
  const visible=await page.locator('.story-bar :is(a,button)').evaluateAll(items=>items.every(el=>{
    const b=el.getBoundingClientRect()
    const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)
    return b.top>=-1&&b.bottom<=innerHeight&&hit&&el.contains(hit)
  }))
  expect(visible).toBe(true)
  const toggle=page.getByRole('button',{name:/切换.+模式/}).first()
  const previous=await toggle.getAttribute('aria-label')
  await toggle.click()
  await expect(toggle).not.toHaveAttribute('aria-label',previous!)
}

test('large text: grain metrics, all seven years and reset are inside the board',async({page})=>{
  await enlarge(page,'grain','.grain-controls')
  const years=page.getByRole('group',{name:'统计年份'}).getByRole('button')
  await expect(years).toHaveCount(7)
  await fit(page,page.locator('.grain-controls button,.grain-preset button,.grain-trend-plot button'))
  await years.first().click()
  await expect(years.first()).toHaveAttribute('aria-pressed','true')
  await years.last().click()
  await expect(years.last()).toHaveAttribute('aria-pressed','true')
  await page.getByRole('group',{name:'地图指标'}).getByRole('button',{name:'单产'}).click()
  await expect(page.locator('.grain-national')).toContainText('单产')
  await page.getByRole('button',{name:'恢复最初的对比'}).click()
  await expect(page.locator('.grain-national')).toContainText('总产量')
  await tools(page)
})

test('large text: Qinling map and six chapter buttons stay independently navigable',async({page})=>{
  await enlarge(page,'qinling','.qinling-overview button')
  const chapter=page.locator('.qinling-overview button')
  await fit(page,chapter)
  const frame=page.locator('[data-q-scene="1"]')
  const region=frame.locator('.story-pan-window')
  if(page.viewportSize()!.width<600){
    await expect(region).toHaveAttribute('tabindex','0')
    await frame.getByRole('button',{name:'向西看'}).click()
    await expect.poll(()=>region.evaluate(el=>el.scrollLeft)).toBeLessThanOrEqual(1)
    await frame.getByRole('button',{name:'向东看'}).click()
    await expect.poll(()=>region.evaluate(el=>el.scrollLeft)).toBeGreaterThan(1)
  }
  await chapter.last().click()
  await expect(chapter.last()).toHaveAttribute('aria-current','step')
  await tools(page)
  await chapter.first().press('Enter')
  await expect(chapter.first()).toHaveAttribute('aria-current','step')
  await page.evaluate(()=>{
    document.documentElement.style.removeProperty('-webkit-text-size-adjust')
    document.querySelectorAll('body,body *').forEach(el=>{
      if(el instanceof HTMLElement&&el.style.getPropertyPriority('font-size')==='important')el.style.removeProperty('font-size')
    })
  })
  await expect(page.locator('html')).not.toHaveAttribute('data-story-text')
  await expect(frame.locator('.story-pan-tools')).toBeHidden()
  await fit(page,chapter)
})

test('large text: Hexi controls and keyboard grid remain accessible',async({page})=>{
  await enlarge(page,'hexi','.hx-places button')
  await fit(page,page.locator('.hx-top button,.hx-tools button,.hx-insets button'))
  const last=page.locator('.hx-places button').last()
  await last.click()
  await expect(last).toHaveAttribute('aria-pressed','true')
  const rivers=page.getByRole('button',{name:'河道',exact:true})
  await rivers.click()
  await expect(rivers).toHaveAttribute('aria-pressed','false')
  const grid=page.getByRole('grid')
  const selected=await grid.getAttribute('aria-activedescendant')
  await grid.press('ArrowRight')
  await expect(grid).not.toHaveAttribute('aria-activedescendant',selected!)
  await page.locator('.hx-inset.hx-b').click()
  await expect(page.locator('.hx-inset.hx-b')).toHaveAttribute('aria-pressed','true')
  await page.locator('.hx-start').click()
  await expect(page.locator('.hx-task-choices')).toBeVisible()
  await fit(page,page.locator('.hx-task-choices button,.hx-task-prompt button'))
  await tools(page)
})

test('large text: Sichuan labels, selection and grid size remain in sync',async({page})=>{
  await enlarge(page,'sichuan','.sc-town-list button')
  await fit(page,page.locator('.sc-tools button,.sc-map-tools button,.sc-map-tools label'))
  const size=page.getByRole('button',{name:'36 km'})
  await size.click()
  await expect(size).toHaveAttribute('aria-pressed','true')
  const danba=page.locator('.sc-town-list').getByRole('button',{name:'丹巴'})
  await danba.click()
  const town=page.locator('.sc-town[aria-label="定位丹巴"]')
  await expect(town).toHaveAttribute('aria-pressed','true')
  // Bring the map into view vertically without moving its horizontal window.
  await town.evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-innerHeight/2))
  await expect(town).toBeInViewport({ratio:.9})
  await expect(page.locator('.sc-town:visible')).not.toHaveCount(0)
  const covered=await page.locator('.sc-town:visible').evaluateAll(items=>items.some((first,i)=>{
    const a=first.getBoundingClientRect()
    return items.slice(i+1).some(second=>{
      const b=second.getBoundingClientRect()
      return Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&
        Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2
    })
  }))
  expect(covered).toBe(false)
  await page.locator('.sc-field').press('ArrowRight')
  await expect(danba).toHaveAttribute('aria-pressed','false')
})

test('large text: ocean scale and both temperature readings remain usable',async({page})=>{
  await enlarge(page,'ocean','.oc-map canvas[data-ready=true]')
  await fit(page,page.locator('.oc button,.oc summary,.oc a,.oc-cells small,.oc-tools label'))
  await page.getByRole('button',{name:'北大西洋',exact:true}).click()
  await expect(page.locator('.oc-cells strong')).toHaveText(['0.5℃','12.1℃'])
  await page.locator('.oc-table summary').click()
  await fit(page,page.locator('.oc-table button,.oc-table td,.oc-key span,.oc-key>div'))
  await tools(page)
})
