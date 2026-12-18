import {expect,test} from '@playwright/test'
import {baseReady,selectedGeometry} from './map-readiness'

test('city homonyms show their positions and a bound river name still reaches its card',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  const input=page.getByRole('combobox',{name:'搜索地理对象'})
  await input.fill('Springfield')
  const options=page.getByRole('option').filter({hasText:'斯普林菲尔德'})
  await expect(options).toHaveCount(5)
  const captions=await options.locator('small').allTextContents()
  expect(new Set(captions).size).toBe(5)
  for(const label of captions)expect(label).toMatch(/\d+\.\d{2}°N \d+\.\d{2}°W/)
  await input.fill('白城')
  await expect(page.getByRole('option').first()).toContainText('Baicheng')
  await expect(page.getByRole('option').filter({hasText:'Baise'})).toHaveCount(0)
  await input.fill('百色')
  await expect(page.getByRole('option').first()).toContainText('百色')
  await input.fill('狮泉河')
  const river=page.getByRole('option').first()
  await expect(river).toContainText('印度河')
  await river.click()
  await expect(page.locator('.knowledge-panel h2')).toHaveText('印度河')
  await selectedGeometry(page)
})

test('Enter opens the chosen monthly reference even if city results arrive late',async({page})=>{
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  // Either index can fill all ten places for 昌. Let the user see and
  // select a monthly result before either background request completes.
  await page.route(/\/data\/(auxiliary-cities\.geojson|transport\/routes\.json)(\.gz)?$/,async route=>{
    await gate
    await route.continue()
  })
  try{
    await page.goto('/')
    await baseReady(page)
    const input=page.getByRole('combobox',{name:'搜索地理对象'})
    await input.fill('昌')
    const options=page.getByRole('option')
    const reference=options.filter({hasText:'南昌'}).filter({hasText:'月气候参考点'})
    await expect(reference).toHaveCount(1)
    for(let i=0;i<10&&await reference.getAttribute('aria-selected')!=='true';i++)await input.press('ArrowDown')
    await expect(reference).toHaveAttribute('aria-selected','true')
    release()
    await expect(options.filter({hasText:'城市定位点'}).first()).toBeVisible()
    await expect(reference).toHaveAttribute('aria-selected','true')
    await input.press('Enter')
    await expect(page.locator('.knowledge-panel h2')).toHaveText('南昌')
    await expect.poll(()=>page.evaluate(()=>history.state?.terraAtlasNavigation?.selection?.card.id)).toBe('climate-place-city-ne-1159151383')
  }finally{release()}
})
