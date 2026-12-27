import {expect, test, type Page} from '@playwright/test'

const path = '/explore/sichuan/'
const button = (page: Page, name: string) => page.getByRole('button', {name, exact:true})
const stats = (page: Page) => page.locator('.sc-stats strong')
const value = (page: Page, key: string) => new URLSearchParams(new URL(page.url()).hash.slice(1)).get(key)
const counts = (page: Page) => page.locator('.sc-categories b')
const map = (page: Page) => page.locator('.sc-field')
let issues: string[] = []

test.beforeEach(({page}) => {
  issues = []
  page.on('pageerror', e => issues.push(e.message))
  page.on('console', message => {
    if (message.type() === 'error' && /duplicate|same key|hydration|react error/i.test(message.text())) {
      issues.push(message.text())
    }
  })
})
test.afterEach(async ({page}) => {
  expect(issues, 'uncaught Sichuan story errors').toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
})

test('Sichuan: make a prediction, change the square size and return to its nine cells', async ({page}) => {
  const requests: string[] = []
  page.on('request', request => requests.push(request.url()))
  await page.goto(path)
  await expect(stats(page)).toHaveText(['290', '383', '？'])
  await expect(page.locator('.sc-stream').first()).toBeVisible()
  const dimensions = await page.locator('.sc-sheet img').evaluate(async el => {
    const image = el as HTMLImageElement
    await image.decode()
    return [image.naturalWidth, image.naturalHeight]
  })
  expect(dimensions).toEqual([900,648])
  await button(page, '我猜没够').click()
  await expect(page.locator('.sc-numbers h3')).toContainText('猜反了')
  await expect(stats(page)).toHaveText(['290', '383', '11,106'])
  await expect.poll(() => value(page, 'guess')).toBe('low')
  await page.reload()
  await expect(page.locator('.sc-numbers h3')).toContainText('猜反了')
  await button(page, '再猜一处').click()
  await expect(stats(page)).toHaveText(['3,043', '2,325', '？'])
  await button(page, '我猜没够').click()
  await expect(page.locator('.sc-numbers h3')).toContainText('猜对了')
  await button(page, '成都').click()
  await expect(stats(page)).toHaveText(['503', '35', '15,804'])
  await expect(page.locator('.sc-mini button')).toHaveCount(9)
  await button(page, '看 36 千米格').click()
  await expect(stats(page)).toHaveText(['501', '389', '4,495'])
  await expect(page.locator('.sc-location')).toContainText('1,296 平方千米')
  await page.locator('.sc-mini button').nth(1).click()
  await expect(stats(page)).toHaveText(['503', '35', '15,804'])
  await expect(button(page, '12 km')).toHaveAttribute('aria-pressed', 'true')
  expect(requests.filter(url => /maplibre|population\/density|network\.pmtiles/.test(url))).toEqual([])
})

test('Sichuan: classify all cells and link a scatter point to its exact map position', async ({page}, info) => {
  await page.goto(path + '#at=chongqing&view=compare')
  await expect(counts(page)).toHaveText(['220','151','439','3,240'])
  await expect(page.locator('.sc-outcome')).toContainText('22.4%')
  const scatter = page.locator('.sc-scatter-field')
  const rect = (await scatter.boundingBox())!
  const position = {x:Math.round(Math.sqrt(35/4500) * rect.width),
    y:Math.round((1 - Math.log1p(15804) / Math.log1p(20000)) * rect.height)}
  if (info.project.use.hasTouch) await scatter.tap({position})
  else await scatter.click({position})
  await expect(stats(page)).toHaveText(['503', '35', '15,804'])
  await expect.poll(() => value(page, 'at')).toBe('chengdu')
  await page.locator('.sc-categories button').nth(1).click()
  await expect(page.locator('.sc-legend')).toContainText('起伏大，人口密')
  await button(page, '到图上看这一类').click()
  await expect(page.locator('.sc-compare .sc-remark')).toContainText('属于“起伏大，人口密”')
  const rise = page.getByRole('slider', {name:'高差分界'})
  const dense = page.getByRole('slider', {name:'密度分界'})
  await rise.press('Home')
  await expect(rise).toHaveValue('100')
  await expect(counts(page)).toHaveText(['88','283','95','3,584'])
  await dense.press('Home')
  await expect.poll(() => value(page, 'dense')).toBe('100')
  await page.reload()
  await expect(dense).toHaveValue('100')
  await expect(rise).toHaveValue('100')
  await button(page, '重置分界').click()
  await expect(counts(page)).toHaveText(['220','151','439','3,240'])
  await button(page, '36 km').click()
  await expect(counts(page)).toHaveText(['16','29','17','388'])
  await expect(page.locator('.sc-outcome')).toContainText('30.9%')
})

test('Sichuan: precise touch, keyboard movement, band profile and reading shortcuts', async ({page}, info) => {
  await page.goto(path + '#at=danba&view=people&cities=0')
  const sheet = map(page)
  const box = (await sheet.boundingBox())!
  const position = {x:Math.round(box.width * 12.5 / 75), y:Math.round(box.height * 14.5 / 54)}
  if (info.project.use.hasTouch) await sheet.tap({position})
  else await sheet.click({position})
  await expect.poll(() => value(page, 'cell')).toBe('1062')
  await sheet.press('ArrowRight')
  await expect.poll(() => value(page, 'cell')).toBe('1063')
  await button(page, '放大看附近').click()
  await expect.poll(() => value(page, 'zoom')).toBe('3')
  await expect(page.locator('.sc-ruler')).toContainText('60 km')
  await button(page, '向下移一格').click()
  await expect.poll(() => value(page, 'cell')).toBe('1138')
  const bands = page.locator('.sc-section')
  await bands.press('ArrowLeft')
  await expect.poll(() => value(page, 'cell')).toBe('1137')
  await bands.click()
  await expect(page.locator('.sc-location')).toContainText('第 16 行第 38 列')
  await page.getByRole('checkbox', {name:'河流'}).uncheck()
  await expect(page.locator('.sc-stream')).toHaveCount(0)
  await button(page, '切换夜间模式').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button(page, '看成都周围的九格合在一起').click()
  await expect(stats(page)).toHaveText(['501', '389', '4,495'])
  await expect(page.getByRole('checkbox', {name:'河流'})).toBeChecked()
  await expect(page.locator('.sc-ruler')).toContainText('180 km')
  await expect(page.getByRole('link', {name:'丹巴和成都的人口对照'})).toHaveAttribute('href', /population\/#step=3&region=sichuan$/)
  await expect(page.getByRole('link', {name:'完整地图里的四川盆地'})).toHaveAttribute('href', /#place=sichuan-basin$/)
})

test('Sichuan: independent layer recovery, bounded URLs and rounding next to a threshold', async ({page}) => {
  await page.route('**/sichuan/rivers.json', route => route.abort(), {times:1})
  let offline = true
  await page.route('**/relief*.webp', route => {
    // Chromium can retry a failed image before the application receives onerror.
    if (!offline || route.request().resourceType() !== 'image') return route.continue()
    return route.abort()
  })
  await page.goto(path+'#cell=1387&scale=30&rise=-1&dense=NaN&view=people&group=99&guess=low')
  await expect(page.locator('.sc-map-error')).toBeVisible()
  await expect(page.locator('.sc-error')).toBeVisible()
  offline = false
  await button(page, '重试地形图').click()
  await button(page, '重试河道').click()
  await expect(page.locator('.sc-stream').first()).toBeVisible()
  await expect.poll(() => page.locator('.sc-sheet img').evaluate(i => (i as HTMLImageElement).naturalWidth)).toBe(900)
  await expect(stats(page).last()).toHaveText('<500')
  await expect(page.locator('.sc-numbers h3')).toContainText('猜对了')
  await button(page, '找反例').click()
  await expect(counts(page)).toHaveText(['220','151','439','3,240'])
  await page.locator('.sc-article summary').click()
  await expect(page.getByRole('link', {name:/下载河道数据/})).toHaveAttribute('href', /sichuan\/rivers.json$/)
  await expect(page.getByRole('link', {name:'© OpenStreetMap contributors', exact:true})).toHaveAttribute('href','https://www.openstreetmap.org/copyright')
  await page.goto(path+'#cell=21&view=people')
  await expect(stats(page).last()).toHaveText('<10')
})
