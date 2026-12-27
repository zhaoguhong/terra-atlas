import {expect, test, type Page} from '@playwright/test'

const path = '/explore/latitude/'
const button = (page: Page,name: string) => page.getByRole('button',{name,exact:true})
const month = (page: Page) => page.getByRole('slider',{name:'对照月份'})
const earth = (page: Page) => page.getByRole('slider',{name:'旋转地球'})
let errors: string[] = []
test.beforeEach(({page}) => {
  errors = []
  page.on('pageerror',error => errors.push(error.message))
})
test.afterEach(() => expect(errors,'uncaught latitude story errors').toEqual([]))

async function globe(page:Page,layer:'terrain'|'climate') {
  const surface = page.locator('canvas[data-layer="'+layer+'"]')
  await expect(surface).toBeVisible()
  // Catch an empty canvas, a uniform sea or a broken land mask.
  const colors = await surface.evaluate((canvas:HTMLCanvasElement) => {
    const size = canvas.width
    const colors = new Uint32Array(canvas.getContext('2d')!.getImageData(0,0,size,size).data.buffer)
    return new Set(colors.filter((_,i)=>i%17===0)).size
  })
  expect(colors).toBeGreaterThan(layer==='terrain'?100:3)
}

test('latitude: six journeys, observed values, interactive month plot and sources',async ({page}) => {
  const requests: string[] = []
  page.on('request',request=>requests.push(request.url()))
  await page.goto(path)
  await globe(page,'terrain')
  await expect(month(page)).toHaveAttribute('aria-valuetext','7 月，西安 100.6 毫米，洛杉矶 1.3 毫米')
  await expect(page.getByText('7 月相差 99.3 毫米')).toBeVisible()
  await button(page,'1 月 · 冬季的雨').click()
  await expect(month(page)).toHaveAttribute('aria-valuetext','1 月，西安 6.6 毫米，洛杉矶 100.3 毫米')
  await button(page,'上个月').click()
  await expect(month(page)).toHaveAttribute('aria-valuenow','12')
  await month(page).press('Home')
  await month(page).press('ArrowRight')
  await expect(month(page)).toHaveAttribute('aria-valuenow','2')
  await button(page,'月均温').click()
  await month(page).click({position:{x:3,y:25}})
  await expect(month(page)).toHaveAttribute('aria-valuetext','1 月，西安 1.3 °C，洛杉矶 10.7 °C')
  const tabs = page.getByRole('navigation',{name:'推荐的纬度旅行'}).getByRole('button')
  await expect(tabs).toHaveCount(6)
  for(const [index,expected] of [
    '7 月，西安 100.6 毫米，洛杉矶 1.3 毫米',
    '7 月，武汉 222.3 毫米，开罗 0.1 毫米',
    '1 月，北京 3.1 毫米，纽约 87.5 毫米',
    '7 月，新加坡 27.4 °C，内罗毕 16.9 °C',
    '1 月，雷克雅未克 −0.8 °C，奥伊米亚康 −40.3 °C',
    '1 月，悉尼 109.0 毫米，开普敦 20.6 毫米',
  ].entries()) {
    await tabs.nth(index).click()
    await expect(tabs.nth(index)).toHaveAttribute('aria-pressed','true')
    await expect(month(page)).toHaveAttribute('aria-valuetext',expected)
  }
  await expect(page.getByText(/开普敦所在格网缺测/)).toBeVisible()
  await expect(page.getByRole('link',{name:'在地图上看悉尼'})).toHaveAttribute('href',/topic=map-climate&place=climate-place-sydney/)
  await page.getByText(/资料与方法 · Beck/).click()
  await expect(page.getByRole('link',{name:/Beck 等/})).toHaveAttribute('href',/^https:\/\//)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBe(0)
  expect(requests.filter(url=>/maplibre|\/assets\/map-[^/]+\.js/.test(url))).toEqual([])
})

test('latitude: location search, latitude filter, globe drag, climate layer and restored state',async ({page}) => {
  await page.goto(path+'#a=beijing&b=new-york')
  await expect(month(page)).toHaveAttribute('aria-valuenow','1')
  await button(page,'搜索家乡或选择出发点').click()
  const panel = page.getByRole('dialog')
  const query = panel.getByRole('searchbox')
  await panel.getByText('按纬度找地点').click()
  await button(page,'赤道').click()
  const line = panel.getByRole('slider',{name:'自定义纬度'})
  await line.press('ArrowRight')
  await expect(line).toHaveValue('0.5')
  await query.fill('北京')
  await expect(panel.getByText(/没有符合条件/)).toBeVisible()
  await button(page,'北纬 40°').click()
  await panel.getByRole('button',{name:/^北京 /}).click()
  await button(page,'选择沿线地点').click()
  await panel.getByLabel('纬度差').selectOption('1')
  await panel.getByLabel('排列地点').selectOption('longitude')
  await query.fill('New York')
  await panel.getByRole('button',{name:/^纽约 /}).click()
  await expect(month(page)).toHaveAttribute('aria-valuetext',/北京 .*，纽约 /)
  await button(page,'互换').click()
  await expect(month(page)).toHaveAttribute('aria-valuetext',/纽约 .*，北京 /)
  await button(page,'向东一站').click()
  await expect(month(page)).not.toHaveAttribute('aria-valuetext',/，北京 /)
  await button(page,'向西一站').click()
  await expect(month(page)).toHaveAttribute('aria-valuetext',/纽约 .*，北京 /)
  await button(page,'逐站东行').click()
  await expect(button(page,'暂停旅行')).toHaveAttribute('aria-pressed','true')
  await button(page,'气候').click()
  await globe(page,'climate')
  await expect(button(page,'逐站东行')).toHaveAttribute('aria-pressed','false')
  await earth(page).press('Home')
  const start = await earth(page).getAttribute('aria-valuenow')
  const rect = (await earth(page).boundingBox())!
  await page.mouse.move(rect.x+rect.width*.48,rect.y+rect.height*.5)
  await page.mouse.down()
  await page.mouse.move(rect.x+rect.width*.74,rect.y+rect.height*.5,{steps:5})
  await page.mouse.up()
  await expect(earth(page)).not.toHaveAttribute('aria-valuenow',start!)
  await expect.poll(()=>new URLSearchParams(new URL(page.url()).hash.slice(1)).get('lon')).toBeTruthy()
  const changed = await earth(page).getAttribute('aria-valuenow')
  await page.reload()
  await globe(page,'climate')
  await expect(earth(page)).toHaveAttribute('aria-valuenow',changed!)
  await expect(month(page)).toHaveAttribute('aria-valuetext',/纽约 .*，北京 /)
  await expect(page.getByText(/纬度差 ≤ 1°/)).toBeVisible()
  await button(page,'地球仪回正').click()
  await expect(earth(page)).toHaveAttribute('aria-valuenow',start!)
})

test('latitude: unavailable data, invalid parameters and a lone Antarctic site',async ({page}) => {
  await page.route('**/data/learning-climate.json*',route=>route.abort(),{times:1})
  await page.route('**/explore-data/terrain/globe.webp',route=>route.abort(),{times:1})
  await page.goto(path+'#a=unknown&b=xian&month=99&span=-2&metric=other&lon=Infinity')
  await expect(page.getByText(/西安的七月和洛杉矶的一月/)).toBeVisible()
  await button(page,'重新读取').click()
  await expect(month(page)).toHaveAttribute('aria-valuetext',/7 月，西安 .*，洛杉矶 /)
  await button(page,'重试地形图').click()
  await globe(page,'terrain')
  await button(page,'找我的家乡').click()
  await page.getByRole('searchbox').fill('东方站')
  await page.getByRole('button',{name:/^东方站 /}).click()
  await expect(button(page,'向西一站')).toBeDisabled()
  await expect(button(page,'逐站东行')).toBeDisabled()
  await expect(button(page,'互换')).toBeDisabled()
  await button(page,'月均温').click()
  await expect(month(page)).toHaveAttribute('aria-valuetext','7 月，东方站 −59.7 °C')
  await expect(page.getByRole('table',{name:'沿线气候数据'}).getByRole('columnheader')).toHaveCount(2)
})

test('latitude: local PNG preview and coincident samples',async ({page,isMobile}) => {
  await page.goto(path+'#a=tianjin&b=city-ne-1159151381&metric=temp')
  await expect(page.getByRole('heading',{name:/落在同一个格网/})).toBeVisible()
  await expect(page.getByText('7 月相差 0.0 °C')).toBeVisible()
  await button(page,'保存气候图').click()
  const preview = page.getByRole('dialog',{name:'保存气候图'})
  const picture = preview.getByRole('img',{name:/天津市域与天津/})
  await expect(picture).toHaveAttribute('src',/^blob:/)
  await expect.poll(()=>picture.evaluate((img:HTMLImageElement)=>[img.naturalWidth,img.naturalHeight])).toEqual([1080,1350])
  if (!isMobile) {
    const received = page.waitForEvent('download')
    await preview.getByRole('link',{name:'下载 PNG'}).click()
    const download = await received
    expect(download.suggestedFilename()).toMatch(/天津市域与天津.*\.png$/)
    expect(await download.failure()).toBeNull()
  }
  await button(page,'关闭气候图').click()
  await expect(preview).toHaveCount(0)
})
