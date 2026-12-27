import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady,baseReady,mapSettled} from './map-readiness'

test.use({reducedMotion:'reduce'})

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const activate=(target:Locator,touch:boolean)=>touch?target.tap():target.click()

async function checkReturn(page:Page,title:string){
  const label='返回刚才的阅读 · '+title
  const back=button(page,label)
  await expect(back).toBeVisible()
  await expect(back).toHaveAttribute('title',label)
  // A visible button may still cover the tools, or be covered by a sheet.
  // Check the actual hit target as well as each adjacent control's bounds.
  await expect.poll(()=>back.evaluate(el=>{
    const box=el.getBoundingClientRect()
    if(box.width<40||box.height<40||box.x<0||box.y<0||box.right>innerWidth||box.bottom>innerHeight)return 'outside viewport'
    if(!el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)))return 'return button obscured'
    const neighbours='.map-tools,.mobile-sheet-handle,.landscape-sheet-actions,.layer-panel,.atlas-route-panel,.map-legend,.topic-launch,.mobile-reading-sheet:not(.sheet-full)'
    for(const other of document.querySelectorAll(neighbours)){
      const r=other.getBoundingClientRect()
      if(!r.width||!r.height||getComputedStyle(other).visibility!=='visible')continue
      if(box.left<r.right&&box.right>r.left&&box.top<r.bottom&&box.bottom>r.top)return other.className
    }
    return ''
  })).toBe('')
  return back
}

const chapter='world-lakes-module-rift'
const title='世界河流与湖泊'
async function openLake(page:Page,touch:boolean){
  await page.goto('/topics/world-rivers/#'+chapter)
  await articleReady(page,'world-rivers')
  const lake=page.locator('[data-reading-section="'+chapter+'"] [data-place-id="baikal"]')
  await lake.evaluate(el=>el.scrollIntoView({block:'center'}))
  await activate(lake,touch)
  await baseReady(page)
  await checkReturn(page,title)
  return lake
}

test('the map tools can zoom and open the layer and route panels without returning to the article',async({page,hasTouch})=>{
  const lake=await openLake(page,hasTouch)
  await mapSettled(page)
  const zoom=await page.evaluate(()=>window.__terraAtlas!.map.getZoom())
  await activate(button(page,'放大地图'),hasTouch)
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.getZoom())).toBeGreaterThan(zoom)
  await activate(button(page,'打开图层面板'),hasTouch)
  await expect(page.locator('.layer-panel')).toBeVisible()
  await checkReturn(page,title)
  await activate(button(page,'关闭图层面板'),hasTouch)
  const route=button(page,'画路线')
  await activate(route,hasTouch)
  await expect(page.locator('.atlas-route-panel')).toBeVisible()
  if(hasTouch)await expect(page.locator('.map-legend')).toBeHidden()
  await checkReturn(page,title)
  await activate(route,hasTouch)
  await expect(page.locator('.atlas-route-panel')).toBeHidden()
  const viewport=page.viewportSize()!
  if(hasTouch&&viewport.width>viewport.height){
    // A split window switches from a side panel to the bottom sheet. In a
    // vertical toolbar, the last few buttons would fall behind the legend.
    await page.setViewportSize({width:544,height:320})
    await checkReturn(page,title)
    await mapSettled(page)
    const before=await page.evaluate(()=>window.__terraAtlas!.map.getZoom())
    await button(page,'缩小地图').tap()
    await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.getZoom())).toBeLessThan(before)
    await button(page,'打开图层面板').tap()
    await expect(page.locator('.layer-panel')).toBeVisible()
    await checkReturn(page,title)
    await button(page,'关闭图层面板').tap()
    await page.setViewportSize(viewport)
  }
  await activate(await checkReturn(page,title),hasTouch)
  await articleReady(page,'world-rivers')
  await expect(page).toHaveURL(/\/topics\/world-rivers\/#world-lakes-module-rift$/)
  await expect(lake).toBeFocused()
  await expect(lake).toBeInViewport()
})

test('a narrow dark map keeps the reading action clear of the selected card and layer controls',async({page,hasTouch},info)=>{
  const viewport=hasTouch?info.project.name==='mobile-landscape'?{width:568,height:320}:{width:320,height:568}:{width:820,height:900}
  await page.setViewportSize(viewport)
  await page.emulateMedia({colorScheme:'dark'})
  const lake=await openLake(page,hasTouch)
  await activate(button(page,'展开图例'),hasTouch)
  await expect(button(page,'收起图例')).toBeVisible()
  await checkReturn(page,title)
  await activate(button(page,'收起图例'),hasTouch)
  const handle=button(page,'调整阅读面板大小')
  if(hasTouch){
    for(const [key,size] of [['Home','peek'],['ArrowUp','half'],['End','full'],['Home','peek']]){
      await handle.press(key)
      await expect(handle).toHaveAttribute('data-sheet',size)
      await checkReturn(page,title)
    }
  }
  await activate(button(page,'打开图层面板'),hasTouch)
  await expect(page.locator('.layer-panel')).toBeVisible()
  await checkReturn(page,title)
  await activate(button(page,'关闭图层面板'),hasTouch)
  if(hasTouch){
    await handle.press('End')
    await expect(handle).toHaveAttribute('data-sheet','full')
  }
  await activate(await checkReturn(page,title),hasTouch)
  await articleReady(page,'world-rivers')
  await expect(lake).toBeFocused()
  await expect(lake).toBeInViewport()
})

test('a long article title keeps the full accessible name and keyboard return to its chapter',async({page})=>{
  await page.goto('/topics/landform-landscapes/#karst')
  await articleReady(page,'landform-landscapes')
  const origin=button(page,'返回地图')
  await origin.press('Enter')
  await baseReady(page)
  const back=await checkReturn(page,'常见地貌与中国典型景观')
  await back.press('Enter')
  await articleReady(page,'landform-landscapes')
  await expect(page).toHaveURL(/\/topics\/landform-landscapes\/#karst$/)
  await expect(origin).toBeFocused()
  await expect(origin).toBeInViewport()
})
