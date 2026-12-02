import {expect,test} from '@playwright/test'
import {articleReady,selectedGeometry,studyReady} from './map-readiness'
import bindings from '../src/data/feature-bindings.json' with {type:'json'}

test.use({reducedMotion:'reduce'})

test('retired static reading links and older hash shares lead to the corresponding subject',async({page})=>{
  for(const [old,target,title] of [
    ['/topics/agriculture-food/#china-food-water-cities-module-water','china-rivers','中国河流与湖泊'],
    ['/topics/world-ocean-monsoon/#section-2','world-oceans','五大洋'],
    ['/#read=world-ocean-monsoon&chapter=section-3','map-climate','气候分布与成因'],
  ]){
    const response=await page.goto(old)
    expect(response?.ok()).toBe(true)
    await articleReady(page,target)
    const url=new URL(page.url())
    expect(url.pathname).toBe('/topics/'+target.replace(/^map-/,'')+'/')
    const reader=page.locator('.topic-reading-page:visible')
    await expect(reader.locator('h1')).toHaveText(title)
    const section=url.hash.slice(1)
    expect(section).toBeTruthy()
    await expect(reader.locator('[data-reading-section="'+section+'"]')).toHaveCount(1)
    await page.reload()
    await articleReady(page,target)
  }
})

test('China seas can be found from the catalogue and lead to the real strait on the map',async({page})=>{
  await page.goto('/topics/')
  await studyReady(page)
  await page.getByRole('searchbox',{name:'搜索主题和主题成员'}).fill('琼州海峡')
  await page.getByRole('link',{name:'阅读专题：中国近海、海峡与岛屿',exact:true}).click()
  await articleReady(page,'china-near-seas')
  const reader=page.locator('.topic-reading-page:visible')
  const map=reader.locator('[data-media-id="china-near-seas-map"] .reading-image-button img')
  await map.scrollIntoViewIfNeeded()
  await map.evaluate((image:HTMLImageElement)=>image.decode())
  expect(await reader.locator('.reading-body').evaluate(panel=>panel.scrollWidth<=panel.clientWidth+1)).toBe(true)
  await reader.locator('button[data-place-id="qiongzhou-strait"]').first().click()
  await expect(page.locator('.knowledge-panel h2')).toContainText('琼州海峡')
  await selectedGeometry(page)
  const ids=(bindings as Record<string,string[]>)['qiongzhou-strait']
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['selection-area']}).map(f=>f.properties?.id))).toEqual(expect.arrayContaining(ids))
  await page.locator('.reading-return-button').click()
  await articleReady(page,'china-near-seas')
})

test('a saved chapter and a shared agricultural place open in their new topics',async({page})=>{
  await page.addInitScript(()=>{
    if(!localStorage.getItem('terra-atlas-v1'))localStorage.setItem('terra-atlas-v1',JSON.stringify({
      savedTopics:['world-ocean-monsoon'],
      readingProgress:{'world-ocean-monsoon':{sectionId:'section-2',offset:.5,updatedAt:123}},
    }))
  })
  await page.goto('/#topic=agriculture-food&place=hetao-irrigation')
  await expect(page.locator('.topic-reader')).toHaveAttribute('data-topic-id','drylands')
  await expect(page.locator('.knowledge-panel h2')).toContainText('河套灌区')
  await selectedGeometry(page)
  const records=await page.evaluate(()=>JSON.parse(localStorage.getItem('terra-atlas-v1')!))
  expect(records.savedTopics).toEqual(['world-oceans'])
  expect(records.readingProgress['world-oceans'].sectionId).toBe('peru-upwelling')
})
