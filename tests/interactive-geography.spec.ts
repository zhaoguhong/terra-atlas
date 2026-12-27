import {expect,test} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {clickHeaderAction} from './header-actions'
import climate from '../public/data/learning-climate.json' with {type:'json'}
import {baseReady} from './map-readiness'

test('retaining a profile keeps its kilometres when the edited route gets shorter',async({page})=>{
  const tile=await readFile('public/elevation/everest/7/94/53.png')
  await page.route('**/terrarium/**',route=>route.fulfill({contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'},body:tile}))
  const points=[{name:'起点 A',coordinate:[100,30]},{name:'终点 B',coordinate:[105,30]}]
  await page.goto('./routes/#'+new URLSearchParams({points:JSON.stringify(points)}))
  const chart=page.locator('.planner-profile')
  const distance=await chart.locator('.planner-chart-distance').innerText()
  await page.getByRole('button',{name:'保留剖面，再改线对照'}).click()
  const end=page.getByRole('textbox',{name:'终点',exact:true})
  await end.fill('102, 30')
  await end.press('Enter')
  await expect(chart.locator('polyline')).toHaveCount(1)
  expect(await chart.locator('.planner-chart-distance').innerText()).toBe(distance)
  const slider=chart.getByRole('slider')
  await slider.press('End')
  expect(await slider.evaluate(input=>parseFloat((input as HTMLInputElement).style.width))).toBeCloseTo(40,0)
  await expect(chart).toContainText('对照邻近样点')
  await page.route('**/terrarium/**',request=>request.abort())
  await page.reload()
  await expect(chart.locator('polyline')).toHaveCount(1)
  await expect(page.getByRole('button',{name:'重新读取高程'})).toBeVisible()
  await page.unrouteAll()
  await page.route('**/terrarium/**',route=>route.fulfill({contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'},body:tile}))
  await page.getByRole('button',{name:'重新读取高程'}).click()
  await expect(page.getByTitle('定位最高样点')).toBeEnabled()
  await page.getByRole('button',{name:'移除对照'}).click()
  await expect(chart.locator('polyline')).toHaveCount(0)
  await expect(slider).toHaveCSS('width',await chart.locator('.planner-chart').evaluate(el=>getComputedStyle(el).width))
})

test('one month cursor moves both climate charts and reads their actual monthly values',async({page})=>{
  await page.goto('./')
  await baseReady(page)
  await clickHeaderAction(page,'打开两地对比')
  await page.getByRole('button',{name:/北京与悉尼/}).click()
  const slider=page.getByRole('slider',{name:'对照月份'})
  const bands=page.locator('.climate-month-band')
  await expect(bands).toHaveCount(2)
  const january=await bands.first().getAttribute('x1')
  await slider.press('End')
  await expect(slider).toHaveValue('12')
  for(const [index,name] of ['北京','悉尼'].entries()){
    await expect(bands.nth(index)).not.toHaveAttribute('x1',january!)
    const ref=climate.places.find(place=>place.name===name)!
    await expect(page.locator('.month-readings>div').nth(index)).toHaveText(name+'均温 '+ref.temperature[11].toFixed(1)+' °C降水 '+ref.precipitation[11].toFixed(1)+' mm')
  }
})

test('Sichuan swipe and hold show registered local map tiles and restore the divider',async({page,hasTouch,context},info)=>{
  await page.goto('./')
  await baseReady(page)
  await page.getByRole('combobox',{name:'搜索地理对象'}).fill('四川盆地')
  await page.locator('.search-results>button').filter({has:page.getByText('四川盆地',{exact:true})}).first().click()
  const sheet=page.getByRole('button',{name:'调整阅读面板大小',exact:true})
  if(await sheet.isVisible())await sheet.press('End')
  await page.getByRole('button',{name:'对照四川盆地的地形与人口'}).click()
  const dialog=page.getByRole('dialog',{name:'四川盆地 · 地形与人口'})
  await expect(dialog).toBeVisible()
  await expect.poll(()=>dialog.locator('img').evaluateAll(imgs=>imgs.length===2&&imgs.every(img=>(img as HTMLImageElement).naturalWidth>0))).toBe(true)
  const slider=dialog.getByRole('slider')
  await slider.press('Home')
  for(let i=0;i<5;i++)await slider.press('PageUp')
  const clip=dialog.locator('.sichuan-population')
  const before=await clip.evaluate(el=>getComputedStyle(el).clipPath)
  const button=dialog.getByRole('button',{name:'按住看人口'})
  await button.scrollIntoViewIfNeeded()
  const box=(await button.boundingBox())!,point={x:box.x+box.width/2,y:box.y+box.height/2}
  const cdp=hasTouch?await context.newCDPSession(page):null
  if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
  else{await page.mouse.move(point.x,point.y);await page.mouse.down()}
  await expect(clip).not.toHaveCSS('clip-path',before)
  if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  else await page.mouse.up()
  await expect(clip).toHaveCSS('clip-path',before)
  await page.screenshot({path:info.outputPath('sichuan.png')})
  await dialog.getByRole('button',{name:'关闭地形与人口对照'}).click()
  await expect(dialog).toBeHidden()
})

test('the Qinling article distinguishes the northern slope from the watershed and reads the same sample on tap',async({page,hasTouch})=>{
  await page.goto('./topics/china-terrain/#china-mountain-ranges-section-4')
  const lab=page.locator('.cr-qinling')
  const plot=lab.locator('.qinling-profile-area')
  const slider=plot.getByRole('slider')
  const card=lab.locator('.cr-qinling-card')
  await plot.scrollIntoViewIfNeeded()
  const box=(await plot.boundingBox())!
  const position={x:box.width*42/200,y:box.height/2}
  if(hasTouch)await plot.tap({position})
  else{
    await plot.hover({position})
    await expect(plot.locator('.route-profile-preview')).toContainText('46.4 公里 · 约 880 米')
    await plot.click({position})
  }
  await expect(slider).toHaveAttribute('aria-valuetext','距西安 46.4 公里，海拔约 880 米')
  await expect(card).toContainText('秦岭北麓 · 地势陡升')
  for(let i=0;i<4;i++)await slider.press('ArrowLeft')
  await expect(card).toContainText('关中平原')
  await slider.press('ArrowRight')
  await expect(card).toContainText('地势陡升')
  await lab.getByRole('button',{name:/秦岭分水岭/}).click()
  await expect(slider).toHaveValue('465')
  await expect(card).toContainText('约 102.4 公里处，最近的高程样点在 102.7 公里处')
})

test('Qinling hides the answer during placement and restores both markers after reveal',async({page})=>{
  await page.goto('./routes/qinling/')
  await page.getByRole('button',{name:'在剖面上找分水岭'}).click()
  await expect(page.locator('.qinling-profile-divide')).toHaveCount(0)
  await expect(page.locator('.qr-map-divide')).toHaveCount(0)
  const marker=page.getByRole('slider',{name:'选择分水岭落点'})
  await marker.press('End')
  await page.reload()
  await expect(marker).toHaveValue('1000')
  await page.getByRole('button',{name:'揭示分水岭'}).click()
  await expect(page.locator('.divide-actions')).toContainText('你的落点距西安约 221 公里')
  await expect(page.locator('.divide-actions')).toContainText('图上分界在约 102.4 公里处，最近的高程样点在 102.7 公里处')
  await expect(page.locator('.qr-map-revealed .qr-guess')).toBeVisible()
  await expect(page.locator('.qinling-profile-divide')).toBeVisible()
  await page.reload()
  await expect(page.locator('.qinling-guess')).toBeVisible()
  await page.getByRole('button',{name:'结束对照'}).click()
  await expect(page.locator('.qinling-guess')).toHaveCount(0)
})
