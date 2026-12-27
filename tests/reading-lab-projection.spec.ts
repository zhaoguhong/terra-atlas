import assert from 'node:assert/strict'
import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady} from './map-readiness'
import {compare,defaults,invert,mapAspect,maxLat,northing,rad,radius,valid} from '../src/components/reading-labs/MapProjectionModel'

const topic='earth-map-reading'
const url='/topics/'+topic+'/?activity=1#earth-map-reading-module-coordinates'
const button=(root:Locator,name:string)=>root.getByRole('button',{name,exact:true})
const readout=(lab:Locator)=>lab.locator('.mp-results strong')
const latitude=(lab:Locator)=>lab.getByRole('slider',{name:'移动框中心纬度'})
const issues:string[]=[]
test.beforeEach(({page})=>{
  issues.length=0
  page.on('pageerror',e=>issues.push(e.message))
})
test.afterEach(()=>expect(issues).toEqual([]))

async function open(page:Page){
  await page.goto(url)
  await articleReady(page,topic)
  const lab=page.getByRole('region',{name:'地图投影对照'})
  await expect(lab.getByRole('heading',{name:/同一格移到北纬/})).toBeVisible()
  return lab
}

test('map projection: all latitude bands preserve the chosen quantity and both analytical projections',()=>{
  const close=(u:number,v:number)=>assert(Math.abs(u-v)<1e-9,'Expected '+u+' to match '+v)
  for(const projection of ['mercator','lambert'] as const){
    const merc=projection==='mercator'
    const y=(v:number)=>merc?Math.log(Math.tan(Math.PI/4+v*rad/2)):Math.sin(v*rad)
    close(mapAspect(projection),Math.PI/y(80))
    for(let n=-80;n<=80;n++){
      close(northing(n,projection),y(n))
      close(invert(y(n),projection),n)
    }
    for(let lat=-maxLat;lat<=maxLat;lat++){
      const c=Math.cos(lat*rad)
      for(const hold of ['area','angles'] as const){
        const t=compare({lat,projection,hold}),b=t.target
        close(t.degree,2*Math.PI*6371*c/360)
        close(t.surfaceRatio,hold==='area'?1:c)
        close(t.local,merc?1/(c*c):1)
        close(t.mapRatio,t.surfaceRatio*b.factor/t.reference.factor)
        close(b.rise,y(lat+10)-y(lat-10))
        close(b.surface/radius**2,2*b.span*rad*c*Math.sin(10*rad))
        close(b.midLength/t.reference.midLength,t.surfaceRatio)
        assert(b.south>=-80&&b.north<=80&&b.west>t.reference.east&&b.east<90)
        if(merc)assert(b.factor>t.small&&t.small>t.local)
        else close(t.mapRatio,t.surfaceRatio)
      }
    }
  }
  for(const invalid of [{lat:71},{lat:1.5},{lat:NaN},{hold:'other'},{projection:'other'}]){
    assert(!valid({...defaults,...invalid} as typeof defaults))
  }
})

test('map projection: distinguish a tangent-area factor from a 20 degree box and equal-area map',async ({page})=>{
  const lab=await open(page)
  await expect(readout(lab)).toHaveText(['55.6 千米','0.5 倍','2.07 倍'])
  await expect.poll(()=>lab.locator('canvas').evaluateAll(nodes=>nodes.filter(el=>{
    const c=el as HTMLCanvasElement
    return c.getContext('2d')?.getImageData(0,0,c.width,c.height).data.some(v=>v!==0)
  }).length)).toBe(2)
  await lab.locator('summary').click()
  const factors=lab.locator('.mp-factors b')
  await expect(factors).toHaveText(['4 倍','4.0016 倍','4.1736 倍'])
  await expect(lab.getByRole('link',{name:/PROJ/})).toHaveAttribute('href',/projections\/merc\.html/)
  await button(lab,'球面面积相同').click()
  await expect(readout(lab)).toHaveText(['55.6 千米','1 倍','4.13 倍'])
  await expect(lab.locator('.mp-legend')).toContainText('跨经度 40°')
  await expect(factors).toHaveText(['4 倍','4.0016 倍','4.1736 倍'])
  await button(lab,'等积圆柱').click()
  await expect(readout(lab)).toHaveText(['55.6 千米','1 倍','1 倍'])
  await expect(factors).toHaveText(['1 倍','1 倍','1 倍'])
  await button(lab,'经纬跨度相同').click()
  await expect(readout(lab)).toHaveText(['55.6 千米','0.5 倍','0.5 倍'])
  await button(lab,'赤道').click()
  await expect(readout(lab)).toHaveText(['111.2 千米','1 倍','1 倍'])
})

test('map projection: touch or click each view and navigate the full latitude range from the keyboard',async ({page},info)=>{
  await page.emulateMedia({colorScheme:'dark'})
  const lab=await open(page)
  const sphere=lab.getByRole('slider',{name:'在球面正射图选纬度'})
  const map=lab.getByRole('slider',{name:'在球面墨卡托图选纬度'})
  for(const [view,y,expected] of [[sphere,.75,-30],[map,.25,57]] as const){
    const b=(await view.boundingBox())!
    const position={x:b.width*.3,y:b.height*y}
    if(info.project.use.hasTouch)await view.tap({position})
    else await view.click({position})
    await expect.poll(async()=>Math.abs(Number(await latitude(lab).inputValue())-expected)).toBeLessThan(2)
  }
  await map.press('End')
  await expect(sphere).toHaveAttribute('aria-valuetext','北纬 70°')
  await sphere.press('PageDown')
  await expect(latitude(lab)).toHaveValue('60')
  await map.press('Shift+ArrowDown')
  await expect(latitude(lab)).toHaveValue('55')
  await latitude(lab).press('Home')
  await expect(sphere).toHaveAttribute('aria-valuetext','南纬 70°')
  await button(lab,'北纬 70°').click()
  const north=await readout(lab).allTextContents()
  await button(lab,'南纬 70°').click()
  await expect(readout(lab)).toHaveText(north)
  await button(lab,'等积圆柱').click()
  await button(lab,'球面面积相同').click()
  expect(await lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThan(2)
})

test('map projection: restore settings on reload and start a fresh comparison in a new entry',async ({page})=>{
  const lab=await open(page)
  await button(lab,'等积圆柱').click()
  await button(lab,'球面面积相同').click()
  await button(lab,'南纬 60°').click()
  await page.reload()
  await articleReady(page,topic)
  await expect(latitude(lab)).toHaveValue('-60')
  await expect(button(lab,'等积圆柱')).toHaveAttribute('aria-pressed','true')
  await expect(button(lab,'球面面积相同')).toHaveAttribute('aria-pressed','true')
  await expect(readout(lab)).toHaveText(['55.6 千米','1 倍','1 倍'])
  await page.goto('/topics/')
  await open(page)
  await expect(readout(lab)).toHaveText(['55.6 千米','0.5 倍','2.07 倍'])
  await button(lab,'南纬 70°').click()
  await button(lab,'重置投影实验').click()
  await expect(latitude(lab)).toHaveValue('60')
})
