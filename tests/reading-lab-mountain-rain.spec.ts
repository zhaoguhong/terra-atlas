import {expect,test,type Page} from '@playwright/test'
import {
  cells,comparison,initial,rainfall,region,seasons,sites,valid,
} from '../src/components/reading-labs/MountainRainModel'
import {articleReady} from './map-readiness'

const path='/topics/mountain-rain/?activity=1#compare'
test.use({reducedMotion:'reduce'})
const errors:string[]=[]
test.beforeEach(({page})=>{
  errors.length=0
  page.on('pageerror',error=>errors.push(error.message))
})
test.afterEach(()=>expect(errors).toEqual([]))

test('station metadata, wet days, austral seasons and coastal gaps stay distinct',()=>{
  expect(sites.map(s=>[s.agent,s.height,s.cell])).toEqual([
    ['18125',730,36],['24945',762,47],['3909',39,15],['4843',37,30],
  ])
  expect(cells).toHaveLength(55)
  expect(cells.filter(c=>c.rain===null)).toHaveLength(24)
  for(const site of sites){
    const center=region(site.cell)
    expect(Math.abs(center.lon-site.lon)).toBeLessThan(.25)
    expect(Math.abs(center.lat-site.lat)).toBeLessThan(.25)
    expect(site.rain.reduce((a,b)=>a+b)).toBeCloseTo(site.yearRain,4)
    expect(site.days.reduce((a,b)=>a+b)).toBeCloseTo(site.yearDays,4)
  }
  expect(seasons[1].months).toEqual([11,0,1])
  const [first,second]=comparison(initial)
  expect([first.depth,second.depth,first.estimate,second.estimate]).toEqual([4132.3,534.8,2788.125,838.3125])
  expect(cells[first.cell]).toMatchObject({min:532,max:3150})
  const [summer]=comparison({...initial,season:1})
  const [winter]=comparison({...initial,season:3})
  expect(summer.depth).toBeCloseTo(1116.6)
  expect(winter.depth).toBeCloseTo(863.4)
  expect(winter.wet).toBeGreaterThan(summer.wet)
  for(const i of seasons.keys())expect(rainfall(sites[2].cell,i)).toBeNull()
  expect(rainfall(sites[2].cell+1,0)).toBeGreaterThan(0)
  expect(valid({...initial,season:5})).toBe(false)
  expect(valid({...initial,pair:1.2})).toBe(false)
  expect(valid({...initial,gridded:1 as unknown as boolean})).toBe(false)
})

async function open(page:Page,url=path){
  await page.goto(url)
  await articleReady(page,'mountain-rain')
  const lab=page.locator('.app #compare .mtr-lab')
  await expect(lab.getByRole('combobox',{name:'比较时段'})).toBeVisible()
  await expect.poll(()=>lab.locator('.mtr-map img').evaluate((e:HTMLImageElement)=>[e.naturalWidth,e.naturalHeight]))
    .toEqual([330,150])
  expect(await lab.evaluate(el=>{
    const body=el.closest('.reading-body')!
    return [el,body].every(e=>e.scrollWidth<=e.clientWidth+1)&&
      [...el.querySelectorAll('button,select,summary')].every(e=>e.getBoundingClientRect().height>=44)
  })).toBe(true)
  return lab
}

test('changing station pair, season and spatial scale keeps the actual gauge coordinates',async({page,hasTouch})=>{
  const lab=await open(page)
  const body=page.locator('.app .reading-article')
  await expect(body.locator('#coasts [data-media-id="southern-alps-iss"]')).toHaveCount(1)
  await expect(body.locator('#rivers [data-media-id="canterbury-fields-oli"]')).toHaveCount(1)
  await expect(body.locator('#compare [data-place-id="tekapo-ews"]')).toHaveCount(1)
  await expect(body.locator('#storm')).toContainText('1994 年 11 月')
  await expect(body.locator('#sources a[href*="climate-data-and-activities"]')).toHaveCount(1)
  const status=lab.getByRole('status')
  const select=lab.getByRole('combobox')
  const first=lab.locator('.mtr-site').first()
  await expect(status).toContainText('7.7 倍')
  await expect(first).toContainText('4132.3 毫米')
  await lab.getByRole('button',{name:'半度格'}).press('Enter')
  await expect(status).toContainText('3.3 倍')
  await expect(first).toContainText('2788.1 毫米')
  await expect(lab.locator('.mtr-grid [data-selected=true]')).toHaveCount(2)
  await lab.getByRole('button',{name:'测站'}).press('Space')
  await select.selectOption('1')
  await expect(first).toContainText('1116.6 毫米')
  await expect(first).toContainText('34.0 天')
  await select.selectOption('3')
  await expect(first).toContainText('863.4 毫米')
  await expect(first).toContainText('40.9 天')
  const coast=lab.getByRole('button',{name:'东西两座机场'})
  if(hasTouch)await coast.tap()
  else await coast.click()
  await expect(select).toHaveValue('3')
  await expect(first).toContainText('736.1 毫米')
  await lab.getByRole('button',{name:'半度格'}).click()
  await expect(first).toContainText('此格没有降水估计')
  await expect(lab.locator('.mtr-grid [data-band="missing"][data-selected=true]')).toHaveCount(1)
  await expect(lab.locator('.mtr-site').last()).toContainText('205.0 毫米')
  await expect(status).not.toContainText('倍')
  await lab.locator('summary').click()
  await expect(lab.locator('details')).toContainText('东经 170.984°')
  await expect(lab.locator('details')).toContainText('东经 170.75°')
  expect(await lab.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
})

test('a selected seasonal comparison survives a narrow dark reload and a new-tab share',async({page,context,hasTouch})=>{
  const {width,height}=page.viewportSize()!
  if(hasTouch)await page.setViewportSize(width>height?{width:568,height:320}:{width:320,height:668})
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  const lab=await open(page)
  await lab.getByRole('button',{name:'东西两座机场'}).click()
  await lab.getByRole('button',{name:'半度格'}).click()
  await lab.getByRole('combobox').selectOption('4')
  const verify=async(l:typeof lab)=>{
    await expect(l.getByRole('button',{name:'半度格'})).toHaveAttribute('aria-pressed','true')
    await expect(l.getByRole('button',{name:'东西两座机场'})).toHaveAttribute('aria-pressed','true')
    await expect(l.getByRole('combobox')).toHaveValue('4')
    await expect(l.getByRole('status')).toContainText('霍基蒂卡机场，缺测')
    await expect(l.locator('.mtr-site').last()).toContainText('171.6 毫米')
  }
  await page.reload()
  await verify(lab)
  await page.locator('#compare .reading-lab-share button').click()
  const href=await page.getByRole('dialog',{name:'分享这次实验'}).locator('input').inputValue()
  await page.keyboard.press('Escape')
  const other=await context.newPage()
  other.on('pageerror',error=>errors.push(error.message))
  const copy=await open(other,href)
  await verify(copy)
  await copy.getByRole('button',{name:'山谷与盆地'}).click()
  await expect(copy.getByRole('status')).toContainText('库克山站')
  await other.close()
  await verify(lab)
})
