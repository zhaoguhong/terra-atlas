import {expect,test} from '@playwright/test'
import {articleReady} from './map-readiness'
test.use({reducedMotion:'reduce'})
test.beforeEach(async({page},info)=>{
  if(info.project.name==='mobile')await page.setViewportSize({width:320,height:680})
  if(info.project.name==='mobile-landscape')await page.setViewportSize({width:568,height:320})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(url:string)=>document.documentElement.dataset.areaLink=url}}))
})
const path='/topics/china-provinces/?activity=1#section-1'

test('province areas: identical scales in both layouts, custom choices persist in a shared page',async({page,context})=>{
  await page.goto(path)
  await articleReady(page,'china-provinces')
  const lab=page.locator('.ps-lab')
  await expect(lab).toBeInViewport()
  await expect(lab.locator('.ps-values')).toContainText('48.5 万平方千米')
  await expect(lab.getByRole('combobox').first().locator('option')).toHaveCount(34)
  const paths=lab.locator('.ps-canvas svg path')
  await expect(paths).toHaveCount(2)
  await lab.getByRole('button',{name:'浙江与冰岛'}).click()
  await expect(lab.locator('.ps-values')).toContainText('浙江省')
  const pathData=()=>paths.evaluateAll(els=>els.map(e=>e.getAttribute('d')))
  const original=await pathData()
  expect(original.every(p=>p?.startsWith('M'))).toBe(true)
  const apart=lab.getByRole('button',{name:'并排'})
  await apart.press('Enter')
  await expect(apart).toHaveAttribute('aria-pressed','true')
  expect(await pathData()).toEqual(original)
  expect(await paths.evaluateAll(els=>els[1].getBoundingClientRect().right<els[0].getBoundingClientRect().left)).toBe(true)
  await lab.getByRole('combobox').first().selectOption('15')
  await lab.getByRole('combobox').last().selectOption('grl')
  await expect(lab.locator('.ps-values')).toContainText('内蒙古自治区')
  await expect(lab.locator('.ps-values')).toContainText('格陵兰')
  expect(await lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2)
  await page.locator('#section-1 .reading-lab-share button').click()
  const url=await page.locator('html').getAttribute('data-area-link')
  expect(url).toContain('activity=1&lab=')
  await page.reload()
  await expect(apart).toHaveAttribute('aria-pressed','true')
  await expect(lab.getByRole('combobox').last()).toHaveValue('grl')
  const other=await context.newPage()
  try{
    await other.goto(url!)
    const pair=other.locator('.ps-lab')
    await expect(pair.getByRole('combobox').first()).toHaveValue('15')
    await expect(pair.getByRole('combobox').last()).toHaveValue('grl')
    await expect(pair.getByRole('button',{name:'并排'})).toHaveAttribute('aria-pressed','true')
  }finally{await other.close()}
})

test('province areas: retry one missing layer while retaining the selected pair',async({page})=>{
  await page.route('**/data/countries.geojson{,.gz}',r=>r.abort(),{times:1})
  await page.goto(path)
  const lab=page.locator('.ps-lab')
  await expect(lab.getByRole('alert')).toContainText('世界轮廓')
  await lab.getByRole('button',{name:'新疆与伊朗'}).click()
  await lab.getByRole('button',{name:'重新加载轮廓'}).click()
  await expect(lab.locator('.ps-values')).toContainText('新疆维吾尔自治区')
  await expect(lab.locator('.ps-values')).toContainText('伊朗')
})

test('province layers wait for the comparison to enter the viewport',async({page})=>{
  const downloads:string[]=[]
  page.on('request',request=>{
    if(request.url().includes('learning-provinces.geojson'))downloads.push(request.url())
  })
  await page.goto('/topics/china-provinces/')
  await articleReady(page,'china-provinces')
  const anchor=page.locator('.app #section-1 .activity-anchor')
  await expect(anchor).not.toBeInViewport()
  await expect(anchor.locator('.reading-lab-start')).toBeVisible()
  expect(downloads).toEqual([])
  await anchor.scrollIntoViewIfNeeded()
  await expect(anchor.locator('.ps-values')).toContainText('48.5 万平方千米')
  expect(downloads).toHaveLength(1)
})
