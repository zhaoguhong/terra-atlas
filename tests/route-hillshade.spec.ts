import {test,expect,type Page} from '@playwright/test'
import {baseReady,mapSettled,renderFrames} from './map-readiness'
import benchmarks from './fixtures/route-terrain/expected.json' with {type:'json'}

const key='route-hillshade'
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const toggle=(page:Page)=>page.getByRole('checkbox',{name:/显示区间山影/})

// A continuous, periodic test surface. Real cropped elevation fixtures only
// keep the sampled cells and a one-pixel rim, insufficient for hillshading.
async function slope(page:Page){
  const data=await page.evaluate(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=256
    const ctx=canvas.getContext('2d')!
    const image=ctx.createImageData(256,256)
    for(let i=0;i<256**2;i++){
      const height=32768+Math.round(750*Math.sin(i%256*Math.PI/128))
      image.data.set([height>>8,height&255,0,255],i*4)
    }
    ctx.putImageData(image,0,0)
    return canvas.toDataURL().split(',')[1]
  })
  const ids:string[]=[]
  await page.route('**/terrarium/**',route=>{
    ids.push(route.request().url().split('/terrarium/')[1].replace(/\.png$/,''))
    return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},contentType:'image/png',body:Buffer.from(data,'base64')})
  })
  return ids
}

const shadeState=(page:Page)=>page.evaluate(id=>{
  const map=window.__terraAtlas!.map
  const source=map.getSource<import('maplibre-gl').ImageSource>(id)
  if(!source&&!map.getLayer(id))return 'off'
  if(!(source?.image instanceof ImageData))return 'empty'
  const layers=map.getStyle().layers.map(l=>l.id)
  return !source.url&&layers.indexOf(id)>layers.indexOf('relief')&&layers.indexOf(id)<layers.indexOf('population-raster')&&
    source.image.data.some((alpha,i)=>i%4===3&&alpha>0)?'on':'invalid'
},key)

test('only the chosen interval gets local relief and WebGL recovery reuses the profile pixels',async({page,browserName})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('./')
  await baseReady(page)
  const ids=await slope(page)
  await button(page,'画路线').click()
  await button(page,'西安至汉中').click()
  const choose=button(page,'对照秦岭北坡的陡升')
  await expect(choose).toBeVisible()
  expect([...ids].sort()).toEqual(benchmarks.qinling.adaptive.tiles)
  expect(await shadeState(page)).toBe('off')
  await choose.click()
  await expect(toggle(page)).toBeChecked()
  await expect.poll(()=>shadeState(page)).toBe('on')
  await mapSettled(page)
  const original=await page.evaluateHandle(id=>window.__terraAtlas!.map.getSource<import('maplibre-gl').ImageSource>(id)!.image,key)
  const slider=page.getByRole('slider',{name:'沿地形剖面移动'})
  await slider.press('ArrowLeft')
  await renderFrames(page)
  expect(await page.evaluate(({image,id})=>window.__terraAtlas!.map.getSource<import('maplibre-gl').ImageSource>(id)?.image===image,{image:original,id:key})).toBe(true)
  await original.dispose()
  await toggle(page).uncheck()
  await expect.poll(()=>shadeState(page)).toBe('off')
  await expect(page.locator('.planner-map-sample')).toHaveCount(2)
  await toggle(page).check()
  await expect.poll(()=>shadeState(page)).toBe('on')
  if(browserName==='chromium'){
    await mapSettled(page)
    await page.evaluate(()=>{
      const ext=window.__terraAtlas!.map.getCanvas().getContext('webgl2')!.getExtension('WEBGL_lose_context')!
      window.addEventListener('recover-shade',()=>ext.restoreContext(),{once:true})
      ext.loseContext()
    })
    await expect(page.locator('.app')).toHaveAttribute('data-map-status',/地图绘制暂时中断/)
    await page.evaluate(()=>window.dispatchEvent(new Event('recover-shade')))
    await baseReady(page)
    await expect.poll(()=>shadeState(page)).toBe('on')
  }
  await button(page,'收起路线，继续探索地图').click()
  await expect.poll(()=>shadeState(page)).toBe('off')
  await button(page,'画路线').click()
  await expect.poll(()=>shadeState(page)).toBe('on')
  await button(page,'清除选点').click()
  await expect.poll(()=>shadeState(page)).toBe('off')
  await expect(toggle(page)).toHaveCount(0)
  expect([...ids].sort()).toEqual(benchmarks.qinling.adaptive.tiles)
  expect(errors).toEqual([])
})

test('the standalone planner removes the hillshade and its attribution when the selection is cleared',async({page})=>{
  await page.goto('./routes/')
  const ids=await slope(page)
  await button(page,'西安至汉中').click()
  await button(page,'对照秦岭北坡的陡升').click()
  await expect(toggle(page)).toBeChecked()
  const credit=page.locator('.planner-credit')
  await expect(credit).toContainText('Mapzen / Tilezen')
  await button(page,'清除选点').click()
  await expect(credit).not.toContainText('Mapzen / Tilezen')
  await expect(toggle(page)).toHaveCount(0)
  expect([...ids].sort()).toEqual(benchmarks.qinling.adaptive.tiles)
})
