import {expect, test} from '@playwright/test'
import {baseReady, mapSettled, selectedGeometry, sourceLoaded} from './map-readiness'

test.use({reducedMotion: 'reduce'})

test('the visible Manaslu dot wins over another mountain’s transparent hit area', async ({page, isMobile}) => {
  await page.goto('/')
  await baseReady(page)
  await sourceLoaded(page, 'summits')
  await page.evaluate(() => window.__terraAtlas!.map.jumpTo({center:[84.56,28.55], zoom:3.3}))
  await mapSettled(page)
  const sample = await page.evaluate(() => {
    const map = window.__terraAtlas!.map
    const point = map.project([84.559722,28.55])
    const rect = map.getCanvas().getBoundingClientRect()
    const hits = (layer:string) => map.queryRenderedFeatures(point, {layers:[layer]}).map(f => f.properties.name)
    return {x:rect.x+point.x, y:rect.y+point.y, dots:hits('place-dots'), targets:hits('place-hit')}
  })
  expect(sample.dots).toContain('马纳斯鲁峰')
  expect(sample.targets).toContain('安纳普尔纳一峰')
  if (isMobile) await page.touchscreen.tap(sample.x, sample.y)
  else {
    await page.mouse.move(sample.x, sample.y)
    await expect(page.locator('.atlas-hover-name')).toHaveText('马纳斯鲁峰')
    await page.mouse.click(sample.x, sample.y)
  }
  await expect(page.locator('.knowledge-panel h2')).toHaveText('马纳斯鲁峰')
  await selectedGeometry(page)
})

test('boundary references use actual line vertices and polar stations keep their true latitude', async ({page}) => {
  await page.goto('/#place=plate-usgs-255')
  await baseReady(page)
  await sourceLoaded(page, 'plates')
  const coordinates = await page.evaluate(() => {
    const f = window.__terraAtlas!.data.plates.features.find(f => f.properties.id === 'plate-usgs-255')!
    return {center:f.properties.center, line:f.geometry.type === 'LineString' ? f.geometry.coordinates : []}
  })
  expect(coordinates.line).toContainEqual(coordinates.center)
  await expect(page.locator('.knowledge-panel h2')).toHaveText('转换边界')
  await expect.poll(() => page.evaluate(() => window.__terraAtlas!.map.getCenter().lng)).toBeCloseTo(coordinates.center![0], 3)
  // The panel is already open, so no later panel resize can hide a camera
  // that was incorrectly aimed at the bounding-box midpoint.
  await page.goto('/#place=plate-usgs-93')
  await expect(page.locator('.knowledge-panel h2')).toHaveText('汇聚边界')
  await selectedGeometry(page)
  const line=await page.evaluate(()=>{
    const {map,data}=window.__terraAtlas!
    const f=data.plates.features.find(f=>f.properties.id==='plate-usgs-93')!
    const vertices=f.geometry.type==='MultiLineString'?f.geometry.coordinates.flat():[]
    const center=map.getCenter(),canvas=map.getCanvas()
    const {top=0,right=0,bottom=0,left=0}=map.getPadding()
    const visible=vertices.every(([x,y])=>{
      const point=map.project([x+360*Math.round((center.lng-x)/360),y])
      return point.x>=left-1&&point.x<=canvas.clientWidth-right+1
        &&point.y>=top-1&&point.y<=canvas.clientHeight-bottom+1
    })
    return {center:center.toArray(),reference:f.properties.center!,vertices,visible}
  })
  expect(line.vertices).toContainEqual(line.reference)
  line.center.forEach((value,index)=>expect(value).toBeCloseTo(line.reference[index],3))
  expect(line.visible).toBe(true)
  await page.goto('/#place=city-ne-1159146123')
  await expect(page.locator('.knowledge-panel h2')).toContainText('阿蒙森')
  await expect(page.locator('.map-extent-description')).toContainText('超出当前地图的投影范围')
  await selectedGeometry(page)
  expect(await page.evaluate(() => {
    const source = window.__terraAtlas!.map.getSource('selection') as import('maplibre-gl').GeoJSONSource
    const data = source.serialize().data as GeoJSON.FeatureCollection
    const geometry = data.features[0].geometry
    return geometry.type === 'Point' ? geometry.coordinates[1] : null
  })).toBe(-90)
})

test('a failed GeoJSON worker update reports the layer and can be retried', async ({page}) => {
  const errors:string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await baseReady(page)
  await page.evaluate(() => {
    const source = window.__terraAtlas!.map.getSource('plates') as import('maplibre-gl').GeoJSONSource
    const original = source.setData
    source.setData = async () => {
      source.setData = original
      throw new Error('Interrupted plate update')
    }
  })
  await page.getByRole('button',{name:'打开图层面板',exact:true}).click()
  await page.getByRole('checkbox',{name:'板块边界图层',exact:true}).check()
  await page.getByRole('button',{name:'关闭图层面板',exact:true}).click()
  const warning = page.locator('.map-status.error:visible').filter({hasText:'板块边界'})
  await expect(warning).toBeVisible()
  await warning.getByRole('button',{name:'重试'}).click()
  await expect.poll(() => page.evaluate(() => window.__terraAtlas!.map.queryRenderedFeatures({layers:['plate-lines']}).length)).toBeGreaterThan(0)
  await expect(page.locator('.app')).toHaveAttribute('data-map-status','ready')
  expect(errors).toEqual([])
})

test('WebGL restoration keeps a real river selection and applies intervening appearance changes', async ({page}) => {
  const errors:string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({colorScheme:'light'})
  await page.goto('/#place=yangtze')
  await baseReady(page)
  await selectedGeometry(page)
  await page.evaluate(() => {
    const context = window.__terraAtlas!.map.getCanvas().getContext('webgl2')!
    const extension = context.getExtension('WEBGL_lose_context')!
    window.addEventListener('restore-context', () => extension.restoreContext(), {once:true})
    extension.loseContext()
  })
  await expect(page.locator('.app')).toHaveAttribute('data-map-status',/地图绘制暂时中断/)
  await page.emulateMedia({colorScheme:'dark'})
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  await page.evaluate(() => window.dispatchEvent(new Event('restore-context')))
  await baseReady(page)
  await selectedGeometry(page)
  expect(await page.evaluate(() => {
    const map = window.__terraAtlas!.map
    return {
      label:map.getPaintProperty('place-labels','text-color'),
      selected:map.queryRenderedFeatures({layers:['selection-line']}).some(f => f.properties.id === 'river-yangtze'),
    }
  })).toEqual({label:'#e1e8d7', selected:true})
  expect(errors).toEqual([])
})
