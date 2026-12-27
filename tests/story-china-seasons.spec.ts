import {expect,test,type Page} from '@playwright/test'

const path='/explore/china-seasons/'
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const city=(page:Page)=>page.getByRole('combobox',{name:'选择地点'})
const values=(page:Page)=>page.locator('.cs-values strong')
const layers=(page:Page)=>page.locator('.cs-field path')
const peaks=(page:Page)=>page.locator('.cs-peaks b')
const fieldUrl=/\/eastern(?:-[\w-]+)?\.bin(?:\?[^?]*)?$/
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'season atlas page errors').toEqual([]))

async function fit(page:Page){
  const dom=await page.locator('.cs-stage').evaluate(root=>{
    const overflow=[...root.querySelectorAll('button,select,.cs-values,.cs-values span,.cs-location,.cs-peaks,.cs-grid,.cs-calendar')].filter(el=>
      el.clientWidth>0&&el.scrollWidth>el.clientWidth+1)
    const clipped=Array.from(document.querySelectorAll('.cs-controls button,.cs-switch button,.cs-step button,.cs-story select')).filter(el=>
      el.clientWidth>0&&el.getBoundingClientRect().height<37)
    const names=Array.from(root.querySelectorAll('.cs-mark text')).map(s=>s.getBoundingClientRect())
    const overlap=names.some((a,i)=>names.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top))
    return {over:overflow.map(el=>el.className),clipped:clipped.map(el=>el.className),overlap,
      extra:document.documentElement.scrollWidth-document.documentElement.clientWidth}
  })
  expect(dom).toEqual({over:[],clipped:[],overlap:false,extra:0})
}

test('China seasons story: read a half-degree grid, move, share and reload',async({page,context},info)=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(text:string)=>document.documentElement.dataset.saved=text}}))
  await page.goto(path+'#city=mohe&month=1&mode=temp')
  await expect(layers(page)).toHaveCount(8)
  await expect(values(page)).toHaveText(['−26.6℃','5.6 毫米'])
  await expect(page.locator('.cs-location a')).toHaveAttribute('href',/place=mohe&topic=china-seasons/)
  const atlas=page.locator('.cs-atlas')
  await atlas.press('ArrowRight')
  await expect(values(page)).toHaveText(['−26.0℃','5.8 毫米'])
  await expect(page.locator('.cs-location')).toContainText('123.25°E · 52.75°N')
  await button(page,'向南移动半度').click()
  await expect(values(page)).toHaveText(['−25.9℃','5.6 毫米'])
  await button(page,'向西移动半度').click()
  await expect(values(page)).toHaveText(['−26.6℃','5.5 毫米'])
  const map=atlas.locator('svg'),bounds=(await map.boundingBox())!
  const position={x:bounds.width*14.5/72,y:bounds.height*37.5/78}
  if(info.project.use.hasTouch)await map.tap({position})
  else await map.click({position})
  await expect(page.locator('.cs-location')).toContainText('109.25°E · 36.25°N')
  await expect(values(page)).toHaveText(['−4.6℃','4.0 毫米'])
  await expect(page.locator('.cs-calendar tbody tr')).toHaveCount(11)
  await expect(page.locator('.cs-calendar button[aria-pressed=true]')).toHaveAttribute('aria-label',/自选点 1 月/)
  await expect(page.locator('.cs-location a')).toHaveAttribute('href',/lng=109.25&lat=36.25&z=6.5$/)
  await fit(page)
  await button(page,'复制当前探索链接').click()
  const link=(await page.locator('html').getAttribute('data-saved'))!
  const hash=new URLSearchParams(new URL(link).hash.slice(1))
  expect(Object.fromEntries(hash)).toEqual({cell:'2678',mode:'temp',month:'1'})
  await page.reload()
  await expect(values(page)).toHaveText(['−4.6℃','4.0 毫米'])
  await city(page).selectOption('wuhan')
  await expect(values(page)).toHaveText(['4.4℃','47.8 毫米'])
  const other=await context.newPage()
  try{
    await other.goto(link)
    await expect(values(other)).toHaveText(['−4.6℃','4.0 毫米'])
  }finally{await other.close()}
})

test('China seasons story: browse the calendar and compare both peaks',async({page},info)=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  await page.goto(path+'#city=sanya&month=9&mode=rain&panel=year')
  await expect(layers(page)).toHaveCount(8)
  await expect(page.locator('.cs-calendar button')).toHaveCount(120)
  await expect(page.locator('.cs-calendar .cs-hot')).toHaveCount(10)
  await expect(page.locator('.cs-calendar .cs-wet')).toHaveCount(10)
  await expect(peaks(page)).toHaveText(['6 月','9 月'])
  await expect(page.locator('.cs-peaks p')).toHaveText('相隔 3 个月')
  await button(page,'查看最暖月 6 月').click()
  await expect(button(page,'气温')).toHaveAttribute('aria-pressed','true')
  await expect(values(page)).toHaveText(['28.2℃','207.4 毫米'])
  await fit(page)
  const on=page.locator('.cs-calendar button[aria-pressed=true]')
  const may=page.getByRole('button',{name:/长沙 5 月，均温/})
  if(info.project.use.hasTouch)await may.tap()
  else await may.click()
  await expect(values(page)).toHaveText(['22.9℃','216.6 毫米'])
  await on.press('ArrowRight')
  await expect(on).toBeFocused()
  await expect(values(page)).toHaveText(['26.4℃','216.1 毫米'])
  await on.press('ArrowUp')
  await expect(peaks(page)).toHaveText(['7 月','7 月'])
  await expect(page.locator('.cs-peaks p')).toHaveText('同一个月')
  await on.press('End')
  await button(page,'下一个月').click()
  await expect(values(page)).toHaveText(['4.4℃','47.8 毫米'])
  await button(page,'上一个月').click()
  await expect(values(page)).toHaveText(['6.4℃','31.2 毫米'])
  if(page.viewportSize()!.width===390){
    await page.setViewportSize({width:320,height:568})
    await fit(page)
    await button(page,'地图').tap()
    await expect(page.locator('.cs-atlas')).toBeVisible()
    await button(page,'十地年历').tap()
    await expect(on).toHaveAttribute('aria-label',/武汉 12 月/)
  }
  await button(page,'长沙只差半毫米').click()
  await expect(peaks(page)).toHaveText(['7 月','5 月'])
  await expect(button(page,'降水')).toHaveAttribute('aria-pressed','true')
  await page.locator('.cs-help summary').click()
  await expect(page.locator('.cs-help tbody tr')).toHaveCount(12)
  await expect(page.locator('.cs-help tbody tr').nth(4)).toContainText('216.6')
  await expect(page.locator('.cs-help a[href*="figshare.com"]')).toBeVisible()
  await expect(page.locator('.cs-windows a')).toHaveAttribute('href','/topics/china-seasons/?activity=1#paired-terms')
})

test('China seasons story: local map retry, invalid cell and playback',async({page})=>{
  let failed=false
  await page.route(fieldUrl,r=>{
    if(failed||r.request().resourceType()!=='fetch')return r.continue()
    failed=true
    return r.fulfill({contentType:'text/html',body:'<!doctype html>'})
  })
  await page.goto(path+'#city=unknown&month=13&mode=air')
  await expect(values(page)).toHaveText(['26.9℃','325.0 毫米'])
  await expect(button(page,'降水')).toHaveAttribute('aria-pressed','true')
  await expect(button(page,'重新加载地图')).toBeVisible()
  await city(page).selectOption('guangzhou')
  await button(page,'查看降水最多 6 月').click()
  await expect(values(page)).toHaveText(['28.3℃','363.6 毫米'])
  await button(page,'重新加载地图').click()
  await expect(layers(page)).toHaveCount(8)
  await expect(city(page)).toHaveValue('guangzhou')
  await button(page,'逐月播放').click()
  await expect(values(page)).toHaveText(['29.2℃','243.5 毫米'])
  await button(page,'气温').click()
  await expect(button(page,'逐月播放')).toBeVisible()
  await page.goto(path+'#cell=5615&month=1')
  await expect(page.locator('.cs-summary')).toContainText('没有陆地数据')
  await expect(values(page)).toHaveText(['20.2℃','15.1 毫米'])
  await page.goto(path+'#cell=1782&panel=year&month=7')
  await expect(peaks(page)).toHaveText(['7 月','7、8 月'])
  await expect(page.locator('.cs-calendar .cs-focus .cs-wet')).toHaveCount(2)
  await expect(values(page)).toHaveText(['20.8℃','134.2 毫米'])
  await button(page,'查看降水最多 8 月').click()
  await expect(values(page)).toHaveText(['20.6℃','134.2 毫米'])
  await fit(page)
})
