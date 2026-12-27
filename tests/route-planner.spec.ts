import {test,expect} from '@playwright/test'
import {stubInteractionTerrain} from './fixtures/interaction-terrain'

test('narrow controls keep long waypoint names and reordering usable',async({page,hasTouch},info)=>{
  await stubInteractionTerrain(page)
  if(info.project.name==='mobile')await page.setViewportSize({width:320,height:568})
  await page.goto('./routes/')
  await page.getByRole('button',{name:'川藏线',exact:true}).click()
  const edit=page.getByRole('button',{name:'选点',exact:true})
  if(await edit.isVisible())await edit.click()
  const second=page.getByRole('textbox',{name:'途经点 2',exact:true})
  await expect(second).toHaveValue('竹巴龙金沙江河谷')
  expect(await second.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  const up=page.getByRole('button',{name:'上移途经点 2',exact:true})
  if(info.project.name==='mobile'){
    const box=await up.boundingBox()
    expect(box!.width).toBeGreaterThanOrEqual(44)
    expect(box!.height).toBeGreaterThanOrEqual(44)
  }
  if(hasTouch)await up.tap()
  else await up.press('Enter')
  await expect(second).toHaveValue('理塘高原')
  await second.fill('西安')
  const option=page.locator('.planner-results button').first()
  await expect(option).toContainText('西安')
  if(hasTouch)await option.tap()
  else await second.press('Enter')
  await expect(second).toHaveValue('西安')
})

test('a custom route combines place search, map picking and an editable profile',async({page,browserName},testInfo)=>{
  if(testInfo.project.name==='mobile'){
    await page.addInitScript(()=>{
      Reflect.deleteProperty(AbortSignal,'any')
      Reflect.deleteProperty(AbortSignal,'timeout')
      Reflect.deleteProperty(AbortSignal.prototype,'throwIfAborted')
      Reflect.deleteProperty(AbortSignal.prototype,'reason')
      Reflect.deleteProperty(URLSearchParams.prototype,'size')
    })
  }
  await stubInteractionTerrain(page)
  await page.goto('./routes/')
  await expect(page.getByRole('heading',{name:'走路线'})).toBeVisible()
  const start=page.getByRole('textbox',{name:'起点',exact:true})
  const end=page.getByRole('textbox',{name:'终点',exact:true})
  await start.fill('西安')
  await page.getByRole('button',{name:/^西安 108/}).click()
  await end.fill('107.03, 33.07')
  await end.press('Enter')
  const slider=page.getByRole('slider',{name:'沿地形剖面移动'})
  await expect(slider).toBeVisible()
  if(testInfo.project.name==='desktop'){
    await expect(slider).toBeInViewport({ratio:1})
    await slider.hover({position:{x:95,y:38}})
    await expect(slider).toHaveValue('0')
    await slider.click({position:{x:95,y:38}})
    await expect(slider).not.toHaveValue('0')
    await slider.press('Home')
  }
  await expect(page.getByText('最高样点', {exact:true})).toBeVisible()
  await page.getByText('沿线数据',{exact:true}).click()
  await expect(page.getByText(/上一段 .* 公里/)).toBeVisible()
  await expect(page.getByText('累计上升',{exact:true})).toBeVisible()
  await page.getByText('沿线数据',{exact:true}).click()
  await page.getByRole('button',{name:'沿线播放'}).click()
  await expect(slider).not.toHaveValue('0')
  await page.getByRole('button',{name:'暂停行进'}).click()
  await page.getByRole('button',{name:'查看全线'}).click()
  if(browserName==='chromium')await page.context().grantPermissions(['clipboard-read','clipboard-write'])
  else await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await page.getByRole('button',{name:'分享路线'}).click()
  const shareLink=browserName==='chromium'?await page.evaluate(()=>navigator.clipboard.readText()):
    await page.getByRole('textbox',{name:'路线链接'}).inputValue()
  expect(new URL(shareLink).hash).toContain('points=')
  if(browserName!=='chromium')await page.getByRole('button',{name:'关闭分享'}).click()
  await slider.press('End')
  await expect(slider).toHaveValue('1000')
  await page.getByRole('button',{name:'添加途经点'}).click()
  await page.getByRole('button',{name:'选取地图中心'}).click()
  await expect(page.getByRole('textbox',{name:'途经点 1'})).not.toHaveValue('')
  await expect(slider).toBeVisible()
  await page.getByRole('button',{name:'反向路线'}).click()
  await expect(start).toHaveValue('107.0300, 33.0700')
  await page.reload()
  await expect(end).toHaveValue('西安')
  await expect(slider).toBeVisible()
  await page.getByRole('button',{name:'清空路线'}).click()
  await expect(slider).toHaveCount(0)
  await expect(start).toHaveValue('')
  await page.getByRole('link',{name:'示例 · 翻过秦岭'}).click()
  await expect(page.getByRole('heading',{name:'翻过秦岭'})).toBeVisible()
})

test('dragging a line inserts a waypoint and dragging its node moves it in place',async({page,context,hasTouch,browserName})=>{
  const original=[{name:'西端',coordinate:[101,0]},{name:'东端',coordinate:[105,0]}]
  const hash=new URLSearchParams({points:JSON.stringify(original)})
  await stubInteractionTerrain(page)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('./routes/#'+hash)
  const map=page.locator('.planner-map')
  await expect(page.locator('.planner-pin')).toHaveCount(2)
  await map.scrollIntoViewIfNeeded()
  async function node(index:number){
    const box=await page.locator('.planner-pin').nth(index).boundingBox()
    if(!box)throw Error('Missing route node')
    return {x:box.x+box.width/2,y:box.y+box.height+9}
  }
  const route=()=>page.evaluate(()=>JSON.parse(new URLSearchParams(location.hash.slice(1)).get('points')!))
  // Playwright exposes touch dragging via Chromium's protocol. WebKit
  // still exercises drag/cancel/undo with the mouse at each viewport.
  const cdp=hasTouch&&browserName==='chromium'?await context.newCDPSession(page):null
  async function drag(from:{x:number;y:number},to:{x:number;y:number},cancel=false){
    // Labels appear before the worker has rendered the editable geometry on a cold load.
    await expect.poll(async()=>{
      await page.mouse.move(from.x,from.y)
      return page.locator('.planner-map canvas').evaluate(canvas=>(canvas as HTMLElement).style.cursor)
    }).toBe('grab')
    if(cdp){
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]})
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[to]})
    }else{
      await page.mouse.move(from.x,from.y)
      await page.mouse.down()
      await page.mouse.move(to.x,to.y,{steps:4})
    }
    await expect(page.locator('.planner-map-hint')).toHaveAttribute('data-dragging','true')
    if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]})
    else{
      if(cancel)await page.keyboard.press('Escape')
      await page.mouse.up()
    }
  }
  const a=await node(0),b=await node(1)
  const onLine={x:a.x+(b.x-a.x)*.36,y:a.y}
  await drag(onLine,{x:onLine.x,y:onLine.y-33},true)
  expect(await route()).toEqual(original)
  await drag(onLine,{x:onLine.x,y:onLine.y-37})
  await expect(page.locator('.planner-pin')).toHaveCount(3)
  const bent=await route()
  expect([bent[0],bent[2]]).toEqual(original)
  expect(bent[1].coordinate[1]).toBeGreaterThan(0)
  // The camera stays in place when the new leg is committed.
  expect((await node(0)).x).toBeCloseTo(a.x,0)
  await map.scrollIntoViewIfNeeded()
  const via=await node(1)
  await drag(via,{x:via.x+8,y:via.y+26})
  const moved=await route()
  expect(moved).toHaveLength(3)
  expect(moved[1].coordinate[1]).toBeLessThan(bent[1].coordinate[1])
  expect([moved[0],moved[2]]).toEqual(original)
  const destination=await node(2)
  await drag(destination,{x:destination.x-12,y:destination.y-18})
  const adjusted=await route()
  expect(adjusted).toHaveLength(3)
  expect(adjusted.slice(0,2)).toEqual(moved.slice(0,2))
  expect(adjusted[2].coordinate[1]).toBeGreaterThan(original[1].coordinate[1])
  const undo=page.getByRole('button',{name:'撤销路线编辑'})
  const redo=page.getByRole('button',{name:'重做路线编辑'})
  for(const step of [moved,bent,original]){
    await undo.click()
    await expect.poll(route).toEqual(step)
  }
  await expect(undo).toBeDisabled()
  for(const step of [bent,moved,adjusted]){
    await redo.click()
    await expect.poll(route).toEqual(step)
  }
  await expect(redo).toBeDisabled()
  await page.reload()
  await expect(page.getByRole('textbox',{name:'途经点 1'})).toHaveValue(moved[1].name)
  await expect(page.getByRole('textbox',{name:'终点',exact:true})).toHaveValue(adjusted[2].name)
})

test('river aliases use the same Han and Wei vertices as their basin cards',async({page,hasTouch})=>{
  await stubInteractionTerrain(page)
  await page.goto('./routes/')
  const start=page.getByRole('textbox',{name:'起点',exact:true})
  const end=page.getByRole('textbox',{name:'终点',exact:true})
  await start.fill('汉江')
  await expect(page.locator('.planner-results')).toContainText('汉江（韩国）')
  await start.fill('汉水')
  const han=page.getByRole('button',{name:/汉江（汉中段）.*107\.0156, 33\.0384/})
  await expect(page.locator('.planner-results')).not.toContainText('韩国')
  if(hasTouch)await han.tap()
  else await han.click()
  await expect(start).toHaveValue('汉江（汉中段）')
  await expect(start).not.toBeFocused()
  await expect(page.locator('.planner-results')).toHaveCount(0)
  await end.fill('渭水')
  await expect(page.locator('.planner-results')).toContainText('渭河（西安附近）')
  await end.press('Enter')
  await expect(page.locator('.planner-profile')).toBeVisible()
  await page.reload()
  await expect(start).toHaveValue('汉江（汉中段）')
  await expect(end).toHaveValue('渭河（西安附近）')
  const points=JSON.parse(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('points')!)
  expect(points.map((p:{coordinate:number[]})=>p.coordinate)).toEqual([[107.0156,33.0384],[108.8424,34.3824]])
})
