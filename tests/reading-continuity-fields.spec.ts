import {expect,test} from '@playwright/test'
import {clickHeaderAction} from './header-actions'
import {articleReady,baseReady,mapSettled,renderFrames} from './map-readiness'

test.use({reducedMotion:'reduce'})
test.setTimeout(90000)

test('returning from a volcano card preserves the transect and opening the map has no resize errors',async({page},info)=>{
  if(info.project.name==='desktop')await page.setViewportSize({width:1280,height:800})
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('/topics/japan-arc/?activity=1#magma')
  await articleReady(page,'japan-arc')
  const preset=page.getByRole('button',{name:'藏王与震中'})
  await preset.click()
  await expect(preset).toHaveAttribute('aria-pressed','true')
  const target=page.locator('#magma [data-place-id="iwate-volcano"]')
  await target.evaluate(el=>el.scrollIntoView({block:'center'}))
  await target.click()
  await baseReady(page)
  await expect(page.locator('.knowledge-panel h2')).toContainText('岩手山')
  await mapSettled(page)
  await page.locator('.reading-return-button').click()
  await expect(target).toBeInViewport()
  await expect(preset).toHaveAttribute('aria-pressed','true')
  await renderFrames(page)
  expect(errors).toEqual([])
})

test('Sydney and Melbourne each retain an exact Australian card and a distinct North American city',async({page})=>{
  await page.goto('/topics/')
  const input=page.getByRole('combobox',{name:'搜索地理对象'})
  const options=page.locator('#place-search-results [role=option]')
  for (const [town,other] of [['Melbourne','United States of America'],['Sydney','Canada']]){
    await input.fill(town)
    const australia=options.filter({hasText:'Australia · '+town})
    await expect(options.filter({hasText:other+' · '+town})).toHaveCount(1)
    await expect(australia).toHaveCount(1)
    await expect(australia).toContainText('地理卡片 · 月气候图')
  }
  await options.filter({hasText:'Australia · Sydney'}).click()
  await baseReady(page)
  await expect(page.locator('.knowledge-panel h2')).toHaveText('悉尼')
  await expect(page.locator('.knowledge-panel')).toContainText('澳大利亚')
})

for(const [topic,chapter,main,other,button,place] of [
  ['atlantic-winter','seasonal-store','atlantic-sea-january','atlantic-sea-july','7 月','洛里昂'],
  ['australia-coast','tropical-port','australia-rain','australia-population','人口密度','达尔文'],
]){
  test('the chosen '+topic+' frame survives a map detour and reload, but is local to its history entry',async({page,context})=>{
    const url='/topics/'+topic+'/#'+chapter
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(url)
    await articleReady(page,topic)
    const selector='[data-media-id="'+main+'"]'
    const figure=page.locator(selector)
    const choose=figure.getByRole('button',{name:button,exact:true})
    await choose.click()
    const selected=async()=>{
      await expect(choose).toHaveAttribute('aria-pressed','true')
      await expect.poll(()=>figure.locator('.reading-image-button img').evaluate((img:HTMLImageElement)=>
        img.complete&&img.naturalWidth>0?img.currentSrc:'')).toContain(other+'.svg')
    }
    await selected()
    await figure.getByRole('button',{name:/^查看大图：/}).click()
    await expect(figure.getByRole('dialog').locator('img')).toHaveAttribute('src',new RegExp(other+'[.]svg$'))
    await figure.getByRole('button',{name:'放大细节'}).click()
    await expect(figure.getByRole('button',{name:'适应窗口'})).toHaveAttribute('aria-pressed','true')
    await figure.getByRole('button',{name:'关闭大图'}).click()
    await figure.getByRole('button',{name:/^看地图：/}).click()
    const map=figure.locator('.reading-inline-map')
    await expect(map).toHaveAttribute('data-map-ready','true')
    await map.getByRole('group',{name:'选择配图中的地点'}).getByRole('button',{name:new RegExp(place)}).click()
    await map.getByRole('button',{name:'在完整地图中查看'}).click()
    await baseReady(page)
    await expect(page.locator('.knowledge-panel h2')).toContainText(place)
    await page.locator('.reading-return-button').click()
    await articleReady(page,topic)
    await selected()
    await page.reload()
    await articleReady(page,topic)
    await selected()
    const fresh=await context.newPage()
    try{
      await fresh.goto(url)
      await articleReady(fresh,topic)
      await expect(fresh.locator(selector).getByRole('button',{name:button,exact:true})).toHaveAttribute('aria-pressed','false')
    }finally{await fresh.close()}
    expect(errors).toEqual([])
  })
}

test('seasonal stops have local climate charts and incomplete coastal sites keep their gaps',async({page})=>{
  await page.goto('/#place=darwin&view=world')
  await baseReady(page)
  const card=page.locator('.knowledge-panel')
  await expect(card.locator('h2')).toHaveText('达尔文')
  await card.locator('.place-expanded-details>summary').click()
  await expect(card).toContainText('所在的半度格网缺少完整的气候资料')
  await expect(card.locator('.climate-chart')).toHaveCount(0)
  await clickHeaderAction(page,'打开两地对比')
  const panel=page.getByRole('complementary',{name:'两地对比'})
  const a=panel.getByRole('combobox',{name:'对比地点 A'})
  const b=panel.getByRole('combobox',{name:'对比地点 B'})
  await a.selectOption('mohe')
  await b.selectOption('sanya')
  const charts=panel.locator('.climate-chart')
  await expect(charts).toHaveCount(2)
  await expect(charts.nth(0)).toContainText('52.75°N 122.75°E')
  await expect(charts.nth(1)).toContainText('18.25°N 109.75°E')
  await expect(charts.nth(0).locator('circle title').first()).toHaveText('1月气温 -26.6 °C')
  await expect(charts.nth(1).locator('circle title').first()).toHaveText('1月气温 20.2 °C')
  if(!await b.isVisible())await panel.locator('.compare-chooser>summary').click()
  await b.selectOption('grand-isle-gauge')
  await expect(panel.locator('.compare-overview')).toContainText('所在格网资料不全')
  await expect(charts).toHaveCount(1)
})

test('entering the Chengdu plain chapter lets the mobile map legend settle without resize errors',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('/topics/')
  const library=page.locator('.study-library')
  await library.getByRole('searchbox',{name:'搜索主题和主题成员'}).fill('成都平原')
  await library.locator('[data-topic="sichuan-tibet"] .topic-chapter-match').filter({hasText:/出了成都平原/}).click()
  await articleReady(page,'sichuan-tibet')
  await expect(page.locator('.app #basin-rim')).toBeVisible()
  await renderFrames(page)
  expect(errors).toEqual([])
})
