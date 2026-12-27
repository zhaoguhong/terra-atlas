import {test,expect,type Page} from '@playwright/test'
import {articleReady,baseReady,mapSettled,renderFrames,selectedGeometry,sourceLoaded} from './map-readiness'
import topics from '../src/data/topics.json' with {type:'json'}
import {chooseTheme} from './theme-controls'
import {clickHeaderAction} from './header-actions'

test.use({reducedMotion:'reduce'})
test.setTimeout(120000)
let errors:string[]=[]
test.beforeEach(async({page})=>{
  errors=[]
  page.on('pageerror',error=>errors.push(error.message))
})
test.afterEach(()=>expect(errors,'navigation must not produce runtime errors').toEqual([]))

async function camera(page:Page){
  await mapSettled(page)
  return page.evaluate(()=>({center:window.__terraAtlas!.map.getCenter().toArray(),zoom:window.__terraAtlas!.map.getZoom()}))
}
function sameCamera(actual:Awaited<ReturnType<typeof camera>>,expected:Awaited<ReturnType<typeof camera>>){
  expect(actual.zoom).toBeCloseTo(expected.zoom,5)
  actual.center.forEach((value,index)=>expect(value).toBeCloseTo(expected.center[index],5))
}

test('a warm reader defers map downloads and highlights only the final topic on return',async({page})=>{
  await page.goto('./');await baseReady(page)
  const initial=await camera(page)
  const downloads:string[]=[]
  page.on('request',request=>{
    const name=new URL(request.url()).pathname.split('/').pop()!
    if(/^(climate|learning-provinces|strait-reference-regions|auxiliary-plates)\.geojson/.test(name))downloads.push(name)
  })
  const nav=page.getByRole('navigation',{name:'浏览方式'})
  for(const id of ['map-climate','transport-trade','world-tectonics','china-provinces']){
    const {title}=topics.find(item=>item.id===id)!
    await nav.getByRole('link',{name:'学主题',exact:true}).click()
    await page.getByRole('searchbox',{name:'搜索主题和主题成员'}).fill(title)
    await page.getByRole('link',{name:'阅读专题：'+title,exact:true}).click()
    await articleReady(page,id)
    expect(downloads).toEqual([])
  }
  sameCamera(await camera(page),initial)
  const members=()=>page.evaluate(()=>{
    const data=window.__terraAtlas!.map.getSource<import('maplibre-gl').GeoJSONSource>('relations')!.serialize().data as GeoJSON.FeatureCollection
    return data.features.map(f=>f.properties?.id)
  })
  expect(await members()).toEqual([])
  await nav.getByRole('button',{name:'看地图',exact:true}).click()
  await sourceLoaded(page,'provinces')
  await expect.poll(members).toContain('province-cn-82')
  expect(await members()).toHaveLength(34)
  const shown=await camera(page)
  await page.goBack();await articleReady(page,'china-provinces')
  await page.goForward();await expect(page.locator('.app')).toHaveAttribute('data-study-screen','map')
  await expect.poll(members).toContain('province-cn-82')
  sameCamera(await camera(page),shown)
  expect(downloads).toHaveLength(1)
  expect(downloads[0]).toContain('learning-provinces.geojson')
})

test('a map that finishes loading behind the reader honors its specific place on return',async({page})=>{
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/data/countries.geojson{,.gz}',async route=>{await gate;await route.continue()})
  const provinces:string[]=[]
  page.on('request',request=>{if(request.url().includes('learning-provinces.geojson'))provinces.push(request.url())})
  try{
    const started=page.waitForRequest('**/data/countries.geojson{,.gz}')
    await page.goto('./')
    await started
    await page.getByRole('navigation',{name:'浏览方式'}).getByRole('link',{name:'学主题',exact:true}).click()
    const title=topics.find(t=>t.id==='china-provinces')!.title
    await page.getByRole('searchbox',{name:'搜索主题和主题成员'}).fill(title)
    await page.getByRole('link',{name:'阅读专题：'+title,exact:true}).click()
    await articleReady(page,'china-provinces')
    await expect(page.locator('.app')).toHaveAttribute('data-map-status','loading')
  }finally{release()}
  await baseReady(page)
  expect(provinces).toEqual([])
  const target=page.locator('.topic-reading-page button[data-place-id="macao"]').first()
  await target.click()
  await expect(page.locator('.knowledge-panel h2')).toContainText('澳门')
  await selectedGeometry(page)
  expect(provinces).toHaveLength(1)
  const focused=await camera(page)
  expect(focused.zoom).toBeGreaterThan(5)
  expect(focused.center[0]).toBeCloseTo(113.55,0)
  expect(focused.center[1]).toBeCloseTo(22.17,0)
  await page.goBack();await articleReady(page,'china-provinces')
  await expect(target).toBeFocused()
  await page.goForward()
  await expect(page.locator('.knowledge-panel h2')).toBeVisible()
  await selectedGeometry(page)
  sameCamera(await camera(page),focused)
})

async function delayedFavorite(page:Page){
  let release!:()=>void,requested!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  const request=new Promise<void>(resolve=>{requested=resolve})
  await page.addInitScript(()=>{
    localStorage.setItem('terra-atlas-v1',JSON.stringify({favorites:['language-aari1239'],view:'china',topicId:null}))
    // Observe completion of the real JSON parse, so a negative stale-update
    // assertion cannot pass before the delayed callback has had a chance to run.
    const mark=(value:any)=>{
      if(value?.type==='FeatureCollection'&&value.features?.some((f:{properties?:{id?:string}})=>f.properties?.id==='language-aari1239'))(window as Window&{__raceJsonReady?:boolean}).__raceJsonReady=true
      return value
    }
    const original=Response.prototype.json,parse=JSON.parse
    Response.prototype.json=async function(){return mark(await original.call(this))}
    JSON.parse=(text,reviver)=>mark(parse(text,reviver))
  })
  await page.route('**/data/learning-languages.geojson{,.gz}',async route=>{
    requested();await gate;await route.continue()
  })
  await page.goto('/');await baseReady(page);await mapSettled(page)
  await clickHeaderAction(page,'打开收藏')
  await page.locator('.saved-list').first().getByRole('button',{name:'已保存的地理对象',exact:true}).click()
  await request
  return {
    release,
    settle:async()=>{
      release()
      await page.waitForFunction(()=>(window as Window&{__raceJsonReady?:boolean}).__raceJsonReady===true)
      await renderFrames(page);await mapSettled(page)
    },
  }
}

for(const destination of ['theme','selection','library'] as const){
  test(`navigation race: a late favorite cannot replace a newer ${destination}`,async({page},testInfo)=>{
    const pending=await delayedFavorite(page)
    try{
      if(destination==='theme'){
        await chooseTheme(page,'中国地形格局')
        // Labels appear before the region geometry; wait for its real fit before recording the camera.
        await sourceLoaded(page,'regions')
        await page.waitForFunction(()=>{
          const map=window.__terraAtlas!.map
          const source=map.getSource('relations')?.serialize() as {data?:{features?:{properties:{id:string}}[]}}|undefined
          return source&&map.isSourceLoaded('relations')&&source.data?.features?.some(feature=>feature.properties.id==='region-1159104091')
        })
      }else if(destination==='selection'){
        await page.getByRole('combobox',{name:'搜索地理对象',exact:true}).fill('Alps')
        await page.locator('.search-results>button').first().click()
        await expect(page.locator('.knowledge-panel h2')).toHaveText('阿尔卑斯山脉')
        await selectedGeometry(page)
      }else{
        await page.locator('.panel-tabs').getByRole('button',{name:'主题地图',exact:true}).click()
        await expect(page.locator('.topic-library')).toBeVisible()
      }
      const before=await camera(page)
      await pending.settle()
      if(destination==='theme'){
        await expect(page.locator('.topic-reader')).toHaveAttribute('data-topic-id','china-terrain')
        await expect(page.locator('.topic-reader h1')).toHaveText('中国地形格局')
        await expect(page.locator('.knowledge-panel h2')).toHaveCount(0)
      }else if(destination==='selection'){
        await expect(page.locator('.knowledge-panel h2')).toHaveText('阿尔卑斯山脉')
        await selectedGeometry(page)
      }else{
        await expect(page.locator('.topic-library')).toBeVisible()
        await expect(page.locator('.knowledge-panel h2')).toHaveCount(0)
      }
      sameCamera(await camera(page),before)
      await page.screenshot({path:testInfo.outputPath(`late-favorite-${destination}.png`)})
    }finally{pending.release()}
  })
}

test('navigation race: an uncancelled lazy favorite still opens and locates its real feature',async({page},testInfo)=>{
  const pending=await delayedFavorite(page)
  try{
    await pending.settle()
    await expect(page.locator('.knowledge-panel h2')).toHaveText('Aari')
    await sourceLoaded(page,'languages');await selectedGeometry(page)
    const selection=await page.evaluate(()=>{
      const atlas=window.__terraAtlas!
      const selection=atlas.map.getSource('selection')
      if(!selection)throw new Error('Missing selection source')
      const source=selection.serialize() as {data:{features:{properties:{id:string}}[]}}
      return {ids:source.data.features.map(feature=>feature.properties.id),zoom:atlas.map.getZoom()}
    })
    expect(selection.ids).toContain('language-aari1239')
    expect(selection.zoom).toBeGreaterThan(3)
    await page.screenshot({path:testInfo.outputPath('lazy-favorite-opened.png')})
  }finally{pending.release()}
})

for(const previous of ['collapsed reader','comparison'] as const){
  test(`navigation hash: a same-document link restores the reader after ${previous}`,async({page,isMobile},testInfo)=>{
    await page.goto('/');await baseReady(page)
    await chooseTheme(page,'中国地形格局')
    await page.getByRole('region',{name:'黄土高原',exact:true}).getByRole('button',{name:/黄土高原/}).click()
    await expect(page.locator('.knowledge-panel h2')).toHaveText('黄土高原');await selectedGeometry(page)
    if(isMobile){
      await page.getByRole('button',{name:'调整阅读面板大小',exact:true}).press('End')
      // The reader hides the library toolbar; dismiss through its visible library entry.
      await page.getByRole('button',{name:'返回主题列表',exact:true}).click()
      await page.getByRole('button',{name:'关闭探索面板',exact:true}).click()
    }else await page.getByRole('button',{name:'收起探索面板',exact:true}).click()
    await expect(page.locator('.explorer')).not.toBeVisible()
    if(previous==='comparison'){
      await clickHeaderAction(page,'打开两地对比')
      await expect(page.locator('.compare-panel')).toBeVisible()
    }
    const response=await page.goto('/#'+new URLSearchParams({topic:'china-terrain',place:'sichuan-basin',lng:'104',lat:'30.5',z:'4.2',view:'china',layers:'terrain,mountains,rivers,lakes,borders'}))
    expect(response,'this must exercise hashchange without reloading React').toBeNull()
    await expect(page.locator('.compare-panel')).toHaveCount(0)
    await expect(page.locator('.explorer')).toBeVisible()
    await expect(page.locator('.topic-reader')).toHaveAttribute('data-topic-id','china-terrain')
    await expect(page.locator('.knowledge-panel h2')).toHaveText('四川盆地')
    await expect(page.locator('.knowledge-panel h2')).toBeVisible()
    if(isMobile)await expect(page.locator('.explorer')).toHaveClass(/sheet-half/)
    await selectedGeometry(page)
    expect((await camera(page)).zoom).toBeCloseTo(4.2,5)
    await page.screenshot({path:testInfo.outputPath(`hash-after-${previous.replaceAll(' ','-')}.png`)})
  })
}
