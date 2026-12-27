import {expect, test, type Page} from '@playwright/test'
import {gunzipSync} from 'node:zlib'

const path = '/explore/rail/'
const button = (page: Page, name: string) => page.getByRole('button', {name, exact:true})
const measurements = (page: Page) => page.locator('.rr-measure strong')
const value = (page: Page, key: string) => new URLSearchParams(new URL(page.url()).hash.slice(1)).get(key)
const picker = (page: Page, name: string) => page.getByRole('combobox', {name})
const baseline = ['172 / 225', '83.1%', '76 / 225', '83.6%']
let exceptions: string[] = []

test.beforeEach(({page}) => {
  exceptions = []
  page.on('pageerror', error => exceptions.push(error.message))
})
test.afterEach(async ({page}) => {
  expect(exceptions, 'uncaught rail story errors').toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
})

test('rail: a static host that already unpacked the layer returns the same attributed records', async ({page}) => {
  let records=0
  await page.route('**/explore-data/rail/tracks.json.gz',async route=>{
    const response=await route.fetch()
    const raw=await response.body()
    const json=raw[0]===31 && raw[1]===139 ? gunzipSync(raw) : raw
    const source=JSON.parse(json.toString('utf-8'))
    expect(source.attribution).toContain('OpenStreetMap')
    expect(source.license).toBe('ODbL 1.0')
    records=source.tracks.length
    await route.fulfill({contentType:'application/json',body:json})
  })
  await page.goto(path)
  await expect(measurements(page)).toHaveText(baseline)
  expect(records).toBe(557)
})

test('rail: matched windows, union of tracks and removing a single mapped feature', async ({page}) => {
  const requests: string[] = []
  page.on('request', r => requests.push(r.url()))
  await page.goto(path)
  await expect(measurements(page)).toHaveText(baseline)
  await expect(picker(page, 'A 框附近城市').locator('option')).toHaveCount(282)
  const maps = await page.locator('.rr-story canvas').evaluateAll(elements => elements.map(element => {
    const canvas = element as HTMLCanvasElement
    const values = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    return {width:canvas.width, height:canvas.height, colors:new Set(new Uint32Array(values.buffer)).size}
  }))
  expect(maps).toHaveLength(3)
  expect(maps.every(map => map.width > 130 && map.height > 130 && map.colors > 50)).toBe(true)
  expect(maps[1].width).toBe(maps[2].width)
  await expect(page.getByRole('link', {name:'在完整地图查看 A 框中心'})).toHaveAttribute('href', /highspeedRail.*lng=113.617&lat=34.756/)
  await expect(page.getByRole('link', {name:'在完整地图查看兰新高铁'})).toHaveAttribute('href', /#place=transport-rail-89cbf94dcbe8bd41$/)
  await button(page, '12 千米').click()
  await expect(measurements(page).nth(0)).toHaveText('103 / 225')
  await expect(measurements(page).nth(2)).toHaveText('37 / 225')
  await button(page, '36 千米').click()
  await expect(measurements(page).nth(0)).toHaveText('210 / 225')
  await expect(measurements(page).nth(2)).toHaveText('110 / 225')
  await button(page, '24 千米').click()
  await button(page, '数格子').click()
  await button(page, '隐藏图线').click()
  await expect(measurements(page)).toHaveText(['172 / 225', '83.1%', '11 / 225', '34.7%'])
  await expect(page.locator('.rr-note')).toContainText('武威至张掖段仍在建设')
  await expect.poll(() => value(page, 'hide')).toBe('1')
  await page.reload()
  await expect(button(page, '数格子')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.rr-lost').last()).toContainText('少 65 格')
  await button(page, '恢复图线').click()
  await picker(page, '选择要隐藏的图线').selectOption('dda6d81ba75de9a3')
  await button(page, '隐藏图线').click()
  await expect(measurements(page).nth(0)).toHaveText('139 / 225')
  await expect(measurements(page).nth(2)).toHaveText('76 / 225')
  expect(requests.filter(r => /maplibre|relief\.bin|detail\.webp/.test(r))).toEqual([])
  await page.locator('.rr-essay summary').click()
  await expect(page.getByRole('link', {name:/下载高铁图线/})).toHaveAttribute('href', /\/explore-data\/rail\/tracks\.json\.gz$/)
  await expect(page.getByRole('link', {name:'© OpenStreetMap contributors', exact:true})).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright')
})

test('rail: inspect individual cells, move either square and compare mountain relief', async ({page}, info) => {
  await page.goto(path)
  await button(page, '贵阳 · 兴义').click()
  await button(page, '地形').click()
  await expect(measurements(page)).toHaveText(['119 / 225', '76.1%', '68 / 225', '45.0%'])
  await expect(page.locator('.rr-elevation span:last-child')).toHaveText(['约 410 米', '约 600 米'])
  await expect(picker(page, '选择要隐藏的图线')).toHaveValue('fa40ff22391d68f4')
  await button(page, '隐藏图线').click()
  await expect(measurements(page).nth(2)).toHaveText('39 / 225')
  await button(page, '郑州 · 成都').click()
  await expect(page.locator('.rr-elevation span:last-child')).toHaveText(['约 170 米', '约 530 米'])
  await expect(measurements(page)).toHaveText(['172 / 225', '83.1%', '171 / 225', '93.2%'])
  const square = button(page, '查看 A 框内的方格')
  if (info.project.use.hasTouch) await square.tap()
  else await square.click()
  await expect(page.locator('.rr-inspect')).toContainText('第 8 行第 8 列')
  await expect(page.locator('.rr-inspect')).toContainText('253.4 万人')
  await square.press('ArrowRight')
  await expect(page.locator('.rr-inspect')).toContainText('第 8 行第 9 列')
  await button(page, '移到这格').click()
  await expect(picker(page, 'A 框附近城市')).toHaveValue('94092')
  const background = page.locator('.rr-background')
  const at = async (x: number, y: number) => {
    const bounds = (await background.boundingBox())!
    const position = {x:Math.floor(bounds.width * x / 476), y:Math.floor(bounds.height * y / 368)}
    if (info.project.use.hasTouch) await background.tap({position})
    else await background.click({position})
  }
  await at(8, 8)
  await expect(page.locator('.rr-help')).toContainText('放不下')
  await expect(picker(page, 'A 框附近城市')).toHaveValue('94092')
  await at(140, 105)
  await expect.poll(() => Number(value(page, 'a'))).toBeLessThan(52000)
  const handle = button(page, '移动 A 框')
  const start = Number(value(page, 'a'))
  await handle.press('Shift+ArrowRight')
  await expect.poll(() => Number(value(page, 'a'))).toEqual(start + 5)
  await handle.scrollIntoViewIfNeeded()
  const rect = (await handle.boundingBox())!
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width / 2 + 13, rect.y + rect.height / 2, {steps:5})
  await page.mouse.up()
  await expect.poll(() => Number(value(page, 'a'))).toBeGreaterThan(start + 5)
  await picker(page, 'B 框附近城市').selectOption({label:'张掖'})
  await expect(picker(page, 'B 框附近城市')).toHaveValue('76382')
  await button(page, '切换夜间模式').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('rail: failed download, invalid positions, terrain retry and empty comparison', async ({page}) => {
  await page.route('**/explore-data/rail/tracks.json.gz', r => r.abort(), {times:1})
  await page.route('**/explore-data/rail/relief.bin', r => r.abort(), {times:1})
  await page.goto(path + '#a=1&b=xyz&km=999&layer=1&hide=1&route=invalid&cell=b333')
  await expect(page.getByRole('alert')).toContainText('地图资料加载不完整')
  await button(page, '重新加载地图').click()
  await expect(measurements(page)).toHaveText(baseline)
  await expect(page.locator('.rr-inspect')).toHaveCount(0)
  await button(page, '重试高程').click()
  await expect(page.locator('.rr-elevation span:last-child')).toHaveText(['约 170 米', '约 660 米'])
  await picker(page, 'A 框附近城市').selectOption({label:'喀什'})
  await picker(page, 'B 框附近城市').selectOption({label:'拉萨'})
  await expect(measurements(page)).toHaveText(['0 / 225', '0.0%', '0 / 225', '0.0%'])
  await expect(page.locator('.rr-empty')).toContainText('资料缺口')
  await expect(button(page, '隐藏图线')).toHaveCount(0)
  await page.goto(path + '#a=59187&b=76382')
  await expect(measurements(page).nth(1)).toHaveText('—')
  await expect(page.locator('.rr-contrast')).toContainText('人口估计为零')
  await button(page, '郑州 · 张掖').click()
  await button(page, '对照郑州和徐州').click()
  await expect(picker(page, '选择要隐藏的图线')).toHaveValue('dda6d81ba75de9a3')
  await expect(measurements(page).nth(2)).toHaveText('147 / 225')
  await button(page, '郑州 · 成都').click()
  await button(page, '从成都向西移 5 格').click()
  await expect(picker(page, 'B 框附近城市')).toHaveValue('113530')
  await button(page, '贵阳 · 兴义').click()
  await button(page, '从 12 千米看盘兴高铁').click()
  await expect(measurements(page).nth(2)).toHaveText('39 / 225')
})
