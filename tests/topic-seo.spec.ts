import {test,expect,type Page} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {baseReady as mapReady,mapSettled} from './map-readiness'
const topics=JSON.parse(readFileSync('src/data/topics.json','utf8'))
const path=(id:string)=>'/topics/'+id.replace(/^map-/,'')+'/'

async function chapter(page:Page,id:string){
  const select=page.locator('.reading-chapter-select select')
  if(await select.isVisible())await select.selectOption(id)
  else {const title=await select.locator(`option[value="${id}"]`).textContent();await page.locator('.reading-toc').getByRole('button',{name:title!,exact:true}).click()}
}

test('every topic has crawlable complete HTML and canonical metadata',async({request})=>{
  for(const topic of topics){
    const response=await request.get(path(topic.id));expect(response.status()).toBe(200)
    const html=await response.text(),article=JSON.parse(readFileSync(`public/reading/topics/${topic.id}.json`,'utf8'))
    expect(html).toContain(`<title>${topic.title} · 山河图</title>`)
    expect(html).toContain(`href="https://terraatlas.zhaoguhong.com${path(topic.id)}"`)
    const ids=new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(match=>match[1]))
    for(const [,refs] of html.matchAll(/\saria-(?:labelledby|describedby)="([^"]+)"/g)){
      for(const id of refs.trim().split(/\s+/))expect(ids.has(id),topic.id+' has a missing label or description: '+id).toBe(true)
    }
    for(const section of article.sections){expect(html).toContain(section.title);expect(html).toContain(section.paragraphs[0].replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll("'",'&#x27;').replaceAll('<','&lt;').replaceAll('>','&gt;'))}
  }
  const directory=await (await request.get('/topics/')).text()
  for(const topic of topics)expect(directory).toContain(`href="${path(topic.id)}"`)
  expect(await (await request.get('/sitemap.xml')).text()).toContain('/topics/climate/')
})

test('cold reading skips map resources; homepage offers explicit resume',async({page,context})=>{
  const requests:string[]=[];page.on('request',r=>requests.push(r.url()))
  await page.goto('/topics/landform-landscapes/')
  const reader=page.getByRole('region',{name:'完整专题阅读'})
  await expect(reader.locator('h1')).toBeVisible()
  await expect(page.locator('.app')).toHaveAttribute('data-study-screen','article')
  expect(requests.filter(url=>/\.geojson|\/assets\/map-/.test(url))).toEqual([])
  await chapter(page,'granite')
  await page.waitForTimeout(350)
  const section=await reader.locator('.reading-chapter-select select').inputValue()
  await page.reload();await expect(reader.locator('.reading-chapter-select select')).toHaveValue(section)
  const other=await context.newPage();await other.goto('/')
  await expect(other.locator('.app')).toHaveAttribute('data-study-screen','map')
  await expect(other.getByRole('link',{name:/继续上次阅读/})).toBeVisible()
  await other.getByRole('link',{name:/继续上次阅读/}).click()
  await expect(other).toHaveURL(/\/topics\/landform-landscapes\/$/)
  await expect(other.locator('.reading-chapter-select select')).toHaveValue(section)
  await other.close()
  await reader.getByRole('button',{name:'返回地图',exact:true}).click()
  await expect(page).toHaveURL(/\/$/)
  await mapReady(page);await mapSettled(page)
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.queryRenderedFeatures({layers:['land-fill']}).length)).toBeGreaterThan(0)
  await page.getByRole('button',{name:/返回刚才的阅读/}).click()
  await expect(page).toHaveURL(/\/topics\/landform-landscapes\/$/)
  await page.goBack();await expect(page.locator('.app')).toHaveAttribute('data-study-screen','map')
  await page.goForward();await expect(reader).toBeVisible()
})

test('explicit chapter wins over another tab and follows reload position',async({page,context})=>{
  await page.goto('/topics/landform-landscapes/#granite')
  await expect(page.locator('.reading-chapter-select select')).toHaveValue('granite')
  await chapter(page,'karst')
  await page.waitForTimeout(300)
  const other=await context.newPage();await other.goto('/topics/landform-landscapes/#granite')
  await expect(other.locator('.reading-chapter-select select')).toHaveValue('granite')
  await page.reload();await expect(page.locator('.reading-chapter-select select')).toHaveValue('karst')
  await other.close()
})

test('a slow reader module keeps the chapter readable and enables the first bookmark click when ready',async({page})=>{
  const module=/\/assets\/TopicReader-[^/]+\.js(?:\?.*)?$/
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route(module,async route=>{await gate;await route.continue()})
  try{
    await Promise.all([
      page.waitForRequest(module),
      page.goto('./topics/landform-landscapes/#karst',{waitUntil:'commit'}),
    ])
    const reader=page.getByRole('region',{name:'完整专题阅读'})
    const bookmark=reader.getByRole('button',{name:'收藏专题',exact:true})
    await expect(reader.locator('#karst h2')).toBeInViewport()
    await expect(reader.locator('#karst p').first()).toBeVisible()
    await expect(bookmark).toBeDisabled()
    await expect(reader.locator('button:enabled,select:enabled')).toHaveCount(0)
    const sources=reader.locator('.article-sources')
    await sources.locator('summary').press('Enter')
    await expect(sources.locator('details')).toHaveAttribute('open','')
    await expect(sources.getByRole('link').first()).toBeVisible()
    release()
    await expect(bookmark).toBeEnabled()
    await expect(reader.locator('.reading-chapter-select select')).toHaveValue('karst')
    await bookmark.click()
    await expect(reader.getByRole('button',{name:'取消收藏专题',exact:true})).toHaveAttribute('aria-pressed','true')
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('terra-atlas-v1')||'{}').savedTopics)).toEqual(['landform-landscapes'])
  }finally{release()}
})

test.describe('static article navigation',()=>{
  test.use({javaScriptEnabled:false})
  test('related reading and the directory remain reachable through native links',async({page})=>{
    await page.goto('./topics/landform-landscapes/#karst')
    const related=page.locator('.reading-related a').first()
    const destination=await related.getAttribute('href')
    expect(destination).toBeTruthy()
    await related.click()
    await expect(page).toHaveURL(new URL(destination!,page.url()).href)
    await expect(page.locator('.topic-reading-page h1')).toBeVisible()
    await page.locator('.static-navigation').getByRole('link',{name:'学主题',exact:true}).click()
    await expect(page.locator('.static-directory h1')).toHaveText('学主题')
  })
})
