import {expect,test,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const path='/explore/ocean/'
const ready=(page:Page)=>expect(page.locator('.oc-map canvas')).toHaveAttribute('data-ready','true')
const values=(page:Page)=>page.locator('.oc-cells strong')
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const grid=/\/sst-(\d{2})\.bin(?:-[^/]+)?\.gz(?:\?.*)?$/
const body=(m:string)=>gunzipSync(readFileSync('src/explore/ocean/grids/sst-'+m+'.bin.gz'))

async function fit(page:Page){
  const result=await page.locator('.oc').evaluate(el=>{
    const small=Array.from(el.querySelectorAll('button,a,summary,input[type=range]')).filter(e=>{
      const b=e.getBoundingClientRect()
      return b.width&&(b.height<37||b.left<-.5||b.right>innerWidth+.5||e.scrollWidth>e.clientWidth+1)
    }).map(e=>e.getAttribute('aria-label')||e.textContent)
    const legend=Array.from(el.querySelectorAll('.oc-key>div span')).map(e=>e.getBoundingClientRect()).filter(b=>b.width)
    const bad=legend.filter((b,i)=>b.height>legend[0].height+1||i&&b.left<legend[i-1].right)
    return {small,legend:bad.length,extra:document.documentElement.scrollWidth-innerWidth}
  })
  expect(result).toEqual({small:[],legend:0,extra:0})
}

test('ocean: one grid at entry, six profiles, both meridians and the annual table',async({page},info)=>{
  if(info.project.name==='mobile')await page.setViewportSize({width:320,height:670})
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const files:string[]=[]
  page.on('request',req=>{const m=req.url().match(grid);if(m)files.push(m[1])})
  await page.goto(path)
  await ready(page)
  await expect(values(page)).toHaveText(['29.5℃','21.6℃'])
  await expect(page.locator('.oc-result')).toContainText('7.9℃')
  expect(files).toEqual(['09'])
  await fit(page)
  await button(page,'改为大西洋居中').click()
  await expect(values(page)).toHaveText(['29.5℃','21.6℃'])
  await page.locator('.oc-range button').last().click()
  await ready(page)
  await expect(values(page)).toHaveText(['29.4℃','26.9℃'])
  await page.locator('.oc-table summary').click()
  await expect(page.locator('.oc-table tbody tr')).toHaveCount(12)
  await page.locator('.oc-table button').nth(8).click()
  await ready(page)
  expect(files).toEqual(['09','03'])
  for(const [name,a,b] of [
    ['北大西洋','0.5℃','12.1℃'],['北太平洋','27.4℃','17.0℃'],['黄海与外洋','7.3℃','17.0℃'],
    ['北印度洋','26.9℃','28.5℃'],['南太平洋','22.6℃','15.9℃'],
  ]){
    await button(page,name).click()
    await ready(page)
    await expect(values(page)).toHaveText([a,b])
    await fit(page)
  }
  await button(page,'黄海与外洋').click()
  await page.locator('.oc-table button').nth(6).click()
  await expect(page.locator('.oc-result')).toContainText('两处读数相同')
  await expect(values(page)).toHaveText(['23.5℃','23.5℃'])
  await expect(page.locator('.oc-text a').first()).toHaveAttribute('href',/china-near-seas\/\?activity=1#four-seas/)
})

test('ocean: choose and lock a parallel, reload and open a shared custom year independently',async({page,context},info)=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(text:string)=>document.documentElement.dataset.saved=text}}))
  await page.goto(path+'#pair=pacific&month=9')
  await ready(page)
  const map=page.locator('.oc-map canvas')
  await map.press('ArrowRight')
  await expect(page.locator('.oc-cells small').first()).toContainText('155.375°E')
  await page.getByLabel('同纬度选点').check()
  await map.press('Shift+ArrowDown')
  await expect(page.locator('.oc-cells small')).toHaveText([/5.125°S/,/5.125°S/])
  const bounds=(await map.boundingBox())!
  const position={x:bounds.width*.55,y:bounds.height*.32}
  if(info.project.use.hasTouch)await map.tap({position})
  else await map.click({position})
  const current=await page.locator('.oc-cells small').allTextContents()
  expect(current[0]).toMatch(/5.125°S 16[0123]\.\d+°W/)
  await expect(page.locator('.oc-cells button').last()).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.oc-foot a').first()).toHaveAttribute('href',/view=world&lng=-16[0123]\.\d+&lat=-5.125&z=4.5/)
  await button(page,'查看全年曲线').click()
  await expect(page.locator('.oc-plot')).toBeVisible()
  await fit(page)
  await button(page,'复制当前探索链接').click()
  const link=(await page.locator('html').getAttribute('data-saved'))!
  const hash=new URLSearchParams(new URL(link).hash.slice(1))
  expect(Object.fromEntries(hash)).toMatchObject({pair:'pacific',month:'9',year:'1',lock:'1'})
  expect(hash.get('a')).toMatch(/^\d+$/)
  await page.reload()
  await ready(page)
  await expect(page.locator('.oc-plot')).toBeVisible()
  await expect(page.locator('.oc-cells small')).toHaveText(current)
  await button(page,'还原两点').click()
  await expect(values(page)).toHaveText(['29.5℃','21.6℃'])
  const other=await context.newPage()
  try{
    await other.goto(link)
    await ready(other)
    await expect(other.locator('.oc-cells small')).toHaveText(current)
    await expect(other.locator('.oc-plot')).toBeVisible()
  }finally{await other.close()}
})

test('ocean: invalid or land positions do not produce spurious annual downloads or cold readings',async({page})=>{
  const files:string[]=[]
  page.on('request',req=>{const m=req.url().match(grid);if(m)files.push(m[1])})
  await page.goto(path+'#a=1036799&b=518739&year=1')
  await ready(page)
  await expect(page.locator('.oc-message')).toContainText('无效')
  await expect(values(page)).toHaveText(['29.5℃','21.6℃'])
  expect(files).toEqual(['09'])
  await button(page,'还原两点').click()
  const map=page.locator('.oc-map canvas')
  const rect=(await map.boundingBox())!
  await map.click({position:{x:rect.width*.46,y:rect.height*.95}})
  await expect(page.locator('.oc-message')).toContainText('没有海温读数')
  await expect(values(page)).toHaveText(['29.5℃','21.6℃'])
  await page.goto(path+'#pair=atlantic&a=-99&b=10&month=09')
  await expect(page.locator('.oc-message')).toContainText('无效')
  await expect(values(page)).toHaveText(['0.5℃','12.1℃'])
})

test('ocean: damaged or unavailable data can be retried one month at a time',async({page})=>{
  const counts=new Map<string,number>()
  await page.route(grid,async route=>{
    const month=route.request().url().match(grid)![1]
    const n=(counts.get(month)||0)+1
    counts.set(month,n)
    if(month==='01'&&n===1)return route.fulfill({status:503,body:''})
    const raw=body(month)
    if(month==='09'&&n===1)raw[16]=127
    await route.fulfill({contentType:'application/octet-stream',body:raw})
  })
  await page.goto(path)
  await expect(page.locator('.oc-map-state')).toContainText('加载失败')
  await expect(values(page)).toHaveText(['29.5℃','21.6℃'])
  await button(page,'重新加载').click()
  await ready(page)
  await page.locator('.oc-map canvas').press('ArrowRight')
  await button(page,'查看全年曲线').click()
  await expect(page.locator('.oc-request')).toContainText('已保留 11 个月')
  await button(page,'重试缺少的月份').click()
  await expect(page.locator('.oc-plot')).toBeVisible()
  expect(counts.size).toBe(12)
  for(const [m,n] of counts)expect(n).toBe(['01','09'].includes(m)?2:1)
})

test('ocean: playback stays on the current month when the page is left',async({page})=>{
  await page.goto(path+'#pair=indian&month=12')
  await ready(page)
  await button(page,'逐月播放').click()
  await expect(page.locator('.oc-months b')).toHaveText('1 月')
  await ready(page)
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
  await expect(button(page,'逐月播放')).toBeVisible()
  await page.waitForTimeout(1700)
  await expect(page.locator('.oc-months b')).toHaveText('1 月')
  await button(page,'逐月播放').click()
  await page.locator('.story-home').scrollIntoViewIfNeeded()
  await expect(button(page,'逐月播放')).toBeVisible()
})
