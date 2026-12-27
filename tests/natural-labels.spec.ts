import {expect, test} from '@playwright/test'
import {baseReady, renderedPlaceLabel, selectedGeometry, sourceLoaded} from './map-readiness'

test.use({reducedMotion:'reduce'})

test('a terrain label loads its exact Natural Earth area only on selection',async({page,isMobile})=>{
  let release!:()=>void, requests=0
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/data/regions.geojson{,.gz}',async route=>{requests++;await gate;await route.continue()})
  try{
    await page.goto('/#lng=7.9215&lat=30.7127&z=5&view=world&layers=terrain')
    await baseReady(page)
    const id='region-1159103631'
    const label=await renderedPlaceLabel(page,id,[7.9215,30.7127])
    expect(label.name).toBe('东部大尔格沙漠')
    expect(label.masked).toBe(false)
    expect(requests).toBe(0)
    if(isMobile)await page.touchscreen.tap(label.x,label.y)
    else await page.mouse.click(label.x,label.y)
    await expect(page.locator('.knowledge-panel h2')).toHaveText('东部大尔格沙漠')
    await expect.poll(()=>requests).toBe(1)
    release()
    await sourceLoaded(page,'regions')
    await selectedGeometry(page)
    await expect.poll(()=>page.evaluate(()=>{
      const source=window.__terraAtlas!.map.getSource('selection') as import('maplibre-gl').GeoJSONSource
      const data=source.serialize().data as GeoJSON.FeatureCollection
      return data.features.map(f=>[f.properties?.id,f.geometry.type,f.properties?.referenceExtent])
    })).toEqual([[id,'Polygon',true]])
    expect(requests).toBe(1)
  }finally{release()}
})
