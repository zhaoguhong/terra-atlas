import {expect,test,type Page} from '@playwright/test'
import monthly from '../public/data/learning-climate.json' with {type:'json'}
import knowledge from '../src/data/knowledge.json' with {type:'json'}
import {articleReady,baseReady,mapSettled,selectedGeometry} from './map-readiness'

test.use({reducedMotion:'reduce'})

async function pointVisible(page:Page,id:string,coordinates:number[]){
  await expect.poll(()=>page.evaluate(({id,coordinates})=>{
    const map=window.__terraAtlas!.map,canvas=map.getCanvas(),rect=canvas.getBoundingClientRect()
    const pt=map.project([coordinates[0],coordinates[1]])
    return document.elementFromPoint(rect.x+pt.x,rect.y+pt.y)===canvas
      &&map.queryRenderedFeatures(pt).some(feature=>feature.source==='selection'&&feature.properties.id===id)
  },{id,coordinates})).toBe(true)
}

test('cold reading case focuses the rendered point, returns to its control and resumes after an expanded figure',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.goto('/topics/landform-landscapes/#karst');await articleReady(page)
  const figure=page.locator('[data-media-id="guilin-photo"]')
  await figure.getByRole('button',{name:/看地图：/}).click()
  const inset=figure.locator('[data-map-ready="true"]')
  const place=knowledge.find(card=>card.id==='guilin-karst')!
  await inset.getByRole('button',{name:new RegExp(place.name)}).click()
  const open=inset.getByRole('button',{name:'在完整地图中查看',exact:true})
  // Inspect the first visible selection while motion is enabled, before the camera settles.
  await page.evaluate(id=>{
    const observe=()=>{
      const map=window.__terraAtlas?.map
      if(map?.getLayer('selection-dot')&&map.queryRenderedFeatures({layers:['selection-dot']}).some(f=>f.properties.id===id)){
        document.documentElement.dataset.firstCaseZoom=String(map.getZoom())
      }else requestAnimationFrame(observe)
    }
    requestAnimationFrame(observe)
  },place.id)
  await open.click();await baseReady(page);await selectedGeometry(page)
  expect(Number(await page.locator('html').getAttribute('data-first-case-zoom'))).toBeCloseTo(place.mapZoom!,3)
  const camera=await page.evaluate(()=>({center:window.__terraAtlas!.map.getCenter().toArray(),zoom:window.__terraAtlas!.map.getZoom()}))
  expect(camera.zoom).toBeCloseTo(place.mapZoom!,3)
  camera.center.forEach((value,index)=>expect(value).toBeCloseTo(place.coordinates[index],3))
  await pointVisible(page,place.id,place.coordinates)
  await page.locator('.reading-return-button').click()
  await expect(open).toBeFocused()
  await expect(page).toHaveURL(/\/topics\/landform-landscapes\/#karst$/)
  const paragraph=page.locator('[data-reading-section="karst"] > p').filter({hasText:'重庆武隆的天生三桥，则把藏在山腹深处的地下奇观直接掀开了顶棚。'})
  await expect(paragraph).toHaveCount(1)
  await paragraph.evaluate(p=>{const body=p.closest('.reading-body')!;body.scrollTop+=p.getBoundingClientRect().top-body.getBoundingClientRect().top-26})
  const distance=()=>paragraph.evaluate(p=>p.getBoundingClientRect().top-p.closest('.reading-body')!.getBoundingClientRect().top)
  const before=await distance()
  await page.reload();await articleReady(page)
  await expect(page.locator('.reading-inline-map')).toHaveCount(0)
  await expect.poll(async()=>Math.abs(await distance()-before)).toBeLessThan(4)
})

test('legacy reading links retain the requested chapter without graphics acceleration',async({page})=>{
  await page.addInitScript(()=>{
    const context=HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{value:function(type:string,...args:unknown[]){
      return type.includes('webgl')?null:Reflect.apply(context,this,[type,...args])
    }})
  })
  const mapRequests:string[]=[]
  page.on('request',request=>{if(/\.geojson|\/assets\/map-/.test(request.url()))mapRequests.push(request.url())})
  await page.goto('/#read=china-provinces&chapter=module-central-south&topic=china-provinces')
  await articleReady(page,'china-provinces')
  await expect(page).toHaveURL(/\/topics\/china-provinces\/#module-central-south$/)
  await expect(page.locator('.reading-chapter-select select')).toHaveValue('module-central-south')
  await expect(page.locator('#module-central-south .reading-place-links button')).toHaveCount(6)
  await expect(page.locator('.maplibregl-map')).toHaveCount(0)
  expect(mapRequests).toEqual([])
})

test('mobile comparison reveals its rendered location and returns to the same pair',async({page,isMobile})=>{
  test.skip(!isMobile,'The mobile comparison covers the map')
  await page.goto('/');await baseReady(page)
  const more=page.getByRole('button',{name:'更多操作',exact:true})
  if(await more.isVisible())await more.click()
  await page.getByRole('button',{name:'打开两地对比',exact:true}).click()
  const examples=page.getByRole('group',{name:'对比示例'})
  await expect(examples.getByRole('button',{name:/长江与黄河/})).toBeVisible()
  await examples.getByRole('button',{name:/成都与拉萨/}).click()
  await expect(examples).toHaveCount(0)
  const view=page.locator('.compare-place').filter({hasText:'成都'})
  await view.click()
  await expect(page.locator('.compare-panel')).toBeHidden()
  const resume=page.getByRole('button',{name:'返回两地对比',exact:true})
  await expect(resume).toBeFocused()
  await mapSettled(page)
  const chengdu=monthly.places.find(place=>place.id==='climate-place-chengdu')!
  await pointVisible(page,chengdu.id,chengdu.coordinates)
  await resume.click();await expect(view).toBeFocused()
  await expect(page.locator('.compare-chooser summary')).toHaveText('更换对比地点 · 成都 / 拉萨')
})

test('an old reading link restores its shared map settings only when the reader opens the map',async({page})=>{
  await page.goto('/#read=landform-landscapes&chapter=karst&topic=landform-landscapes&lng=109&lat=23&z=5&layers=borders')
  await articleReady(page)
  await expect(page.locator('.maplibregl-map')).toHaveCount(0)
  await page.getByRole('button',{name:'返回地图',exact:true}).click()
  await baseReady(page);await mapSettled(page)
  const camera=await page.evaluate(()=>({center:window.__terraAtlas!.map.getCenter().toArray(),zoom:window.__terraAtlas!.map.getZoom()}))
  expect(camera.zoom).toBe(5);expect(camera.center[0]).toBeCloseTo(109,4);expect(camera.center[1]).toBeCloseTo(23,4)
  await page.getByRole('button',{name:/返回刚才的阅读/}).click()
  await articleReady(page)
  await expect(page).toHaveURL(/\/topics\/landform-landscapes\/#karst$/)
})

test('a failed initial map style can retry without losing the Han River case or its reading position',async({page})=>{
  // The atlas normally embeds its style. Serve that first style separately
  // in this isolated production preview to exercise a real MapLibre error.
  await page.route('**/assets/AtlasMap-*.js',async route=>{
    const response=await route.fetch()
    const original=await response.text()
    const body=original.replace(/style:\{version:8,sources:\{\},layers:/,
      'style:window.testMapStyle||{version:8,sources:{},layers:')
    expect(body).not.toBe(original)
    await route.fulfill({response,body})
  })
  await page.route('**/missing-style.json',route=>route.fulfill({status:503,body:'Unavailable'}))
  await page.goto('/topics/')
  await page.getByRole('searchbox',{name:'搜索主题和主题成员'}).fill('汉江')
  await page.getByRole('link',{name:'阅读专题：中国河流与湖泊',exact:true}).click()
  await articleReady(page,'china-rivers')
  const section=page.locator('[data-reading-section="china-rivers-module-qinling-waters"]')
  const button=section.getByRole('button',{name:'在地图上看 · 汉江',exact:true})
  await button.scrollIntoViewIfNeeded()
  const offset=()=>button.evaluate(el=>el.getBoundingClientRect().top-el.closest('.reading-body')!.getBoundingClientRect().top)
  const before=await offset()
  await page.evaluate(()=>Reflect.set(window,'testMapStyle',location.origin+'/missing-style.json'))
  await button.click()
  const status=page.locator('.map-status.error:visible').first()
  await expect(status).toContainText('地图样式加载失败')
  await expect(page.locator('.knowledge-panel h2')).toHaveText('汉江')
  await page.evaluate(()=>Reflect.deleteProperty(window,'testMapStyle'))
  await status.getByRole('button',{name:'重试'}).click()
  await baseReady(page)
  await selectedGeometry(page)
  await expect(page.locator('.knowledge-panel h2')).toHaveText('汉江')
  await page.locator('.reading-return-button').click()
  await articleReady(page,'china-rivers')
  await expect.poll(async()=>Math.abs(await offset()-before)).toBeLessThan(5)
  await expect(button).toBeFocused()
})
