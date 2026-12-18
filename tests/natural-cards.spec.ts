import {expect, test, type Page} from '@playwright/test'
import {baseReady, mapSettled, selectedGeometry} from './map-readiness'
import {chooseTheme} from './theme-controls'

test.use({reducedMotion:'reduce'})
test.setTimeout(90000)

async function find(page:Page, query:string, title=query) {
  await page.getByRole('combobox',{name:'搜索地理对象'}).fill(query)
  await page.getByRole('option').filter({has:page.getByText(title,{exact:true})}).first().click()
  await expect(page.locator('.knowledge-panel h2')).toHaveText(title)
  await selectedGeometry(page)
}

async function verifySelection(page:Page, representation:'point'|'line'|'area', ids:string[]) {
  await expect(page.locator('.map-extent-description')).toHaveAttribute('data-representation',representation)
  const actual=await page.evaluate(()=>{
    const source=window.__terraAtlas!.map.getSource('selection') as import('maplibre-gl').GeoJSONSource
    return (source.serialize().data as GeoJSON.FeatureCollection).features.map(f=>({
      id:f.properties!.id,type:f.geometry.type,
    }))
  })
  expect(actual.map(f=>f.id).sort()).toEqual([...ids].sort())
  const suffix={area:'Polygon',line:'LineString',point:'Point'}[representation]
  expect(actual.every(f=>f.type.endsWith(suffix))).toBe(true)
}

test('natural cards: exact search restores a mountain, lake, river and connected river sections',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  await find(page,'太行山','太行山脉')
  await verifySelection(page,'area',['region-1159103569'])
  await find(page,'纳木错')
  await verifySelection(page,'area',['lake-1159113637'])
  await find(page,'淮河')
  await verifySelection(page,'line',['river-huai'])
  await expect(page.locator('.map-extent-description')).toContainText('116.5')
  await find(page,'雅鲁藏布江','雅鲁藏布江—布拉马普特拉河')
  await verifySelection(page,'line',['river-damqogkanbab','river-brahmaputra','river-dihang'])
  await find(page,'咸海')
  await verifySelection(page,'area',['lake-1729982865','lake-1159126555'])
})

test('natural cards: current Liao locator stays separate from the old downstream channel',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  await find(page,'辽河')
  await verifySelection(page,'point',['liao-river'])
  await expect(page.locator('.map-extent-description')).toContainText('盘锦')
  await page.reload()
  await baseReady(page)
  await expect(page.locator('.knowledge-panel h2')).toHaveText('辽河')
  await selectedGeometry(page)
  await verifySelection(page,'point',['liao-river'])
  await find(page,'辽河','辽河（下游旧道参考线）')
  await verifySelection(page,'line',['river-liao'])
  await expect(page.locator('.map-extent-description')).toContainText('营口')
})

test('natural cards: a river topic keeps its member shapes while switching from a lake to a locator',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  await chooseTheme(page,'中国河流与湖泊')
  await page.locator('.topic-members button').filter({has:page.getByText('洪泽湖',{exact:true})}).click()
  await expect(page.locator('.knowledge-panel h2')).toHaveText('洪泽湖')
  await selectedGeometry(page)
  await verifySelection(page,'area',['lake-1159113359'])
  await page.getByRole('combobox',{name:'切换主题成员'}).selectOption('liao-river')
  await expect(page.locator('.knowledge-panel h2')).toHaveText('辽河')
  await selectedGeometry(page)
  await verifySelection(page,'point',['liao-river'])
  await mapSettled(page)
  const related=await page.evaluate(()=>{
    const source=window.__terraAtlas!.map.getSource('relations') as import('maplibre-gl').GeoJSONSource
    return (source.serialize().data as GeoJSON.FeatureCollection).features.map(f=>f.properties!.id)
  })
  expect(related).toEqual(expect.arrayContaining(['lake-1159113359','liao-river']))
  expect(related).not.toContain('river-liao')
})
