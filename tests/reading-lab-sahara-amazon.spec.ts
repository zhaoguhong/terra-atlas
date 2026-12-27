import {expect,test,type Page} from '@playwright/test'
import {sites,level,monthAt,valid,value} from '../src/components/reading-labs/SaharaAmazonModel'
import {articleReady} from './map-readiness'

const path='/topics/sahara-amazon/?activity=1#seasons'
test.use({reducedMotion:'reduce'})
const issues:string[]=[]
test.beforeEach(({page})=>{
  issues.length=0
  page.on('pageerror',e=>issues.push(e.message))
})
test.afterEach(()=>expect(issues).toEqual([]))

test('the two profile grids, pressure signs and seasons agree with the sampled months',()=>{
  expect(sites.map(s=>s.climatePoint)).toEqual([[2.25,27.25],[2.25,13.75],[-60.25,-3.25]])
  expect(sites.map(s=>s.airPoint)).toEqual([[2.5,27.5],[2.5,12.5],[-60,-2.5]])
  const [desert,sahel,forest]=sites
  const sum=(a:number[])=>a.reduce((x,y)=>x+y)
  expect(sites.map(s=>sum(s.rain))).toEqual([16.125,435.5625,2338.875])
  expect(sahel.rain.flatMap((n,i)=>n>forest.rain[i]?[i+1]:[])).toEqual([7,8])
  expect(sum(sahel.rain.slice(5,9))).toBe(400.5)
  expect(forest.water[2]).toBeCloseTo(52,1)
  expect(forest.rain[2]).toBe(321.5625)
  for(let i=0;i<12;i++){
    expect(monthAt((i+.5)/12)).toBe(i+1)
    expect(level('omega',desert.omega[i])).toBe('down')
    expect(level('omega',forest.omega[i])).toBe('up')
  }
  expect(value('omega',sahel.omega[5])).toBe('下沉 +0.012 帕/秒')
  expect(sahel.rain[5]).toBe(61.625)
  expect(value('omega',sahel.omega[7])).toBe('上升 −0.052 帕/秒')
  expect(monthAt(-.02)).toBe(1)
  expect(monthAt(1)).toBe(12)
  expect(valid({month:0,measure:'rain'})).toBe(false)
  expect(valid({month:12.1,measure:'water'})).toBe(false)
  expect(valid({month:3,measure:'rainfall' as 'rain'})).toBe(false)
})

async function open(page:Page,url=path){
  await page.goto(url)
  await articleReady(page,'sahara-amazon')
  const lab=page.locator('.app #seasons .saz-lab')
  await expect(lab.getByRole('slider')).toBeVisible()
  expect(await lab.evaluate(el=>{
    const body=el.closest('.reading-body')!
    return [el,body].every(e=>e.scrollWidth<=e.clientWidth+1)&&
      [...el.querySelectorAll('button,input,summary')].every(e=>e.getBoundingClientRect().height>=44)
  })).toBe(true)
  return lab
}

test('one selected month links rain, water content and vertical motion using touch or keys',async({page,hasTouch})=>{
  const lab=await open(page)
  const article=page.locator('.app .reading-article')
  await expect(article.locator('#rain-gap')).toContainText('2,339 毫米')
  await expect(article.locator('#circulation [data-media-id="sahara-dunes-iss"]')).toHaveCount(1)
  await expect(article.locator('#inflow [data-media-id="manaus-clouds-iss"]')).toHaveCount(1)
  await expect(article.locator('#recycling')).toContainText('2003—2013')
  for(const site of sites)await expect(article.locator('#seasons [data-place-id="'+site.id+'"]')).toHaveCount(1)
  await expect(article.locator('#sources a[href*="psl.noaa.gov"]')).toHaveCount(1)
  await expect(article.locator('#sources a[href*="2021JD035259"]')).toHaveCount(1)
  const slider=lab.getByRole('slider')
  const status=lab.getByRole('status')
  await expect(slider).toHaveValue('3')
  await expect(status).toContainText('约 52 毫米水汽')
  const strip=lab.locator('.saz-row').nth(1)
  await strip.evaluate(e=>e.scrollIntoView({block:'center'}))
  const box=(await strip.boundingBox())!
  const x=box.x+box.width*7.5/12,y=box.y+box.height/2
  if(hasTouch)await page.touchscreen.tap(x,y)
  else await page.mouse.click(x,y)
  await expect(slider).toHaveValue('8')
  await expect(slider).toHaveAttribute('aria-valuetext',/尼亚美 157.6 毫米.*马瑙斯 66.6 毫米/)
  await expect(status).toContainText('多下了 90.9 毫米')
  await lab.getByRole('button',{name:'整层水汽'}).press('Enter')
  await expect(slider).toHaveAttribute('aria-valuetext',/8 月.*尼亚美 46.3 毫米.*马瑙斯 42.3 毫米/)
  await expect(status).toContainText('水汽相差约 4 毫米')
  await lab.getByRole('button',{name:'中层升降'}).press('Space')
  await expect(slider).toHaveValue('8')
  const arrows=lab.locator('.saz-row [data-selected=true]')
  await expect(arrows).toHaveCount(3)
  expect(await arrows.evaluateAll(cells=>cells.map(el=>el.getAttribute('data-tone')))).toEqual(['down','up','up'])
  await slider.press('ArrowLeft')
  await slider.press('ArrowLeft')
  await expect(slider).toHaveAttribute('aria-valuetext',/6 月.*尼亚美 下沉 \+0.012 帕/)
  await expect(status).toContainText('约 62 毫米雨')
  await slider.press('Home')
  await lab.getByRole('button',{name:'上个月'}).click()
  await expect(slider).toHaveValue('12')
  await lab.getByRole('button',{name:'下个月'}).click()
  await expect(slider).toHaveValue('1')
  await lab.locator('summary').click()
  await expect(lab.locator('details')).toContainText('偏南约 120 千米')
  await expect(lab.locator('.saz-locations').nth(1)).toContainText('北纬 12.5°')
})

test('dark narrow layouts keep the selected variable and month across reload and sharing',async({page,context,hasTouch})=>{
  const {width,height}=page.viewportSize()!
  if(hasTouch)await page.setViewportSize(width>height?{width:568,height:320}:{width:320,height:668})
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  const lab=await open(page)
  await lab.getByRole('button',{name:'中层升降'}).click()
  await lab.getByRole('slider').press('End')
  await page.reload()
  const verify=async(l:typeof lab)=>{
    await expect(l.getByRole('button',{name:'中层升降'})).toHaveAttribute('aria-pressed','true')
    await expect(l.getByRole('slider')).toHaveAttribute('aria-valuetext',/12 月.*因萨拉赫 下沉.*马瑙斯 上升/)
  }
  await verify(lab)
  await page.locator('#seasons .reading-lab-share button').click()
  const link=await page.getByRole('dialog',{name:'分享这次实验'}).locator('input').inputValue()
  await page.keyboard.press('Escape')
  const other=await context.newPage()
  other.on('pageerror',e=>issues.push(e.message))
  const copy=await open(other,link)
  await verify(copy)
  await copy.getByRole('button',{name:'月降水'}).click()
  await copy.getByRole('slider').press('Home')
  await expect(copy.getByRole('slider')).toHaveValue('1')
  await other.close()
  await verify(lab)
})
