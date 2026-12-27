import {expect,test,type Page} from '@playwright/test'
import {baseReady,sourceLoaded} from './map-readiness'
import {chooseTheme} from './theme-controls'
import metadata from '../public/data/language-areas-meta.json' with {type:'json'}

test.use({reducedMotion:'reduce'})
test.setTimeout(90000)

async function openLanguages(page:Page){
  await page.goto('/')
  await baseReady(page)
  await chooseTheme(page,'语言分布',false)
  return page.getByRole('combobox',{name:'语言展示方式'})
}

test('area names come from the actual polygons and a single match can be applied from the keyboard',async({page})=>{
  const requests:string[]=[]
  page.on('request',r=>requests.push(r.url()))
  const mode=await openLanguages(page)
  await mode.selectOption('points')
  await sourceLoaded(page,'languages')
  expect(requests.filter(url=>url.includes('language-areas'))).toHaveLength(0)
  await mode.selectOption('areas')
  await sourceLoaded(page,'language-areas')
  const choices=page.getByRole('combobox',{name:'区域语言筛选'})
  const names=choices.locator('option')
  await expect(choices).toBeEnabled()
  const rows=await names.evaluateAll(options=>options.map(o=>[(o as HTMLOptionElement).value,o.textContent!]))
  expect(rows.filter(([id])=>id!=='all'&&!id.startsWith('group:'))).toEqual(metadata.languages.map(l=>[l.id,l.name]))
  const input=page.getByRole('searchbox',{name:'查找区域语言'})
  await input.fill('  ＭＡＮＤ１４１５  ')
  await expect(names).toHaveCount(2)
  await expect(names.last()).toHaveText('官话')
  await input.press('Enter')
  await expect(choices).toHaveValue('mand1415')
  await expect.poll(()=>page.evaluate(()=>JSON.stringify(window.__terraAtlas!.map.getFilter('language-area-fill')))).toContain('mand1415')
  await input.fill('an-unmatched-name')
  await expect(page.getByText(/没有匹配的语言/)).toBeVisible()
  await expect(choices).toHaveValue('mand1415')
  await input.press('Escape')
  await expect(input).toHaveValue('')
  await expect(names).toHaveCount(rows.length)
  await mode.selectOption('families')
  await page.getByRole('combobox',{name:'语言语系筛选'}).selectOption('sino1245')
  await expect(choices).toHaveValue('all')
  await expect(choices.locator('option[value="nucl1643"]')).toHaveCount(0)
  await expect(choices.locator('option[value="mand1415"]')).toHaveCount(1)
  expect(requests.filter(url=>url.includes('language-areas-meta'))).toHaveLength(0)
  expect(requests.filter(url=>url.includes('language-areas.geojson'))).toHaveLength(1)
})

test('language area data can be retried without losing the typed query',async({page})=>{
  let failed=false
  await page.route('**/data/language-areas.geojson.gz',async route=>{
    if(failed)await route.continue()
    else{failed=true;await route.fulfill({status:503,body:'unavailable'})}
  })
  const mode=await openLanguages(page)
  await mode.selectOption('areas')
  const input=page.getByRole('searchbox',{name:'查找区域语言'})
  await input.fill('Japanese')
  const warning=page.locator('.map-status.error:visible').filter({hasText:'语言区域'})
  await expect(warning).toBeVisible()
  await warning.getByRole('button',{name:'重试'}).click()
  await sourceLoaded(page,'language-areas')
  await expect(input).toHaveValue('Japanese')
  await expect(page.getByRole('combobox',{name:'区域语言筛选'}).locator('option[value=nucl1643]')).toHaveText('日语')
  await expect(warning).toHaveCount(0)
})
