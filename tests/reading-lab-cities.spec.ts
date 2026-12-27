import {readFileSync} from 'node:fs'
import {expect, test, type Locator, type Page} from '@playwright/test'
import {articleReady, baseReady} from './map-readiness'
import {band, coverage, decodePair, densest, end, middle, side, thickness} from '../src/components/reading-labs/cityShapeModel'

const topic = 'china-city-environment'
const address = '/topics/'+topic+'/?activity=1#module-province-background'
const button = (root:Locator, name:string) => root.getByRole('button',{name,exact:true})
const output = (lab:Locator) => lab.locator('.city-metric strong')
const guide = (lab:Locator) => lab.getByRole('slider',{name:'同步移动两图观察带'})
const issues:string[] = []

test.beforeEach(({page}) => {
  issues.length = 0
  page.on('pageerror', e => issues.push(e.message))
})
test.afterEach(() => expect(issues).toEqual([]))

test('city shape: a later chapter skips the offscreen pair until we read back',async ({page})=>{
  const requests:string[]=[]
  page.on('request',req=>{if(req.url().includes('/explore-data/city-shape/'))requests.push(req.url().split('/').pop()!)})
  await page.goto('/topics/'+topic+'/#section-3')
  await articleReady(page,topic)
  await expect(page.locator('.rain-urban')).toBeVisible()
  const earlier=page.locator('[data-reading-section="module-province-background"]')
  await expect(earlier.locator('.reading-lab-start')).toHaveCount(1)
  expect(requests).toEqual([])
  await earlier.locator('.activity-anchor').scrollIntoViewIfNeeded()
  await expect(output(earlier)).toHaveText(['9.5%','25.3%'])
  expect([...requests].sort()).toEqual(['guangdong.bin','rivers.json'])
})

async function openLab(page:Page) {
  await page.goto(address)
  await articleReady(page,topic)
  const area = page.locator('[data-reading-section="module-province-background"] .city-shape')
  await expect(area).toBeVisible()
  await expect(area.getByRole('heading',{name:'河谷和山地怎样影响城市的形状？'})).toBeVisible()
  await expect.poll(() => area.evaluate(el => el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  return area
}

test('city shape: all 1,224 bands preserve full area, direction and a common denominator', () => {
  const names = ['guangdong','west']
  const expected = [['9.5%','6.5%'],['25.3%','31.6%'],['3.5%','18.3%'],['25.1%','22.4%']]
  const maxima = [[78,76],[63,75],[66,78],[70,86]]
  expect(side*thickness*.25**2).toBe(80)
  for (const [index,name] of names.entries()) {
    const data = Uint8Array.from(readFileSync('public/explore-data/city-shape/'+name+'.bin')).buffer
    const cities = decodePair(data,index)
    expect(() => decodePair(data,1-index)).toThrow()
    expect(() => decodePair(data.slice(0,-3),index)).toThrow()
    expect(() => decodePair(new Uint8Array(data.byteLength+1).buffer,index)).toThrow()
    for (const [i,city] of cities.entries()) {
      const n = 2*index+i
      expect(city.max).toBe([734,442,2889,808][n])
      expect(city.min).toBe([46,-49,1480,463][n])
      for (const [k,direction] of (['north','east'] as const).entries()) {
        let peak = 0, invalid = 0
        for (let position = 0; position <= end; position++) {
          const result = band(city,direction,position)
          const avg = result.fraction.reduce((sum,b) => sum+b,0)/side
          if (Math.abs(avg-result.cover)>1e-12 || result.cover<0 || result.cover>1 ||
            result.elevation.some(h => h<city.min || h>city.max) || result.fraction.length !== 160) invalid++
          peak = Math.max(peak,result.cover)
        }
        expect(invalid).toBe(0)
        expect(densest(city,direction)).toBe(maxima[n][k])
        expect(band(city,direction,maxima[n][k]).cover).toBe(peak)
        expect(coverage(band(city,direction,middle).cover)).toBe(expected[n][k])
      }
    }
  }
})

test('city shape: load the active pair once, switch layers and compare the two directions', async ({page}) => {
  const requests:string[] = []
  page.on('request', req => {if (req.url().includes('/explore-data/city-shape/')) requests.push(req.url().split('/').pop()!)})
  const lab = await openLab(page)
  await expect(output(lab)).toHaveText(['9.5%','25.3%'])
  await expect(lab.locator('.city-water')).toHaveCount(2)
  expect([...requests].sort()).toEqual(['guangdong.bin','rivers.json'])
  const field = lab.locator('canvas').first()
  const pixels = () => field.evaluate(el => (el as HTMLCanvasElement).toDataURL())
  const both = await pixels()
  await button(lab,'只看地形').click()
  const relief = await pixels()
  expect(relief!==both).toBe(true)
  await button(lab,'只看建筑').click()
  const built = await pixels()
  expect(built!==relief && built!==both).toBe(true)
  await button(lab,'移到白云山一带').click()
  await expect(guide(lab)).toHaveValue('88')
  await expect(guide(lab)).toHaveAttribute('aria-valuetext','图心以东 3 千米')
  await expect(output(lab)).toHaveText(['5.5%','22.7%'])
  await expect(lab.locator('.city-field').first()).toBeInViewport()
  const segment = lab.locator('.city-probe')
  await expect(segment).toContainText('广州 200 米 · 0.5%')
  await button(lab,'下一千米').click()
  await expect(segment).toContainText('广州 164 米 · 0.2%')
  await button(lab,'再向南 6 千米').click()
  await expect(segment).toContainText('广州 18 米 · 38.1%')
  await button(lab,'收起').click()
  await expect(segment).toHaveCount(0)
  await button(lab,'兰州与成都').click()
  await expect(output(lab)).toHaveText(['3.5%','25.1%'])
  await button(lab,'沿图心看南北').click()
  await expect(segment).toContainText('兰州 1535 米 · 35.8%')
  await expect(segment).toContainText('成都 504 米 · 35.9%')
  await button(lab,'东西向').click()
  await expect(segment).toHaveCount(0)
  await expect(output(lab)).toHaveText(['18.3%','22.4%'])
  await button(lab,'找兰州东西向建筑覆盖率最高的一带').click()
  await expect(guide(lab)).toHaveValue('78')
  await expect(output(lab).first()).toHaveText('19.1%')
  await button(lab,'韶关与广州').click()
  await expect(output(lab)).toHaveText(['9.5%','25.3%'])
  expect([...requests].sort()).toEqual(['guangdong.bin','rivers.json','west.bin'])
})

test('city shape: linked map picks, keyboard, extremes, enlargement and data credit', async ({page},info) => {
  const lab = await openLab(page)
  const fields = lab.locator('.city-field')
  await expect(fields).toHaveCount(2)
  const profile = lab.locator('.city-profile-pick').first()
  if (info.project.use.hasTouch) await profile.tap()
  else await profile.click()
  await expect(lab.locator('.city-strip i')).toHaveCount(2)
  await profile.press('Home')
  await expect(button(lab,'上一千米')).toBeDisabled()
  await profile.press('ArrowRight')
  await expect(lab.locator('.city-probe')).toContainText('距北端 1–2 千米')
  await profile.press('End')
  await expect(button(lab,'下一千米')).toBeDisabled()
  await profile.press('Escape')
  await expect(lab.locator('.city-strip i')).toHaveCount(0)
  const first = fields.first()
  const bounds = (await first.boundingBox())!
  const position = {x:bounds.width*.3,y:bounds.height*.45}
  if (info.project.use.hasTouch) await first.tap({position})
  else await first.click({position})
  await expect.poll(async () => Math.abs(Number(await guide(lab).inputValue())-44)).toBeLessThanOrEqual(1)
  await first.press('Home')
  await expect(guide(lab)).toHaveValue('0')
  await first.press('Shift+ArrowRight')
  await expect(guide(lab)).toHaveValue('4')
  await expect(fields.last()).toHaveAttribute('aria-valuenow','4')
  await guide(lab).press('End')
  await expect(fields.first()).toHaveAttribute('aria-valuetext',/以东 19 千米/)
  await button(lab,'东西向').click()
  await expect(fields.last()).toHaveAttribute('aria-valuetext',/以南 19 千米/)
  await button(lab,'回到图心').click()
  await expect(output(lab)).toHaveText(['6.5%','31.6%'])
  await button(lab,'放大看').click()
  await expect.poll(async () => (await first.boundingBox())!.width).toBeGreaterThan(bounds.width)
  await expect(first).toBeInViewport()
  await button(lab,'并排看').click()
  await expect.poll(async () => (await first.boundingBox())!.width).toBeCloseTo(bounds.width,0)
  await lab.locator('summary').click()
  await expect(lab.locator('.city-method')).toContainText('不能用负值判定水面')
  await expect(lab.getByRole('link',{name:/下载河道数据/})).toHaveAttribute('href',/city-shape\/rivers\.json$/)
  await expect(lab.getByRole('link',{name:'在地图上看韶关附近'})).toHaveAttribute('href',/lng=113.57998&lat=24.79997/)
  await expect.poll(() => lab.evaluate(el => el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
})

test('city shape: truncated pair and missing rivers retry separately', async ({page}) => {
  await page.route('**/city-shape/guangdong.bin', r => r.fulfill({body:Buffer.from('CS01')}),{times:1})
  await page.route('**/city-shape/rivers.json', r => r.fulfill({status:503}),{times:1})
  const lab = await openLab(page)
  await button(lab,'重试城市数据').click()
  await expect(output(lab)).toHaveText(['9.5%','25.3%'])
  await expect(lab.locator('.city-water')).toHaveCount(0)
  await button(lab,'重试河道').click()
  await expect(lab.locator('.city-water')).toHaveCount(2)
  await expect(lab.getByRole('alert')).toHaveCount(0)
})

test('city shape: map return and reload keep the selected strip, a fresh article starts clean', async ({page}) => {
  const lab = await openLab(page)
  await button(lab,'兰州与成都').click()
  await button(lab,'沿图心看东西').click()
  await button(lab,'只看地形').click()
  await guide(lab).press('ArrowRight')
  await button(lab,'放大看').click()
  const check = async (value:string) => {
    await expect(lab.locator('.city-pin')).toHaveText(['兰州','成都'])
    await expect(button(lab,'东西向')).toHaveAttribute('aria-pressed','true')
    await expect(button(lab,'只看地形')).toHaveAttribute('aria-pressed','true')
    await expect(lab.locator('.city-pair')).toHaveAttribute('data-large','true')
    await expect(guide(lab)).toHaveValue(value)
    await expect(lab.locator('.city-probe')).toContainText('距西端 19–20 千米')
  }
  await check('77')
  await lab.getByRole('link',{name:'在地图上看兰州附近'}).click()
  await baseReady(page)
  await expect.poll(() => page.evaluate(() => {
    const p = window.__terraAtlas!.map.getCenter()
    return Math.abs(p.lng-103.79005)+Math.abs(p.lat-36.05797)
  })).toBeLessThan(.001)
  await page.goBack()
  await articleReady(page,topic)
  await check('77')
  await guide(lab).press('End')
  await page.reload()
  await articleReady(page,topic)
  await check('152')
  await page.goto('/topics/')
  await openLab(page)
  await expect(output(lab)).toHaveText(['9.5%','25.3%'])
  await expect(lab.locator('.city-probe')).toHaveCount(0)
  await expect(lab.locator('.city-pair')).toHaveAttribute('data-large','false')
})
