import {test,expect} from '@playwright/test'
import {stubInteractionTerrain} from './fixtures/interaction-terrain'

test('draw on the current atlas, inspect the profile, and explore with the line retained',async({page},info)=>{
  await stubInteractionTerrain(page)
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('./')
  await page.waitForFunction(()=>window.__terraAtlas?.map.getLayer('country-hit'))
  const canvas=page.locator('.atlas-map canvas').first()
  const original=await canvas.elementHandle()
  const camera=()=>page.evaluate(()=>{
    const map=window.__terraAtlas!.map
    return [map.getCenter().lng,map.getCenter().lat,map.getZoom(),map.getPitch(),map.getBearing()]
  })
  const before=await camera()
  const url=page.url()
  const currentPage=page.getByRole('navigation',{name:'浏览方式'}).getByRole('button',{name:'看地图',exact:true})
  await expect(page.getByRole('navigation',{name:'浏览方式'}).getByText('走路线')).toHaveCount(0)
  const draw=page.getByRole('button',{name:'画路线',exact:true})
  const label=draw.locator('span')
  if(info.project.name==='desktop'){
    await expect(label).toBeHidden()
    await draw.hover()
    await expect(label).toBeVisible()
    await page.mouse.move(0,0)
    await expect(label).toBeHidden()
    await page.getByRole('button',{name:'打开图层面板'}).focus()
    // Include buttons when macOS WebKit uses its default keyboard navigation.
    await page.keyboard.press(info.project.use.browserName==='webkit'&&process.platform==='darwin'?'Alt+Tab':'Tab')
    await expect(draw).toBeFocused()
    await expect(label).toBeVisible()
  }else await expect(label).toBeVisible()
  await draw.click()
  const editor=page.getByRole('complementary',{name:'地图路线编辑器'})
  await expect(editor).toBeVisible()
  await expect(editor.getByText('点按地图选起点')).toBeVisible()
  await expect(currentPage).toHaveAttribute('aria-current','page')
  await expect(page).toHaveURL(url)
  expect(await camera()).toEqual(before)
  expect(await canvas.evaluate((el,prior)=>el===prior,original)).toBe(true)
  const area=await canvas.boundingBox()
  if(!area)throw Error('Missing map canvas')
  const x=area.width*(info.project.name==='mobile'?.35:.61)
  const y=area.height*(info.project.name==='mobile'?.27:.40)
  await canvas.click({position:{x,y}})
  await expect(editor.getByText('点按地图选终点')).toBeVisible()
  await canvas.click({position:{x:x+area.width*.13,y:y+20}})
  const slider=editor.getByRole('slider',{name:'沿地形剖面移动'})
  await expect(slider).toBeVisible()
  await slider.press('End')
  await expect(slider).toHaveValue('1000')
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(2)
  expect(await camera()).toEqual(before)
  await page.screenshot({path:info.outputPath('profile.png')})
  await editor.getByRole('button',{name:'收起路线，继续探索地图'}).click()
  await expect(editor).toBeHidden()
  await expect(page).toHaveURL(url)
  expect(await camera()).toEqual(before)
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(2)
  const landmark=await page.evaluate(()=>{
    const map=window.__terraAtlas!.map,canvas=map.getCanvas()
    const box=canvas.getBoundingClientRect()
    for(const feature of map.queryRenderedFeatures({layers:['place-dots','city-dots']})){
      if(feature.geometry.type!=='Point')continue
      const loc=map.project(feature.geometry.coordinates as [number,number])
      const x=box.x+loc.x,y=box.y+loc.y
      if(document.elementFromPoint(x,y)===canvas)return {x,y}
    }
    return null
  })
  expect(landmark).toBeTruthy()
  await page.mouse.click(landmark!.x,landmark!.y)
  await expect(page.locator('.knowledge-panel').first()).toBeVisible()
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(2)
  await page.getByRole('button',{name:'画路线',exact:true}).click()
  await expect(slider).toHaveValue('1000')
  await page.reload()
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(2)
  await expect(editor).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test('named endpoints fit the exposed map and the line accepts a new waypoint by dragging',async({page,context,hasTouch,browserName},info)=>{
  await stubInteractionTerrain(page)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('./')
  await page.getByRole('button',{name:'画路线',exact:true}).click()
  const editor=page.getByRole('complementary',{name:'地图路线编辑器'})
  const start=editor.getByRole('textbox',{name:'起点',exact:true})
  await start.fill('西安')
  await editor.getByRole('button',{name:/^西安 108/}).click()
  const end=editor.getByRole('textbox',{name:'终点',exact:true})
  await end.fill('114.94, 34.26')
  await end.press('Enter')
  await editor.getByRole('button',{name:'保留剖面，再改线对照'}).click()
  const renderedReference=()=>page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['route-reference']}).length)
  await expect.poll(renderedReference).toBeGreaterThan(0)
  await editor.getByRole('button',{name:'查看全线'}).click()
  async function node(index:number){
    const pin=page.locator('.atlas-map .planner-pin').nth(index)
    await expect(pin).toBeVisible()
    const rect=await pin.boundingBox()
    if(!rect)throw Error('Missing waypoint')
    return {x:rect.x+rect.width/2,y:rect.y+rect.height+9}
  }
  const a=await node(0),b=await node(1)
  for(const point of [a,b]){
    expect(await page.evaluate(pos=>document.elementFromPoint(pos.x,pos.y)?.tagName,point)).toBe('CANVAS')
  }
  const from={x:(a.x+b.x)/2,y:(a.y+b.y)/2}
  const to={x:from.x,y:from.y-28}
  const canvas=page.locator('.atlas-map canvas').first()
  await expect.poll(async()=>{
    await page.mouse.move(from.x,from.y)
    return canvas.evaluate(el=>(el as HTMLElement).style.cursor)
  }).toBe('grab')
  if(hasTouch&&browserName==='chromium'){
    const cdp=await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[to]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else{
    await page.mouse.down()
    await page.mouse.move(to.x,to.y,{steps:5})
    await page.mouse.up()
  }
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(3)
  await expect.poll(renderedReference).toBeGreaterThan(0)
  await expect(editor.locator('.planner-profile polyline')).toHaveCount(1)
  const tab=editor.getByRole('button',{name:'路线选点',exact:true})
  if(await tab.isVisible())await tab.click()
  await expect(editor.getByRole('textbox',{name:'途经点 1'})).not.toHaveValue('')
  await expect(start).toHaveValue('西安')
  await page.screenshot({path:info.outputPath('editor.png')})
  await editor.getByRole('button',{name:'清空路线'}).click()
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(0)
  await expect.poll(renderedReference).toBe(0)
})
