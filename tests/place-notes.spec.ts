import {expect,test,type Page} from '@playwright/test'
import cards from '../src/data/knowledge.json' with {type:'json'}
import {articleReady,baseReady,renderFrames} from './map-readiness'
import {clickHeaderAction} from './header-actions'

const notes=/\/(?:assets\/places-([a-z]+)-[^/]+\.js|src\/data\/place-notes\/places-([a-z]+)\.json)(?:\?.*)?$/
test.use({reducedMotion:'reduce'})

async function choose(page:Page,name:string){
  const search=page.getByRole('combobox',{name:'搜索地理对象'})
  await search.click()
  await expect(search).toBeFocused()
  await search.fill(name)
  await page.getByRole('option').filter({has:page.getByText(name,{exact:true})}).first().click()
}

async function checkCard(page:Page,name:string){
  const source=cards.find(card=>card.name===name)!
  const panel=page.locator('.knowledge-panel')
  await expect(panel.locator('h2')).toHaveText(name)
  for(const text of [source.location,source.formation,...source.connections])await expect(panel).toContainText(text)
  const urls=await panel.locator('.sources a').evaluateAll(links=>links.map(link=>link.getAttribute('href')))
  expect(urls).toEqual(expect.arrayContaining(source.sources.map(item=>item.url)))
}

test('compare uses facts alone and a late river card cannot replace the lake selected next',async({page})=>{
  const requests:string[]=[]
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  let release!:()=>void
  const ready=new Promise<void>(resolve=>{release=resolve})
  await page.route(notes,async route=>{
    const match=route.request().url().match(notes)!
    const group=match[1]||match[2]
    requests.push(group)
    if(group==='rivers')await ready
    await route.continue()
  })
  await page.goto('/')
  await baseReady(page)
  await clickHeaderAction(page,'打开两地对比')
  await page.getByRole('button',{name:/长江与黄河/}).click()
  await expect(page.locator('.compare-overview')).toContainText('约 6,300 千米')
  await expect(page.locator('.compare-overview')).toContainText('约 5,464 千米')
  await page.getByRole('button',{name:'关闭对比'}).click()
  expect(requests).toEqual([])
  try{
    await choose(page,'长江')
    await expect.poll(()=>[...requests]).toEqual(['rivers'])
    await expect(page.getByText('正在打开地点资料…')).toBeVisible()
    await page.getByRole('button',{name:'关闭地点资料'}).click()
    await expect(page.getByText('正在打开地点资料…')).toHaveCount(0)
    await page.locator('.reopen-card').click()
    await choose(page,'青海湖')
    await checkCard(page,'青海湖')
    const response=page.waitForResponse(result=>result.url().includes('/places-rivers'))
    release()
    await (await response).finished()
  }finally{release()}
  await renderFrames(page)
  await checkCard(page,'青海湖')
  for(const name of ['黄河','长江']){
    await choose(page,name)
    await checkCard(page,name)
  }
  expect(requests).toEqual(['rivers','lakes'])
  expect(errors).toEqual([])
})

test('a missing card bundle leaves search and other categories usable',async({page})=>{
  await page.route(notes,route=>route.request().url().includes('/places-rivers')?route.abort():route.continue())
  await page.goto('/#place=yangtze')
  await baseReady(page)
  const error=page.getByRole('alert').filter({hasText:'地点资料暂时无法打开'})
  await expect(error).toBeVisible()
  await error.getByRole('button',{name:'关闭地点资料'}).click()
  await expect(error).toHaveCount(0)
  await choose(page,'青海湖')
  await checkCard(page,'青海湖')
})

test('reloading a reading page defers the remembered card until returning to the map',async({page})=>{
  const requests:string[]=[]
  page.on('request',request=>{if(notes.test(request.url()))requests.push(request.url())})
  await page.goto('/topics/china-rivers/')
  await articleReady(page)
  await page.locator('.topic-reading-page button[data-place-id="yangtze"]').first().click()
  await checkCard(page,'长江')
  await page.locator('.reading-return-button').click()
  await articleReady(page)
  expect(requests).toHaveLength(1)
  requests.length=0
  await page.reload()
  await articleReady(page)
  expect(requests).toEqual([])
  expect(await page.evaluate(()=>!!window.__terraAtlas)).toBe(false)
  await page.getByRole('button',{name:'看地图',exact:true}).click()
  await baseReady(page)
  await checkCard(page,'长江')
  expect(requests).toHaveLength(1)
})

test('a review across categories shows the right prompt and answer for each saved place',async({page})=>{
  const ids=['yangtze','qinghai-lake']
  await page.addInitScript(favorites=>localStorage.setItem('terra-atlas-v1',JSON.stringify({favorites})),ids)
  await page.goto('/')
  await baseReady(page)
  await clickHeaderAction(page,'打开收藏')
  await page.getByRole('button',{name:'用收藏或附近地点回顾一下'}).click()
  const panel=page.getByRole('complementary',{name:'探索回顾'})
  for(const [i,id] of ids.entries()){
    const card=cards.find(place=>place.id===id)!
    await expect(panel.locator('h2')).toHaveText(card.name)
    await expect(panel).toContainText(card.questions[0])
    await panel.getByRole('button',{name:'展开解释'}).click()
    await expect(panel.locator('.practice-answer')).toHaveText(card.sections[0].body)
    await panel.getByRole('button',{name:i?'完成回顾':'下一处'}).click()
  }
  await expect(panel).toHaveCount(0)
})
