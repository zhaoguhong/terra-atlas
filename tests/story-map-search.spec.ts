import {test,expect,type Page} from '@playwright/test'
import {baseReady,articleReady,mapSettled} from './map-readiness'
import {openDiscoveries} from './theme-controls'
import works from '../data/reading/explore/stories.json' with {type:'json'}

test.setTimeout(95000)
const input=(p:Page)=>p.getByRole('combobox',{name:'搜索地理对象'})
const results=(p:Page)=>p.locator('#place-search-results [role=option]')
const option=(p:Page,text:string)=>results(p).filter({hasText:text})
const reading=(p:Page)=>p.locator('.knowledge-panel .place-stories')
const camera=(p:Page)=>p.evaluate(()=>{
  const map=window.__terraAtlas!.map
  return [...map.getCenter().toArray(),map.getZoom()]
})
const sameCamera=async(p:Page,before:number[])=>{
  await mapSettled(p)
  const after=await camera(p)
  after.forEach((n,i)=>expect(n).toBeCloseTo(before[i],3))
}

test('Wuhan combines the city and climate sample with three exact stops, ahead of incidental road names',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  await input(page).fill('武汉')
  const river=option(page,'一滴水怎样走完长江')
  await expect(option(page,'武汉四环线')).toBeAttached()
  await expect(results(page).first()).toContainText('武汉城市定位点')
  await expect(results(page).first()).toContainText('地理卡片 · 月气候图')
  await expect(option(page,'武汉月气候参考点')).toHaveCount(0)
  const names=await results(page).allTextContents()
  for(const part of ['沿着一条纬线环游世界','一滴水怎样走完长江','从漠河到三亚','在武汉分清两条上游水路']){
    const i=names.findIndex(n=>n.includes(part))
    expect(i).toBeGreaterThan(0)
    expect(i).toBeLessThan(names.findIndex(n=>n.includes('武汉四环线')))
  }
  await expect(river).toContainText('互动探索 · 武汉')
  await input(page).press('Enter')
  await expect(page.locator('.knowledge-panel h2')).toHaveText('武汉')
  await expect(reading(page).locator('a')).toHaveCount(3)
  for(const link of ['yangtze/#stop=wuhan','latitude/#a=wuhan&b=cairo','china-seasons/#city=wuhan&month=6&mode=rain']){
    await expect(reading(page).locator('a[href$="/explore/'+link+'"]')).toHaveCount(1)
  }
  await expect.poll(()=>page.evaluate(()=>history.state.terraAtlasNavigation?.selection?.card.id)).toBe('wuhan')
  await page.locator('.knowledge-panel .place-expanded-details>summary').click()
  await expect(page.locator('.knowledge-panel .climate-chart svg')).toHaveAttribute('aria-label','武汉十二个月平均气温与降水图')
})

test('global search restores the selected work, query and map only on its own history entry',async({page,context})=>{
  await page.goto('/')
  await baseReady(page)
  await page.evaluate(()=>window.__terraAtlas!.map.jumpTo({center:[104.8,30.4],zoom:5.1}))
  await mapSettled(page)
  const initial=page.url()
  const before=await camera(page)
  await input(page).fill('四川盆地')
  await expect(results(page).first()).toContainText('四川盆地区域范围')
  const work=option(page,'胡焕庸线两侧')
  await work.click()
  await expect(page).toHaveURL(/explore\/population\/#/)
  await expect(page.locator('.story-back')).toHaveAccessibleName('返回地图')
  expect(decodeURIComponent(page.url())).not.toContain('四川盆地')
  await page.locator('.story-back').click()
  await baseReady(page)
  await expect(input(page)).toHaveValue('四川盆地')
  await expect(work).toHaveAttribute('aria-selected','true')
  await expect(work).toBeInViewport()
  await sameCamera(page,before)
  const other=await context.newPage()
  try{
    await other.goto(initial)
    await baseReady(other)
    await expect(input(other)).toHaveValue('')
    await expect(results(other)).toHaveCount(0)
  }finally{await other.close()}
  await input(page).press('Escape')
  await expect(results(page)).toHaveCount(0)
  await page.reload()
  await baseReady(page)
  await expect(results(page)).toHaveCount(0)
})

test('keyboard search can return from a chapter, reopen it and go forward without a stale popup',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  await input(page).fill('南水北调中线')
  const hit=option(page,'汉江的水为什么能向北爬上山')
  await expect(hit).toHaveAttribute('aria-selected','true')
  await input(page).press('Enter')
  await articleReady(page,'beijing-water')
  await expect(page).toHaveURL(/beijing-water\/#canal$/)
  await page.goBack()
  await baseReady(page)
  await expect(input(page)).toHaveValue('南水北调中线')
  await expect(input(page)).toBeFocused()
  await expect(hit).toHaveAttribute('aria-selected','true')
  await page.goForward()
  await articleReady(page,'beijing-water')
  await expect(input(page)).toHaveValue('')
  await expect(results(page)).toHaveCount(0)
  await page.goBack()
  await baseReady(page)
  await expect(hit).toBeVisible()
  await input(page).press('Enter')
  await articleReady(page,'beijing-water')
})

test('map opens the gallery from nearby places and compact header, keeping the current view',async({page},info)=>{
  await page.goto('/')
  await baseReady(page)
  await openDiscoveries(page)
  await mapSettled(page)
  const before=await camera(page)
  const link=page.locator('.nearby-footer a')
  await expect(link).toContainText('互动地理 · '+works.length+' 部')
  await link.click()
  await expect(page).toHaveURL(/\/explore\/$/)
  await expect(page.locator('.story-back')).toHaveAccessibleName('返回地图')
  await page.locator('.story-back').click()
  await baseReady(page)
  await sameCamera(page,before)
  if(info.project.name!=='desktop'){
    await page.getByRole('button',{name:'更多操作'}).click()
    const menu=page.locator('#header-actions').getByRole('link',{name:'互动地理'})
    await expect(menu).toHaveAttribute('href',/\/explore\/$/)
    await menu.click()
    await expect(page).toHaveURL(/\/explore\/$/)
    await page.goBack()
    await baseReady(page)
    await sameCamera(page,before)
  }
})

test('global activity search opens controls at the right section and Back restores the original match',async({page})=>{
  await page.goto('/topics/')
  await expect(page.locator('.study-library')).toBeVisible()
  await input(page).fill('净迁移')
  const lab=option(page,'净迁移为零，还有人搬家吗')
  await expect(lab).toContainText('文中互动')
  await lab.click()
  await articleReady(page,'map-population')
  await expect(page).toHaveURL(/topics\/population\/\?activity=1#people-migration-section-1$/)
  const title=page.locator('#people-migration-section-1 .mg-lab h3')
  await expect(title).toBeInViewport()
  const earlier=page.locator('#map-population-section-3 .activity-anchor')
  await expect(earlier.locator('.reading-lab-start')).toBeAttached()
  // Two consecutive height changes can produce both native and application
  // scroll events. Neither should release the pin until the reader intervenes.
  const top=()=>title.evaluate(el=>el.getBoundingClientRect().top)
  const landing=await top()
  for(const height of [540,970]){
    await earlier.evaluate((el,px)=>{el.style.minHeight=px+'px'},height)
    await expect.poll(async()=>Math.abs((await top())-landing)).toBeLessThan(2)
  }
  await page.goBack()
  await expect(page.locator('.study-library')).toBeVisible()
  await expect(input(page)).toHaveValue('净迁移')
  await expect(lab).toHaveAttribute('aria-selected','true')
  await input(page).fill('太阳钟')
  await expect(option(page,'同一时刻，两地的太阳钟差多少')).toBeVisible()
  await expect(page.locator('.atlas-map canvas')).toHaveCount(0)
})
