import {expect,test} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {greatCircleDistance,type Coordinate} from '../src/lib/measure'
import {outlineGeometry,outlines,placeOffset,polarOffset,type ShapeCollection} from '../src/lib/shape-comparison'
import {baseReady} from './map-readiness'
import {openDiscoveries} from './theme-controls'

test('every selectable outline has a real polygon and preserves spherical distances after relocation',()=>{
  const sources=new Map<string,ShapeCollection>()
  for(const shape of outlines){
    if(!sources.has(shape.source))sources.set(shape.source,JSON.parse(readFileSync('public/data/'+shape.source+'.geojson','utf8')))
    const original=outlineGeometry(shape,sources.get(shape.source)!)!
    expect(original,shape.name).toBeTruthy()
    const ring=original.rings[0],a=ring[0],b=ring[Math.floor(ring.length/3)]
    for(const center of [[116,40],[5,72],[-60,-50]] as Coordinate[]){
      const moved=(p:Coordinate)=>placeOffset(polarOffset(original.center,p),center,73)
      expect(greatCircleDistance(moved(a),moved(b))).toBeCloseTo(greatCircleDistance(a,b),7)
    }
  }
})

test('national and island cards choose the corresponding named outline',async({page})=>{
  const panel=page.getByRole('complementary',{name:'地理知识卡片'})
  for(const [place,title,outline] of [
    ['china-country','中国：从地势到区域差异',''],
    ['hainan-island','海南岛','海南岛'],
    ['australia','澳大利亚：干旱内陆与沿海联系','澳大利亚大陆'],
  ]){
    await page.goto('/#place='+place)
    await expect(panel.locator('h2')).toHaveText(title)
    if(outline)await expect(panel.locator('.shape-launch')).toHaveText('比较'+outline+'的大小')
    else await expect(panel.locator('.shape-launch')).toHaveCount(0)
  }
})

test('place and rotate an island over a lake, resize and reset without changing the original geographic outline',async({page,context,hasTouch},info)=>{
  await page.goto('/#place=japan')
  await baseReady(page)
  const handle=page.getByRole('button',{name:'调整阅读面板大小',exact:true})
  if(await handle.isVisible())await handle.press('End')
  const launch=page.getByRole('button',{name:'比较本州岛的大小'})
  await launch.click()
  const dialog=page.getByRole('dialog',{name:'地理轮廓大小对照'})
  const chart=dialog.getByRole('group',{name:/拖动本州岛轮廓/})
  const moving=dialog.locator('.moving-outline')
  await expect(moving).toBeVisible()
  expect(await dialog.getByLabel('移动轮廓',{exact:true}).locator('option').count()).toBe(outlines.length)
  await dialog.getByLabel('放到哪里').selectOption('lake-1159112991')
  const fixed=dialog.locator('.fixed-outline')
  await expect(fixed).toBeVisible()
  const initial=await moving.getAttribute('d'),stationary=await fixed.getAttribute('d')
  const angle=dialog.getByRole('slider',{name:'轮廓旋转角度'})
  await angle.press('End')
  await expect(angle).toHaveValue('180')
  await expect(moving).not.toHaveAttribute('d',initial!)
  const before=await moving.getAttribute('d')
  await chart.scrollIntoViewIfNeeded()
  const box=(await chart.boundingBox())!
  const start={x:box.x+box.width*.46,y:box.y+box.height*.48}
  const end={x:box.x+box.width*.70,y:box.y+box.height*.62}
  if(hasTouch){
    const cdp=await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[end]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else{
    await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:5});await page.mouse.up()
  }
  await expect(moving).not.toHaveAttribute('d',before!)
  await expect(fixed).toHaveAttribute('d',stationary!)
  await dialog.getByRole('button',{name:'放大轮廓地图'}).click()
  await expect(fixed).not.toHaveAttribute('d',stationary!)
  await dialog.getByRole('button',{name:'复位',exact:true}).click()
  await expect(moving).toHaveAttribute('d',initial!)
  await dialog.getByLabel('移动轮廓',{exact:true}).selectOption('province-cn-32')
  await expect(dialog.getByRole('group',{name:/拖动江苏省轮廓/})).toBeVisible()
  await page.screenshot({path:info.outputPath('outline-comparison.png')})
  await dialog.getByRole('button',{name:'关闭轮廓对照'}).click()
  await expect(launch).toBeFocused()
})

test('discovery opens the current map centre and recovers a missing outline transfer',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  await openDiscoveries(page)
  await page.getByRole('button',{name:'比较地理轮廓',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'地理轮廓大小对照'})
  await dialog.getByLabel('放到哪里').selectOption('map-center')
  await expect(dialog.locator('.moving-outline')).toBeVisible()
  const lakePath='**/data/lakes.geojson*'
  await page.route(lakePath,route=>route.abort())
  await dialog.getByLabel('移动轮廓',{exact:true}).selectOption('lake-1159113127')
  await expect(dialog.getByRole('alert')).toContainText('轮廓未能加载')
  await page.unroute(lakePath)
  await dialog.getByRole('button',{name:'重新读取'}).click()
  await expect(dialog.getByRole('group',{name:/拖动贝加尔湖/})).toBeVisible()
})
