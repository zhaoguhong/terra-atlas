import {test,expect} from '@playwright/test'
import {stubInteractionTerrain} from './fixtures/interaction-terrain'
import {baseReady,mapSettled,renderFrames,studyReady} from './map-readiness'
import routes from './fixtures/route-terrain/routes.json' with {type:'json'}

test('the first keystroke in a newly mounted route editor keeps focus and suggestions',async({page})=>{
  await page.goto('./')
  // Focus at the first opportunity, before passive mount effects run.
  await page.evaluate(()=>{
    const observer=new MutationObserver(()=>{
      const field=document.querySelector<HTMLInputElement>('.atlas-route-panel .planner-point input')
      if(field){observer.disconnect();field.focus()}
    })
    observer.observe(document.body,{childList:true,subtree:true})
  })
  await page.getByRole('button',{name:'画路线',exact:true}).click()
  const start=page.getByRole('textbox',{name:'起点',exact:true})
  await expect(start).toBeVisible()
  await renderFrames(page)
  await expect(start).toBeFocused()
  await page.keyboard.insertText('西安')
  await expect(page.getByRole('button',{name:/^西安 108/})).toBeVisible()
  await expect(start).toHaveValue('西安')
})

test('a collapsed route keeps its line without downloading terrain or starting the planner in a reader',async({page})=>{
  const modules:string[]=[],terrain:string[]=[]
  await stubInteractionTerrain(page)
  page.on('request',request=>{
    const url=request.url()
    if(/\/assets\/(RoutePlanner|map-).*\.js$/.test(url))modules.push(url)
    if(url.includes('/terrarium/'))terrain.push(url)
  })
  await page.goto('./data/climate-legend.json')
  await page.evaluate(points=>{
    sessionStorage.setItem('atlas-map-route',new URLSearchParams({points:JSON.stringify(points),km:'[43.171,55.163]'}).toString())
  },routes.qinling)
  for(const path of ['./topics/','./topics/world-oceans/']){
    await page.goto(path)
    await studyReady(page)
    await renderFrames(page)
    expect(modules).toEqual([])
    expect(terrain).toEqual([])
  }
  await page.goto('./')
  await baseReady(page)
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(3)
  await expect(page.locator('.atlas-route-panel')).toBeHidden()
  expect(terrain).toEqual([])
  const open=page.getByRole('button',{name:'画路线',exact:true})
  await open.click()
  await expect(page.getByRole('button',{name:'保留剖面，再改线对照'})).toBeVisible()
  await expect(page.locator('.planner-chart-pin')).toHaveCount(2)
  const requests=terrain.length
  expect(requests).toBeGreaterThan(0)
  await page.getByRole('button',{name:'收起路线，继续探索地图'}).click()
  await open.click()
  await expect(page.locator('.planner-chart-pin')).toHaveCount(2)
  expect(terrain).toHaveLength(requests)
})

test('an example chosen before the atlas is ready still frames the new route',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await stubInteractionTerrain(page)
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/data/land.geojson{,.gz}',async route=>{await gate;await route.continue()})
  try{
    await page.goto('./')
    await page.getByRole('button',{name:'画路线',exact:true}).click()
    await page.getByRole('button',{name:'西安至汉中',exact:true}).click()
    await expect(page.getByRole('slider',{name:'沿地形剖面移动'})).toBeVisible()
    await expect(page.locator('.app')).toHaveAttribute('data-map-status','loading')
  }finally{release()}
  await expect(page.locator('.app')).toHaveAttribute('data-map-status','ready')
  await expect(page.locator('.planner-pin')).toHaveCount(3)
  await expect.poll(()=>page.evaluate(points=>{
    const map=window.__terraAtlas!.map,canvas=map.getCanvas(),rect=canvas.getBoundingClientRect()
    return map.getZoom()>5&&points.every(p=>{
      const at=map.project(p.coordinate as [number,number])
      return document.elementFromPoint(at.x+rect.x,at.y+rect.y)===canvas
    })
  },routes.qinling),{timeout:4000}).toBe(true)
})

test('collapsing before the map is ready cancels the pending route fit',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await stubInteractionTerrain(page)
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/data/land.geojson{,.gz}',async route=>{await gate;await route.continue()})
  try{
    await page.goto('./')
    await page.getByRole('button',{name:'画路线',exact:true}).click()
    await page.getByRole('button',{name:'西安至汉中',exact:true}).click()
    await page.getByRole('button',{name:'收起路线，继续探索地图'}).click()
    await expect(page.locator('.app')).toHaveAttribute('data-map-status','loading')
  }finally{release()}
  await baseReady(page)
  await mapSettled(page)
  expect(await page.evaluate(()=>window.__terraAtlas!.map.getZoom())).toBeLessThan(5)
  await expect(page.locator('.planner-pin')).toHaveCount(3)
})

test('a shared profile and both pins survive a failed WebGL start and retry',async({page})=>{
  await stubInteractionTerrain(page)
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>{
    const context=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...args:unknown[]){
      if(kind.includes('webgl')&&!document.documentElement.dataset.restoreGL)return null
      return Reflect.apply(context,this,[kind,...args])
    } as typeof context
  })
  const query=new URLSearchParams({points:JSON.stringify(routes.qinling),km:'[43.171,55.163]'})
  await page.goto('./routes/#'+query)
  const retry=page.locator('.planner-map-status').getByRole('button',{name:'重试'})
  await expect(retry).toBeVisible()
  const slider=page.getByRole('slider',{name:'沿地形剖面移动'})
  await expect(slider).toHaveAttribute('aria-valuetext',/距起点 55\.2 公里/)
  const before=page.url()
  await page.evaluate(()=>{document.documentElement.dataset.restoreGL='yes'})
  await retry.click()
  await expect(page.getByRole('button',{name:'查看区间'})).toBeVisible()
  await expect(page.locator('.planner-map .maplibregl-canvas')).toHaveCount(1)
  await expect(page.locator('.planner-map .planner-pin')).toHaveCount(3)
  await expect(slider).toHaveAttribute('aria-valuetext',/距起点 55\.2 公里/)
  expect(page.url()).toBe(before)
  expect(errors).toEqual([])
})

test('reloading missing borders leaves the same map, terrain and inspected interval in place',async({page})=>{
  await stubInteractionTerrain(page)
  let borders=0,tiles=0
  page.on('request',r=>{if(r.url().includes('/terrarium/'))tiles++})
  await page.route('**/data/countries.geojson{,.gz}',route=>{
    borders++
    return borders===1?route.fulfill({status:503,body:'Unavailable'}):route.continue()
  })
  const query=new URLSearchParams({points:JSON.stringify(routes.qinling),km:'[43.171,55.163]'})
  await page.goto('./routes/#'+query)
  const retry=page.getByRole('button',{name:'重试边界'})
  const slider=page.getByRole('slider',{name:'沿地形剖面移动'})
  await expect(retry).toBeVisible()
  await expect(slider).toHaveAttribute('aria-valuetext',/55\.2 公里，100 米/)
  const before=tiles
  expect(before).toBeGreaterThan(0)
  const canvas=page.locator('.planner-map canvas')
  await canvas.evaluate(el=>el.setAttribute('data-original','yes'))
  const response=page.waitForResponse(r=>r.url().includes('/data/countries.geojson')&&r.ok())
  await retry.click()
  await response
  await expect(retry).toBeHidden()
  await expect(page.getByRole('button',{name:'查看区间'})).toBeVisible()
  await expect(canvas).toHaveAttribute('data-original','yes')
  await expect(slider).toHaveAttribute('aria-valuetext',/55\.2 公里，100 米/)
  expect(tiles).toBe(before)
  expect(borders).toBe(2)
})

test('coincident points keep selection editable and a failed gazetteer can be retried',async({page})=>{
  await stubInteractionTerrain(page)
  const gazetteer=/\/data\/gazetteer\.json(?:\.gz)?(?:\?.*)?$/
  await page.route(gazetteer,route=>route.abort())
  await page.goto('./')
  await page.getByRole('button',{name:'画路线',exact:true}).click()
  const editor=page.getByRole('complementary',{name:'地图路线编辑器'})
  const retry=editor.getByRole('button',{name:'重试地名'})
  await editor.getByRole('textbox',{name:'起点',exact:true}).focus()
  await expect(retry).toBeVisible()
  await page.unroute(gazetteer)
  await retry.click()
  await expect(retry).toBeHidden()
  const point=(name:string)=>editor.getByRole('textbox',{name,exact:true})
  for(const name of ['起点','终点']){
    await point(name).fill('104,31')
    await point(name).press('Enter')
  }
  await expect(editor.getByText('请至少选择两个不同的位置。')).toBeVisible()
  await expect(point('终点')).toBeVisible()
  await point('终点').fill('拉萨')
  await editor.getByRole('button',{name:/^拉萨 91/}).first().click()
  await expect(editor.getByRole('slider',{name:'沿地形剖面移动'})).toBeVisible()
  await expect(editor.locator('.planner-prompt')).toHaveCount(0)
})

test('polar crossings disclose coverage limits without offering a futile network retry',async({page})=>{
  await stubInteractionTerrain(page)
  const points=[{name:'西',coordinate:[-90,84]},{name:'东',coordinate:[90,84]}]
  await page.goto('./routes/#'+new URLSearchParams({points:JSON.stringify(points)}))
  await expect(page.getByText(/高纬路段超出/)).toBeVisible()
  await expect(page.getByRole('button',{name:'重新读取'})).toHaveCount(0)
  await expect(page.locator('.planner-chart svg g')).toHaveCount(2)
})

test('Chengdu to Lhasa keeps the edited itinerary when a terrain tile is missing',async({page})=>{
  const failed=new Set<string>()
  let offline=true
  await page.route('**/terrarium/**',route=>{
    const url=route.request().url()
    if(offline&&(!failed.size||failed.has(url))){
      failed.add(url)
      return route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'}})
    }
    return route.fulfill({contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'},path:'tests/fixtures/flat-terrain.png'})
  })
  await page.goto('./routes/')
  for(const [label,name] of [['起点','成都'],['终点','拉萨']]){
    await page.getByRole('textbox',{name:label,exact:true}).fill(name)
    await page.getByRole('button',{name:new RegExp('^'+name+' ')}).first().click()
  }
  await expect(page.getByText(/图中空白表示高程缺失/)).toBeVisible()
  await page.getByRole('button',{name:'添加途经点'}).click()
  failed.clear()
  const waypoint=page.getByRole('textbox',{name:'途经点 1'})
  await waypoint.fill('101.963, 30.052')
  await waypoint.press('Enter')
  await expect(page.getByText(/图中空白表示高程缺失/)).toBeVisible()
  await expect(page.locator('.planner-pin')).toHaveCount(3)
  const link=page.url()
  offline=false
  await page.getByRole('button',{name:'重新读取',exact:true}).click()
  await page.locator('.planner-details summary').click()
  await expect(page.locator('.planner-details')).toContainText('累计上升')
  await expect(waypoint).toHaveValue('101.9630, 30.0520')
  expect(page.url()).toBe(link)
})

test('the atlas restores the profile cursor after a WebGL interruption during inspection',async({page})=>{
  await stubInteractionTerrain(page)
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('./')
  await page.getByRole('button',{name:'画路线',exact:true}).click()
  const editor=page.getByRole('complementary',{name:'地图路线编辑器'})
  for(const [name,coordinate] of [['起点','104,31'],['终点','112,32']]){
    const input=editor.getByRole('textbox',{name,exact:true})
    await input.fill(coordinate)
    await input.press('Enter')
  }
  const slider=editor.getByRole('slider',{name:'沿地形剖面移动'})
  await expect(slider).toBeVisible()
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(2)
  await page.evaluate(()=>{
    const context=window.__terraAtlas!.map.getCanvas().getContext('webgl2')!
    const extension=context.getExtension('WEBGL_lose_context')!
    window.addEventListener('restore-route-map',()=>extension.restoreContext(),{once:true})
    extension.loseContext()
  })
  const atlas=page.locator('.app')
  await expect(atlas).toHaveAttribute('data-map-status',/地图绘制暂时中断/)
  await slider.press('End')
  await expect(slider).toHaveValue('1000')
  await page.evaluate(()=>window.dispatchEvent(new Event('restore-route-map')))
  await expect(atlas).toHaveAttribute('data-map-status','ready')
  await expect.poll(()=>page.evaluate(()=>{
    const source=window.__terraAtlas!.map.getSource('cursor') as import('maplibre-gl').GeoJSONSource
    const data=source?.serialize().data as GeoJSON.FeatureCollection<GeoJSON.Point>|undefined
    return data?.features[0]?.geometry.coordinates.map(value=>Math.round(value))
  })).toEqual([112,32])
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(2)
  expect(errors).toEqual([])
})

for(const [path,bundle,ready] of [
  ['routes/',/\/assets\/routes-[^/]+\.js$/,'.planner-points input'],
  ['routes/qinling/',/\/assets\/qinling-[^/]+\.js$/,'.route-heading h1'],
] as const){
  test('entry script 503 offers a usable retry on '+path,async({page})=>{
    await page.route(bundle,route=>route.fulfill({status:503,headers:{'cache-control':'no-store'}}))
    const failed=page.waitForResponse(bundle)
    await page.goto(path)
    expect((await failed).status()).toBe(503)
    const retry=page.getByRole('button',{name:'页面功能未加载，点此刷新'})
    await expect(retry).toBeVisible()
    await page.unroute(bundle)
    await retry.click()
    await expect(page.locator(ready).first()).toBeVisible()
    await expect(retry).toHaveCount(0)
    expect(new URL(page.url()).pathname).toBe('/'+path)
  })
}
