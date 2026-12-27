import {test,expect} from '@playwright/test'
import {resolve} from 'node:path'
import routes from './fixtures/route-terrain/routes.json' with {type:'json'}
import benchmarks from './fixtures/route-terrain/expected.json' with {type:'json'}

const folder='tests/fixtures/route-terrain/tiles'
const headers={'Access-Control-Allow-Origin':'*'}
const tileId=(url:string)=>new URL(url).pathname.split('/terrarium/')[1].replace(/\.png$/,'')
const routeUrl=(key:keyof typeof routes)=>'./routes/#'+new URLSearchParams({points:JSON.stringify(routes[key])})
const meters=(height:number)=>height.toLocaleString('zh-CN')+' 米'
const comparisons={
  qinling:['秦岭北坡的陡升','12 公里 · 高差 +1,697 米','分水岭'],
  chuanzang:['理塘高原到金沙江河谷','123.9 公里 · 高差 -1,491 米','竹巴龙'],
  hexi:['山地到敦煌绿洲','168.4 公里 · 高差 -1,586 米','嘉峪关'],
}

test('the standalone map reserves its height while a reader presses the data disclosure',async({page})=>{
  const module=/\/(?:assets\/RoutePlannerMap-[^/]+\.js|src\/components\/RoutePlannerMap\.tsx)(?:\?.*)?$/
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route(module,async route=>{await gate;await route.continue()})
  await page.route('**/terrarium/**',route=>route.fulfill({
    headers,contentType:'image/png',path:resolve(folder,tileId(route.request().url())+'.png'),
  }))
  const details=page.locator('.planner-details')
  const summary=details.locator('summary')
  const panel=page.locator('.planner-map-panel')
  try{
    const loading=page.waitForRequest(module)
    await page.goto(routeUrl('qinling'),{waitUntil:'domcontentloaded'})
    await loading
    await expect(summary).toContainText('553 / 553')
    await expect(panel.getByRole('status')).toHaveText('正在打开地图…')
    await summary.evaluate(element=>element.scrollIntoView({block:'center',behavior:'instant'}))
    const before=await panel.evaluate(element=>element.clientHeight)
    const box=await summary.boundingBox()
    await page.mouse.move(box!.x+box!.width/2,box!.y+box!.height/2)
    await page.mouse.down()
    release()
    await expect(panel.locator('.maplibregl-canvas')).toBeVisible()
    await expect(panel.locator('.planner-credit')).toBeVisible()
    expect(await panel.evaluate(element=>element.clientHeight)).toBe(before)
  }finally{
    release()
    await page.mouse.up()
  }
  await expect(details).toHaveJSProperty('open',true)
  await expect(details.getByRole('button',{name:/西安城区/})).toBeVisible()
})

test('the disclosure stays under a held pointer through both map loading states',async({page})=>{
  let showControls!:()=>void,showAtlas!:()=>void
  const controls=new Promise<void>(resolve=>{showControls=resolve})
  const atlas=new Promise<void>(resolve=>{showAtlas=resolve})
  await page.route(/\/(?:assets\/RoutePlannerMap-[^/]+\.js|src\/components\/RoutePlannerMap\.tsx)(?:\?.*)?$/,async route=>{await controls;await route.continue()})
  await page.route(/\/(?:assets\/AtlasMap-[^/]+\.js|src\/components\/AtlasMap\.tsx)(?:\?.*)?$/,async route=>{await atlas;await route.continue()})
  await page.route('**/terrarium/**',route=>route.fulfill({
    headers,contentType:'image/png',path:resolve(folder,tileId(route.request().url())+'.png'),
  }))
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('./')
  await page.getByRole('button',{name:'画路线',exact:true}).click()
  await page.getByRole('group',{name:'载入示例路线'}).getByRole('button',{name:'河西走廊'}).click()
  const details=page.locator('.planner-details')
  const summary=details.locator('summary')
  const top=()=>summary.evaluate(el=>el.getBoundingClientRect().top)
  try{
    await expect(page.locator('.planner-map-panel > .planner-map-status')).toBeVisible()
    await expect(summary).toContainText('高程样点 801 / 801')
    await summary.hover()
    const start=await top()
    await page.mouse.down()
    showControls()
    await expect(page.locator('.planner-map-wrap .planner-map-status')).toBeVisible()
    expect(Math.abs(await top()-start)).toBeLessThan(1)
    showAtlas()
    await expect(page.locator('.planner-map-fit')).toBeVisible()
    expect(Math.abs(await top()-start)).toBeLessThan(1)
  }finally{
    showControls();showAtlas()
    await page.mouse.up()
  }
  await expect(details).toHaveJSProperty('open',true)
  await expect(details.getByRole('button',{name:/张掖/})).toBeVisible()
})

test('the data disclosure stays under the pointer when the first elevation tiles arrive',async({page})=>{
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/terrarium/**',async route=>{
    await gate
    await route.fulfill({headers,contentType:'image/png',path:resolve(folder,tileId(route.request().url())+'.png')})
  })
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('./')
  await page.getByRole('button',{name:'画路线',exact:true}).click()
  await page.getByRole('group',{name:'载入示例路线'}).getByRole('button',{name:'河西走廊'}).click()
  const details=page.locator('.planner-details')
  const summary=details.locator('summary')
  try{
    await expect(summary).toContainText('高程样点 0 / 801')
    await summary.hover()
    await page.mouse.down()
    release()
    await expect(summary).toContainText('高程样点 801 / 801')
    await expect(page.locator('.planner-profile')).toBeVisible()
  }finally{
    release()
    await page.mouse.up()
  }
  await expect(details).toHaveJSProperty('open',true)
  await expect(details.locator('.planner-segment-height b')).toHaveText(benchmarks.hexi.adaptive.stops.map(([height])=>meters(height)))
  await details.getByRole('button',{name:/张掖/}).click()
  await expect(details.getByRole('button',{name:/张掖/})).toHaveAttribute('aria-current','location')
})

for(const key of Object.keys(routes) as (keyof typeof routes)[]){
  test('atlas profile locates each pinned stop on the map: '+key,async({page,hasTouch})=>{
    const expected=benchmarks[key].adaptive
    await page.route('**/terrarium/**',route=>route.fulfill({
      headers,contentType:'image/png',path:resolve(folder,tileId(route.request().url())+'.png'),
    }))
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.goto('./')
    await page.getByRole('button',{name:'画路线',exact:true}).click()
    const examples=page.getByRole('group',{name:'载入示例路线'})
    await examples.getByRole('button',{name:{qinling:'西安至汉中',chuanzang:'川藏线',hexi:'河西走廊'}[key]}).click()
    await expect(examples).toHaveCount(0)
    const details=page.locator('.planner-details')
    await details.locator('summary').click()
    await expect(details).toContainText(expected.samples+' / '+expected.samples+' 个样点有数据')
    await expect(details.locator('.planner-grid-scale')).toContainText('第 '+expected.zoom+' 级，沿线涉及 '+expected.tiles.length+' 张瓦片')
    await expect(details).toContainText('累计上升约 '+meters(expected.gain))
    for(const [i,stop] of routes[key].entries()){
      await details.getByRole('button',{name:new RegExp(stop.name)}).click()
      await expect(page.locator('.planner-profile figcaption')).toContainText(meters(expected.stops[i][0]))
      await expect(page.locator('.planner-leg [aria-current]')).toHaveText(stop.name)
      await expect.poll(()=>page.evaluate(point=>{
        const map=window.__terraAtlas!.map
        const source=map.getSource('cursor') as import('maplibre-gl').GeoJSONSource
        const data=source.serialize().data as GeoJSON.FeatureCollection<GeoJSON.Point>
        const at=map.project(point as [number,number])
        return map.queryRenderedFeatures(at,{layers:['cursor']}).length?data.features[0]?.geometry.coordinates:null
      },stop.coordinate)).toEqual(stop.coordinate)
    }
    if(key==='qinling'){
      await details.locator('summary').click()
      await page.getByTitle('定位最高样点').click()
      await page.getByRole('button',{name:'固定甲点'}).click()
      const slider=page.getByRole('slider',{name:'沿地形剖面移动'})
      await slider.press('End')
      await slider.press('Enter')
      await expect(page.locator('.planner-comparison')).toContainText('118.5 公里 · 高差 -2,023 米')
      await expect(page.locator('.planner-comparison p')).toBeInViewport({ratio:1})
      if(await page.locator('.atlas-route-tabs').isVisible())await expect(page.locator('.atlas-route-tabs')).toBeInViewport({ratio:1})
      await expect(page.locator('.planner-map-sample')).toHaveText(['甲','乙'])
      await expect.poll(()=>page.evaluate(points=>{
        const map=window.__terraAtlas!.map,canvas=map.getCanvas().getBoundingClientRect()
        return [...document.querySelectorAll('.planner-map-sample')].every((el,i)=>{
          const p=map.project(points[i].coordinate as [number,number]),rect=el.getBoundingClientRect()
          const x=rect.x+rect.width/2,y=rect.y+rect.height/2
          return Math.hypot(canvas.x+p.x-x,canvas.y+p.y-y)<2&&document.elementFromPoint(x,y)===map.getCanvas()
        })
      },routes.qinling.slice(1))).toBe(true)
      await page.screenshot({path:test.info().outputPath('interval.png')})
      await slider.press('Escape')
      await expect(page.locator('.planner-map-sample')).toHaveCount(0)
      const zoom=()=>page.evaluate(()=>window.__terraAtlas!.map.getZoom())
      const full=await zoom()
      await slider.press('Home')
      for(let i=0;i<11;i++)await slider.press('PageUp')
      await slider.press('ArrowLeft')
      await slider.press('ArrowLeft')
      await slider.press('Enter')
      for(let i=0;i<3;i++)await slider.press('PageUp')
      await slider.press('Enter')
      await expect(page.locator('.planner-comparison')).toContainText('12 公里 · 高差 +1,697 米')
      await page.getByRole('button',{name:'查看区间'}).click()
      await expect.poll(zoom).toBeGreaterThan(full+1)
      await expect.poll(()=>page.evaluate(()=>{
        const map=window.__terraAtlas!.map
        return map.queryRenderedFeatures(map.project([108.510078,33.997578]),{layers:['route-interval']}).length
      })).toBeGreaterThan(0)
      await page.screenshot({path:test.info().outputPath('mountainside.png')})
      await page.getByRole('button',{name:'查看全线'}).click()
      await expect.poll(zoom).toBeCloseTo(full,1)
      await slider.press('Escape')
      await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['route-interval']}).length)).toBe(0)
    }
    const [label,change,note]=comparisons[key]
    const compare=page.getByRole('button',{name:'对照'+label})
    if(hasTouch)await compare.tap()
    else await compare.press('Enter')
    await expect(page.locator('.planner-comparison p')).toContainText(change)
    await expect(page.locator('.planner-example-note')).toContainText(note)
    await expect(page.locator('.planner-example-note')).toBeInViewport({ratio:1})
    await expect(page.locator('.planner-map-sample')).toHaveText(['甲','乙'])
    await page.screenshot({path:test.info().outputPath('guided.png')})
    const relief=page.locator('.planner-relief')
    await relief.locator('summary').click()
    await expect(relief).toContainText({
      qinling:'累计上升约 2,917 米，下降约 1,220 米',
      chuanzang:'累计上升约 9,839 米，下降约 11,330 米',
      hexi:'累计上升约 712 米，下降约 2,298 米',
    }[key])
    await expect(relief.locator('small')).toBeInViewport({ratio:1})
    await page.screenshot({path:test.info().outputPath('net-relief.png')})
    if(key==='chuanzang'){
      await relief.getByRole('button',{name:/区间最高样点/}).click()
      await expect(page.locator('.planner-profile figcaption')).toContainText('距起点 223.8 公里 · 5,476 米')
      await expect(page.getByRole('slider',{name:'沿地形剖面移动'})).toBeFocused()
    }
    await relief.locator('summary').click()
    if(key==='qinling'){
      const mid=await page.evaluate(()=>{
        const map=window.__terraAtlas!.map,rect=map.getCanvas().getBoundingClientRect()
        const at=map.project([108.510078,33.997578])
        return {x:rect.left+at.x,y:rect.top+at.y}
      })
      if(hasTouch)await page.touchscreen.tap(mid.x,mid.y)
      else await page.mouse.click(mid.x,mid.y)
      await expect(page.locator('.planner-profile figcaption')).toContainText('距起点 49.2 公里')
      await expect(page.locator('.planner-map-footer span')).toContainText('108.5101, 33.9976')
      await expect(page.locator('.planner-comparison p')).toContainText(change)
    }
    await page.getByRole('button',{name:'清除选点'}).click()
    await expect(compare).toBeVisible()
  })

  test('geographic profile matches pinned terrain: '+key,async({page,hasTouch})=>{
    await page.emulateMedia({reducedMotion:'reduce'})
    const expected=benchmarks[key].adaptive
    const requested=new Set<string>()
    page.on('request',request=>{
      if(request.url().includes('/terrarium/'))requested.add(tileId(request.url()))
    })
    if(!process.env.ROUTE_LIVE_TERRAIN){
      await page.route('**/terrarium/**',route=>{
        const id=tileId(route.request().url())
        return expected.tiles.includes(id)
          ?route.fulfill({headers,contentType:'image/png',path:resolve(folder,id+'.png')})
          :route.fulfill({headers,status:404})
      })
    }
    await page.goto(routeUrl(key))
    const details=page.locator('.planner-details')
    await details.locator('summary').click()
    if(process.env.ROUTE_LIVE_TERRAIN){
      // A remote response body has its own 12 s deadline. Wait for reading
      // to finish before checking every sample, including slow batches.
      await expect(page.getByRole('status').filter({hasText:/正在读取沿线高程|空白处仍在核对/})).toHaveCount(0,{timeout:35000})
    }
    await expect(details).toContainText(expected.samples+' / '+expected.samples+' 个样点有数据')
    expect([...requested].sort()).toEqual(expected.tiles)
    const stats=page.locator('.planner-stats')
    await expect(stats).toContainText(benchmarks[key].km.toLocaleString('zh-CN',{maximumFractionDigits:1})+' 公里')
    await expect(stats.getByTitle('定位最高样点')).toHaveText(meters(expected.max))
    await expect(stats.getByTitle('定位最低样点')).toHaveText(meters(expected.min))
    await expect(details).toContainText('累计上升约 '+meters(expected.gain))
    const caption=page.locator('.planner-profile figcaption')
    for(const [i,stop] of routes[key].entries()){
      await details.getByRole('button',{name:new RegExp(stop.name)}).click()
      await expect(caption).toContainText(meters(expected.stops[i][0]))
      await expect(page.locator('.planner-map-footer span')).toHaveText(stop.coordinate.map(value=>value.toFixed(4)).join(', '))
    }
    await page.getByRole('button',{name:'对照'+comparisons[key][0]}).click()
    await expect(page.locator('.planner-comparison p')).toContainText(comparisons[key][1])
    await expect(page.locator('.planner-example-note')).toBeInViewport({ratio:1})
    if(key==='qinling'){
      const map=page.locator('.planner-map')
      await map.scrollIntoViewIfNeeded()
      await page.getByRole('button',{name:'查看全线'}).click()
      const pin=page.locator('.planner-pin').nth(1)
      await expect(pin).toBeVisible()
      const box=(await pin.boundingBox())!
      const x=box.x+box.width/2,y=box.y+box.height+9
      await expect.poll(async()=>{
        await page.mouse.move(x,y)
        return map.locator('canvas').evaluate(canvas=>(canvas as HTMLElement).style.cursor)
      }).toBe('grab')
      if(hasTouch)await page.touchscreen.tap(x,y)
      else await page.mouse.click(x,y)
      await expect(caption).toContainText('距起点 102.3 公里 · 2,537 米')
      await expect(page.locator('.planner-map-footer small')).toHaveText('距起点 102.3 公里 · 2,537 米')
      await expect(page.locator('.planner-comparison p')).toContainText(comparisons[key][1])
      await page.screenshot({path:test.info().outputPath('read-map.png')})
    }
  })
}

test('a shared comparison reopens in a second tab and survives refresh and fragment history',async({page,context})=>{
  await context.route('**/terrarium/**',route=>route.fulfill({
    headers,contentType:'image/png',path:resolve(folder,tileId(route.request().url())+'.png'),
  }))
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await page.goto('./')
  await page.getByRole('button',{name:'画路线',exact:true}).click()
  await page.getByRole('button',{name:'西安至汉中',exact:true}).click()
  await page.getByRole('button',{name:'对照秦岭北坡的陡升'}).click()
  const tabs=page.locator('.atlas-route-tabs')
  if(await tabs.isVisible())await tabs.getByRole('button',{name:'路线选点'}).click()
  await page.getByRole('button',{name:'分享路线和选点'}).click()
  const shared=await page.getByRole('textbox',{name:'路线链接'}).inputValue()
  const params=new URLSearchParams(new URL(shared).hash.slice(1))
  expect([...params.keys()]).toEqual(['points','km'])
  expect(JSON.parse(params.get('km')!).map(Math.round)).toEqual([43,55])
  const reader=await context.newPage()
  await reader.goto(shared)
  const selected=reader.locator('.planner-comparison')
  await expect(selected).toContainText(comparisons.qinling[1])
  await expect(reader.locator('.planner-map-sample')).toHaveCount(2)
  await reader.reload()
  await expect(selected).toContainText(comparisons.qinling[1])
  await reader.goto(routeUrl('hexi'))
  await expect(reader.getByRole('button',{name:'对照山地到敦煌绿洲'})).toBeVisible()
  await expect(reader.locator('.planner-map-sample')).toHaveCount(0)
  await reader.goBack()
  await expect(selected).toContainText(comparisons.qinling[1])
  await selected.getByRole('button',{name:'清除选点'}).click()
  await expect.poll(()=>new URLSearchParams(new URL(reader.url()).hash.slice(1)).has('km')).toBe(false)
  await reader.reload()
  await expect(reader.getByRole('button',{name:'固定甲点'})).toBeVisible()
  await page.reload()
  await expect(page.locator('.planner-comparison')).toContainText(comparisons.qinling[1])
})

test('an interrupted tile body gets one automatic retry and persistent gaps remain explicit',async({page})=>{
  const once='10/801/394',twice='10/801/393'
  const attempts:string[]=[]
  await page.route('**/terrarium/**',route=>{
    const id=tileId(route.request().url())
    attempts.push(id)
    return route.fulfill({headers,contentType:'image/png',path:resolve(folder,id+'.png')})
  })
  await page.addInitScript(({once,twice})=>{
    const remaining=new Map([[once,1],[twice,2]])
    const read=Response.prototype.blob
    Response.prototype.blob=async function(){
      const tile=this.url.split('/terrarium/')[1]?.replace(/\.png$/,'')
      const failures=remaining.get(tile)||0
      if(this.ok&&failures){
        remaining.set(tile,failures-1)
        await this.body?.cancel()
        throw new TypeError('Interrupted image body after HTTP 200')
      }
      return read.call(this)
    }
  },{once,twice})
  await page.goto(routeUrl('hexi'))
  await expect(page.getByText(/图中空白表示高程缺失/)).toBeVisible()
  expect([...attempts].sort()).toEqual([...benchmarks.hexi.adaptive.tiles,once,twice].sort())
  attempts.length=0
  await page.getByRole('button',{name:'重新读取',exact:true}).click()
  await page.locator('.planner-details summary').click()
  await expect(page.locator('.planner-details')).toContainText('801 / 801 个样点有数据')
  expect(attempts).toEqual([twice])
})

test('a slow tile leaves a pending gap, and retry keeps the previously read profile and pins',async({page})=>{
  let resolveTile!:(available:boolean)=>void
  const pause=()=>new Promise<boolean>(done=>{resolveTile=done})
  let gate=pause()
  await page.route('**/terrarium/**',async route=>{
    const id=tileId(route.request().url())
    if(id==='11/1638/819'&&!(await gate))return route.fulfill({status:503,headers})
    await route.fulfill({headers,contentType:'image/png',path:resolve(folder,id+'.png')})
  })
  await page.goto(routeUrl('qinling'))
  const reading=page.getByRole('status').filter({hasText:'已读取 542 / 553'})
  const chart=page.locator('.planner-chart svg g')
  await expect(reading).toBeVisible()
  await expect(chart).toHaveCount(2)
  await expect(page.locator('.planner-missing')).toHaveCount(0)
  await expect(page.getByRole('button',{name:'保留剖面，再改线对照'})).toHaveCount(0)
  await page.getByRole('button',{name:'固定甲点'}).click()
  resolveTile(false)
  const locate=page.getByRole('button',{name:/定位缺口/})
  await expect(locate).toBeVisible()
  await locate.click()
  await expect(page.locator('.planner-profile figcaption')).toContainText('高程缺失')
  await page.getByRole('button',{name:'固定乙点'}).click()
  const comparison=page.locator('.planner-comparison')
  await expect(comparison).toContainText('高差未知')
  gate=pause()
  await page.getByRole('button',{name:'重新读取',exact:true}).click()
  await expect(reading).toBeVisible()
  await expect(chart).toHaveCount(2)
  await expect(comparison).toContainText('高差待定')
  await expect(page.locator('.planner-map-sample')).toHaveCount(2)
  resolveTile(true)
  await expect(chart).toHaveCount(1)
  await expect(comparison).toContainText('高差 +')
  await expect(locate).toHaveCount(0)
  await expect(page.locator('.planner-map-sample')).toHaveCount(2)
})

test('the last transparent tile cannot inherit elevations from earlier opaque tiles',async({page})=>{
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  const transparent=await page.evaluate(()=>{
    const tile=document.createElement('canvas')
    tile.width=tile.height=256
    return tile.toDataURL().split(',')[1]
  })
  await page.route('**/terrarium/**',async route=>{
    if(tileId(route.request().url())!=='11/1638/819')
      return route.fulfill({headers,contentType:'image/png',path:'tests/fixtures/flat-terrain.png'})
    await gate
    return route.fulfill({headers,contentType:'image/png',body:Buffer.from(transparent,'base64')})
  })
  try{
    await page.goto(routeUrl('qinling'))
    await expect(page.getByRole('status').filter({hasText:'已读取 542 / 553'})).toBeVisible()
  }finally{release()}
  await expect(page.getByText(/图中空白表示高程缺失/)).toBeVisible()
  await expect(page.locator('.planner-chart svg g')).toHaveCount(2)
  await expect(page.locator('.planner-details')).toContainText('542 / 553')
})

test('a missing interior tile leaves a gap and retries only the missing tile',async({page})=>{
  const expected=benchmarks.qinling.adaptive
  const missing='11/1638/819'
  const attempts:string[]=[]
  let state:'offline'|'partial'|'transparent'|'complete'='offline'
  const transparent=await page.evaluate(()=>{
    const tile=document.createElement('canvas')
    tile.width=tile.height=256
    return tile.toDataURL().split(',')[1]
  })
  await page.route('**/terrarium/**',route=>{
    const id=tileId(route.request().url())
    attempts.push(id)
    if(state==='offline'||(state==='partial'&&id===missing))return route.fulfill({status:503,headers})
    if(state==='transparent'&&id===missing)return route.fulfill({headers,contentType:'image/png',body:Buffer.from(transparent,'base64')})
    return route.fulfill({headers,contentType:'image/png',path:resolve(folder,id+'.png')})
  })
  await page.goto(routeUrl('qinling'))
  await expect(page.getByText(/沿线高程暂不可用/)).toBeVisible()
  await expect(page.locator('.planner-stats')).toContainText('220.8 公里')
  state='partial'
  await page.getByRole('button',{name:'重新读取高程'}).click()
  await expect(page.getByText(/图中空白表示高程缺失/)).toBeVisible()
  await expect(page.getByRole('button',{name:'对照秦岭北坡的陡升'})).toHaveCount(0)
  await expect(page.locator('.planner-chart svg g')).toHaveCount(2)
  await page.locator('.planner-details summary').click()
  await expect(page.locator('.planner-details')).toContainText('542 / 553 个样点有数据，相邻有效样段共 216 公里')
  await expect(page.getByText('累计上升',{exact:true})).toHaveCount(0)
  const slider=page.getByRole('slider',{name:'沿地形剖面移动'})
  await slider.press('Enter')
  await slider.press('End')
  await slider.press('Enter')
  const comparison=page.locator('.planner-comparison')
  await expect(comparison).toContainText('高差 +98 米')
  await expect(comparison).toContainText('含 11 个缺测样点')
  await expect(page.locator('.planner-relief')).toHaveCount(0)
  await slider.press('Escape')
  await slider.press('Home')
  for(let i=0;i<24;i++)await slider.press('PageUp')
  await expect(slider).toHaveAttribute('aria-valuetext',/高程缺失/)
  await slider.press('Enter')
  await slider.press('End')
  await slider.press('Enter')
  await expect(comparison).toContainText('高差未知')
  attempts.length=0
  state='transparent'
  await page.getByRole('button',{name:'重新读取',exact:true}).click()
  await expect(page.getByText(/图中空白表示高程缺失/)).toBeVisible()
  await expect(comparison).toContainText('高差未知')
  expect(attempts).toEqual([missing])
  attempts.length=0
  state='complete'
  await page.getByRole('button',{name:'重新读取',exact:true}).click()
  await expect(page.locator('.planner-details')).toContainText('累计上升约 '+meters(expected.gain))
  await expect(page.locator('.planner-chart svg g')).toHaveCount(1)
  await expect(comparison).not.toContainText('高差未知')
  await expect(comparison.locator('button')).toHaveCount(3)
  expect(attempts).toEqual([missing])
})

test('hover, touch and keyboard pin the inspected samples independently of later cursor moves',async({page,hasTouch})=>{
  await page.route('**/terrarium/**',route=>route.fulfill({
    headers,contentType:'image/png',path:resolve(folder,tileId(route.request().url())+'.png'),
  }))
  await page.goto(routeUrl('qinling'))
  const slider=page.getByRole('slider',{name:'沿地形剖面移动'})
  const caption=page.locator('.planner-profile figcaption span')
  await slider.scrollIntoViewIfNeeded()
  if(hasTouch){
    await slider.tap({position:{x:90,y:24}})
    await expect(slider).not.toHaveValue('0')
  }else{
    for(const x of [90,91,92,93,94,95]){
      const position={x,y:24}
      await slider.hover({position})
      const preview=await caption.innerText()
      await slider.click({position})
      await expect(caption).toHaveText(preview)
    }
  }
  await slider.press('Home')
  await slider.press('ArrowRight')
  await expect(caption).toContainText('距起点 0.4 公里')
  await slider.press('ArrowLeft')
  await expect(caption).toContainText('距起点 0 公里')
  const press=async(name:string)=>{
    const button=page.getByRole('button',{name,exact:true})
    if(hasTouch)await button.tap()
    else await button.click()
  }
  await press('固定甲点')
  await expect(page.getByRole('button',{name:'固定乙点'})).toBeDisabled()
  await page.getByTitle('定位最高样点').click()
  await press('固定乙点')
  const comparison=page.locator('.planner-comparison')
  await expect(comparison).toContainText('102.3 公里 · 高差 +2,121 米')
  await slider.press('End')
  await expect(comparison).toContainText('102.3 公里 · 高差 +2,121 米')
  await expect(page.locator('.planner-map-sample')).toHaveText(['甲','乙'])
  await expect(page.locator('.planner-chart-pin')).toHaveText(['甲','乙'])
  await page.screenshot({path:test.info().outputPath('comparison.png')})
  await press('清除选点')
  await expect(slider).toBeFocused()
  await expect(page.locator('.planner-map-sample')).toHaveCount(0)
  await slider.press('Enter')
  await press('反向路线')
  await expect(page.locator('.planner-map-sample')).toHaveCount(0)
  await expect(caption).toContainText('距起点 0 公里 · 514 米')
  await expect(page.getByRole('button',{name:'对照秦岭北坡的陡升'})).toHaveCount(0)
})

test('a late terrain response cannot replace a reversed or restored route',async({page})=>{
  // Simulate an old WebView that has already received the response when aborted.
  await page.addInitScript(()=>{
    const load=window.fetch
    let first=true
    window.fetch=async(input,init)=>{
      if(!first||!String(input).includes('/terrarium/'))return load(input,init)
      first=false
      const response=await load(input,{...init,signal:undefined})
      document.body.dataset.lateTile='held'
      await new Promise(resolve=>window.addEventListener('release-tile',resolve,{once:true}))
      document.body.dataset.lateTile=init?.signal?.aborted?'cancelled':'released'
      return response
    }
  })
  const tiles=benchmarks.qinling.adaptive.tiles
  await page.route('**/terrarium/**',route=>{
    const id=tileId(route.request().url())
    return route.fulfill({headers,contentType:'image/png',path:tiles.includes(id)?resolve(folder,id+'.png'):resolve('tests/fixtures/flat-terrain.png')})
  })
  await page.goto(routeUrl('qinling'))
  await expect(page.locator('body')).toHaveAttribute('data-late-tile','held')
  const via=page.getByRole('textbox',{name:'途经点 1'})
  const edit=async(value:string)=>{await via.fill(value);await via.press('Enter')}
  await edit('101,30')
  await edit('100,29')
  await edit(routes.qinling[1].coordinate.join(','))
  const reverse=page.getByRole('button',{name:'反向路线'})
  await reverse.click()
  const caption=page.locator('.planner-profile figcaption')
  await expect(caption).toContainText('距起点 0 公里 · 514 米')
  await page.evaluate(()=>window.dispatchEvent(new Event('release-tile')))
  await expect(page.locator('body')).toHaveAttribute('data-late-tile','cancelled')
  await page.locator('.planner-details summary').click()
  await expect(page.locator('.planner-details')).toContainText('553 / 553')
  await expect(caption).toContainText('距起点 0 公里 · 514 米')
  await reverse.click()
  await expect(caption).toContainText('距起点 0 公里 · 416 米')
  await expect(page.locator('.planner-details')).toContainText('累计上升约 18,900 米')
  await page.getByTitle('定位最高样点').click()
  await expect(caption).toContainText('距起点 102.3 公里 · 2,537 米')
})
