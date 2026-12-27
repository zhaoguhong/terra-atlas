import {test,expect,type Locator,type Page} from '@playwright/test'
import {articleReady,renderFrames} from './map-readiness'

test.use({reducedMotion:'reduce'})
const polar=(page:Page)=>page.locator('.works-labs a[href*="/world-polar-comparison/"]')
const top=(link:Locator)=>link.evaluate(el=>el.getBoundingClientRect().top)

async function visibleFocus(link:Locator){
  await expect(link).toBeFocused()
  await expect.poll(()=>link.evaluate(el=>{
    const row=el.getBoundingClientRect()
    const bar=document.querySelector('.story-bar')!.getBoundingClientRect()
    return row.top>=bar.bottom-1&&row.bottom<=window.innerHeight+1
  })).toBe(true)
}

async function returnToLink(page:Page){
  await page.goto('/explore/')
  await page.locator('.works-intro a[href="#activities"]').press('Enter')
  const link=polar(page)
  await link.evaluate(el=>el.scrollIntoView({block:'center'}))
  const before=await top(link)
  await link.press('Enter')
  await articleReady(page,'world-polar-comparison')
  await page.goBack()
  await expect(link).toBeFocused()
  await expect.poll(async()=>Math.abs(await top(link)-before)).toBeLessThan(4)
}

test('a second gallery return after rotation still focuses the selected activity, without altering a fresh shared link',async({page,context})=>{
  await returnToLink(page)
  await page.goForward()
  await articleReady(page,'world-polar-comparison')
  const {width,height}=page.viewportSize()!
  await page.setViewportSize({width:height,height:width})
  await page.goBack()
  const link=polar(page)
  await visibleFocus(link)
  await expect(page).toHaveURL(/\/explore\/#activities$/)
  const shared=await context.newPage()
  try{
    await shared.goto(page.url())
    await expect(shared.locator('#activities')).toBeInViewport()
    await expect(polar(shared)).not.toBeFocused()
  }finally{await shared.close()}
  await page.reload()
  await visibleFocus(link)
})

test('a manual scroll, a different experiment and a section jump replace the previous gallery target',async({page})=>{
  await returnToLink(page)
  const other=page.locator('.works-labs a[href$="#coast-band"]')
  await other.evaluate(el=>{
    window.dispatchEvent(new WheelEvent('wheel',{deltaY:600}))
    el.scrollIntoView({block:'center'})
  })
  await renderFrames(page)
  const after=await top(other)
  // A quick reload can snapshot this entry before pagehide. Do not wait for
  // a debounce timer or inspect the private history marker.
  await page.reload()
  await expect.poll(async()=>Math.abs(await top(other)-after)).toBeLessThan(4)
  await expect(polar(page)).not.toBeFocused()
  await other.press('Enter')
  await articleReady(page,'australia-coast')
  await page.goBack()
  await expect(other).toBeFocused()
  await expect(other).toBeInViewport()
  await page.locator('.works-intro a[href="#works"]').press('Enter')
  await expect(page.locator('#works')).toBeFocused()
  await page.reload()
  await expect(page.locator('#works')).toBeInViewport()
  await expect(other).not.toBeFocused()
})
