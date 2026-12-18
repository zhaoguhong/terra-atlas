import {expect,test} from '@playwright/test'
import {baseReady,mapSettled} from './map-readiness'

for (const {name,kind,ids} of [
  {name:'咸海',kind:'水面',ids:['lake-1729982865','lake-1159126555']},
  {name:'怒江—萨尔温江',kind:'河段',ids:['river-nu','river-salween-134','river-salween-153']},
]) {
  test('a shared component of '+name+' retains its scope and can show the other parts', async ({page}) => {
    await page.goto('/#place='+ids[0])
    await baseReady(page)
    const panel = page.locator('.knowledge-panel')
    await expect(panel.locator('h2')).toHaveText(name)
    const selected = () => page.evaluate(()=>{
      const source = window.__terraAtlas!.map.getSource('selection') as import('maplibre-gl').GeoJSONSource
      const data = source.serialize().data as GeoJSON.FeatureCollection
      return data.features.map(f=>f.properties!.id).sort()
    })
    await expect.poll(selected).toEqual(ids.slice(0,1))
    await expect(panel.locator('.map-extent-description')).toContainText('当前只标出选中的一处'+kind)
    const handle=page.getByRole('button',{name:'调整阅读面板大小'})
    if (await handle.isVisible()) await handle.press('End')
    await panel.getByRole('button',{name:'查看全部'+kind}).click()
    await expect.poll(selected).toEqual([...ids].sort())
    await expect(panel.locator('.map-extent-description')).toContainText('Natural Earth')
    await mapSettled(page)
    const rendered=await page.evaluate(() => window.__terraAtlas!.map.queryRenderedFeatures({
      layers:['selection-line','selection-area'],
    }).map(f=>f.properties.id))
    expect(rendered).toEqual(expect.arrayContaining(ids))
  })
}
