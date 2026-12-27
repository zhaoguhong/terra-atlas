import {expect, test, type Page} from '@playwright/test'

const path = '/explore/population/'
const button = (page: Page, name: string) => page.getByRole('button',{name, exact:true})
const value = (page: Page, name: string) => new URLSearchParams(new URL(page.url()).hash.slice(1)).get(name)
const result = (page: Page) => page.locator('.hu-row strong')
const windows = (page: Page) => page.locator('.hu-samples strong')
const map = (page: Page) => page.locator('.hu-sheet')
const slider = (page: Page) => page.getByRole('slider',{name:'平移胡焕庸线'})
let errors: string[] = []

test.beforeEach(({page}) => {
  errors = []
  page.on('pageerror',error => errors.push(error.message))
})
test.afterEach(() => expect(errors,'uncaught population story errors').toEqual([]))

async function verifyMap(page: Page) {
  await expect(map(page)).toBeVisible()
  const sizes = await map(page).locator('img').evaluateAll(async images => Promise.all(images.map(async el => {
    const image = el as HTMLImageElement
    await image.decode()
    return [image.naturalWidth, image.naturalHeight]
  })))
  expect(sizes).toEqual([[1904,1472],[1904,1472]])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
}

test('population: draw by touch or mouse, compare the original, adjust and restore the line',async ({page},info) => {
  const requests: string[] = []
  page.on('request',r => requests.push(r.url()))
  await page.goto(path)
  await verifyMap(page)
  await expect(result(page)).toHaveText(['38.5%','61.5%','2.4%','97.6%'])
  const a = button(page,'移动端点 A')
  await a.press('Shift+ArrowRight')
  await expect.poll(() => value(page,'line')).toBe('166_217_362_74')
  await button(page,'重新试').click()
  await button(page,'两点重画').click()
  const tap = async (x:number,y:number) => {
    const rect = (await map(page).boundingBox())!
    const position = {x:Math.round(rect.width*x/476), y:Math.round(rect.height*y/368)}
    if (info.project.use.hasTouch) await map(page).tap({position})
    else await map(page).click({position})
  }
  await tap(200,289)
  await expect(page.getByText('再点一下，确定第二点')).toBeVisible()
  await tap(202,287)
  await expect(page.getByText(/两点太近/)).toBeVisible()
  await tap(389,40)
  await expect(page.locator('.hu-tip[data-reached]')).toBeVisible()
  await expect.poll(() => value(page,'line')).toBeTruthy()
  const line = value(page,'line')
  await button(page,'对照胡焕庸线').click()
  await expect(result(page)).toHaveText(['56.2%','43.8%','6.3%','93.7%'])
  await expect(page.getByRole('checkbox',{name:'叠加我画的线'})).toBeChecked()
  await expect(page.locator('.hu-guide')).toHaveCount(1)
  await button(page,'平分面积').click()
  await expect(result(page)).toHaveText(['50.0%','50.0%','4.6%','95.4%'])
  await expect(slider(page)).toHaveValue('-158')
  await button(page,'平分人口').click()
  await expect(slider(page)).toHaveValue('632')
  await expect(result(page)).toHaveText(['81.9%','18.1%','50.0%','50.0%'])
  await expect(page.getByText(/相隔约 790 千米/)).toBeVisible()
  await slider(page).press('ArrowLeft')
  await expect.poll(() => value(page,'shift')).toBe('631')
  await page.reload()
  await expect(slider(page)).toHaveValue('631')
  expect(value(page,'line')).toBe(line)
  await button(page,'胡焕庸线').click()
  const grip = button(page,'拖动平移分界线')
  await grip.scrollIntoViewIfNeeded()
  const r = (await grip.boundingBox())!
  await page.mouse.move(r.x+r.width/2,r.y+r.height/2)
  await page.mouse.down()
  await page.mouse.move(r.x+r.width/2+48,r.y+r.height/2+20,{steps:8})
  await page.mouse.up()
  await expect.poll(async () => Number(await slider(page).inputValue())).toBeGreaterThan(100)
  await expect(page.locator('.hu-guide')).toHaveCount(1)
  expect(requests.filter(url => /maplibre|\/assets\/map-[^/]+\.js/.test(url))).toEqual([])
})

test('population: compare the same area across three landscapes, relocate and restore both windows',async ({page}) => {
  await page.goto(path+'#step=3&region=sichuan&boxes=1_2_3_4')
  await verifyMap(page)
  await expect(windows(page)).toHaveText(['18','2,520'])
  await expect(button(page,'复位')).toBeDisabled()
  await button(page,'地形').click()
  await expect(page.locator('.hu-pixels')).toHaveCSS('opacity','0')
  await button(page,'人口').click()
  await expect(page.locator('.hu-pixels')).toHaveCSS('opacity','1')
  await button(page,'河西走廊').click()
  await expect(windows(page)).toHaveText(['43','133'])
  await button(page,'江浙一带').click()
  await expect(windows(page)).toHaveText(['2,508','258'])
  await button(page,'移动方框 A').press('ArrowLeft')
  await button(page,'移动方框 B').press('ArrowRight')
  await expect(page.locator('.hu-samples').getByText(/自选位置/)).toHaveCount(2)
  await expect.poll(() => value(page,'boxes')).toBe('375.5_223.5_376.5_250.5')
  const moved = await windows(page).allTextContents()
  await page.reload()
  await expect(button(page,'江浙一带')).toHaveAttribute('aria-pressed','true')
  await expect(button(page,'人口')).toHaveAttribute('aria-pressed','true')
  await expect(windows(page)).toHaveText(moved)
  await button(page,'复位').click()
  await expect(windows(page)).toHaveText(['2,508','258'])
  await expect(page.getByRole('link',{name:'在完整地图上看江浙一带'})).toHaveAttribute('href',/topic=map-population.*lng=120.3&lat=29.8/)
  await page.getByText('数据来源与计算方法').click()
  await expect(page.getByRole('link',{name:/European Commission/})).toHaveAttribute('href',/^https:\/\/human-settlement\./)
  await verifyMap(page)
})

test('population: invalid links and a missing density layer retain the underlying statistics',async ({page}) => {
  await page.route(/\/density(?:-[^/.]+)?\.png(?:\?.*)?$/,route =>
    route.request().resourceType() === 'image' ? route.abort() : route.continue())
  await page.goto(path+'#step=2&line=1_1_1_1&shift=Infinity&compare=1&layer=unknown')
  await expect(page.getByText(/人口图未能加载/)).toBeVisible()
  await expect(slider(page)).toHaveValue('0')
  await expect(result(page)).toHaveText(['56.2%','43.8%','6.3%','93.7%'])
  await expect(page.locator('.hu-guide')).toHaveCount(0)
  await expect(button(page,'叠看')).toHaveAttribute('aria-pressed','true')
  await page.unrouteAll()
  await button(page,'重新加载图层').click()
  await verifyMap(page)
  await button(page,'切换夜间模式').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  await page.getByRole('button',{name:/自己画线/}).click()
  await button(page,'两点重画').press('Enter')
  await expect(button(page,'移动端点 A')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => value(page,'line')).toBe('158_217_362_74')
})
