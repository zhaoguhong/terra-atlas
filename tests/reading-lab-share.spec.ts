import {expect,test,type Page} from '@playwright/test'
import {articleReady} from './map-readiness'

const section='earth-map-reading-section-3'
const entry='/topics/earth-map-reading/?activity=1#'+section
const lab=(page:Page)=>page.locator('.app #'+section+' .ct-lab')
test.use({reducedMotion:'reduce'})

test('a copied experiment reproduces one Fuji profile in a new tab, which can then move independently',async({page,context})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:undefined})
    sessionStorage.setItem('unrelated-note','private-text')
  })
  await page.goto(entry)
  await articleReady(page,'earth-map-reading')
  await lab(page).getByRole('button',{name:'山顶火口'}).click()
  await lab(page).getByRole('button',{name:'火口内'}).click()
  const slider=lab(page).getByRole('slider',{name:'沿剖面选点'})
  await slider.press('ArrowRight')
  const expected=await lab(page).locator('.ct-readout b').innerText()
  const share=page.locator('.app #'+section+' .reading-lab-share button')
  await share.click()
  const box=page.getByRole('dialog',{name:'分享这次实验'})
  const href=await box.locator('input').inputValue()
  const link=new URL(href)
  expect(link.hash).toBe('#'+section)
  expect(link.searchParams.get('activity')).toBe('1')
  expect(Object.keys(JSON.parse(link.searchParams.get('lab')!)[2])).toEqual(['contours'])
  expect(href).not.toContain('private-text')
  await page.keyboard.press('Escape')
  await expect(share).toBeFocused()
  const other=await context.newPage()
  await other.goto(href)
  await expect(lab(other)).toBeInViewport()
  await expect(lab(other).locator('.ct-readout b')).toHaveText(expected)
  await lab(other).getByRole('button',{name:'西坡沟谷'}).click()
  await other.reload()
  await expect(lab(other).getByRole('button',{name:'西坡沟谷'})).toHaveAttribute('aria-pressed','true')
  await other.close()
  await expect(lab(page).locator('.ct-readout b')).toHaveText(expected)
})

test('province climate links include the selected pair and month but omit unrelated URL parameters',async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async(value:string)=>{document.documentElement.dataset.copied=value},
  }}))
  await page.goto('/topics/china-provinces/?activity=1&other=private-text#section-2')
  const climate=page.locator('.app .cr-comparison')
  await climate.getByRole('button',{name:'武汉与拉萨'}).click()
  await climate.getByRole('slider').press('End')
  await page.locator('.app #section-2 .reading-lab-share button').click()
  await expect(page.locator('html')).toHaveAttribute('data-copied',/lab=/)
  const href=(await page.locator('html').getAttribute('data-copied'))!
  expect(href).not.toContain('private-text')
  const other=await context.newPage()
  await other.goto(href)
  const view=other.locator('.app .cr-comparison')
  await expect(view.getByRole('combobox',{name:'地点 A'})).toHaveValue('wuhan')
  await expect(view.getByRole('combobox',{name:'地点 B'})).toHaveValue('lhasa')
  await expect(view.getByRole('slider')).toHaveValue('12')
  await other.close()
})

test('paper scale links expand the controls, reject invalid values and retain later work across a reload',async({page})=>{
  const target='/topics/earth-map-reading/?activity=1&lab='
  const settings=JSON.stringify([1,'map-scale',{'paper-scale':1000000,'paper-distance':999,'show-map-scale':false}])
  await page.goto(target+encodeURIComponent(settings)+'#earth-map-reading-section-2')
  const details=page.locator('.app .reading-lab-disclosure')
  const scale=details.getByRole('combobox',{name:'纸图比例尺'})
  await expect(scale).toHaveValue('1000000')
  await expect(scale).toBeVisible()
  await expect(details.getByTestId('scale-result')).toHaveText('对应实地 40 千米')
  await scale.selectOption('100000')
  await details.getByRole('slider').press('End')
  await page.reload()
  await expect(details.getByTestId('scale-result')).toHaveText('对应实地 10 千米')
  await page.goto(target+encodeURIComponent('[1,"map-scale",{"__proto__":true,"paper-scale":10000}]')+'#earth-map-reading-section-2')
  await expect(scale).toHaveValue('50000')
})

test('an unrecognized nested field in a link is never forwarded to someone else',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async(value:string)=>{document.documentElement.dataset.copied=value},
  }}))
  const raw=JSON.stringify([1,'contours',{contours:{scene:0,cut:2,point:2,note:'ignore-me'}}])
  await page.goto(entry.replace('#','&lab='+encodeURIComponent(raw)+'#'))
  await lab(page).getByRole('slider',{name:'沿剖面选点'}).press('End')
  await page.locator('.app #'+section+' .reading-lab-share button').click()
  await expect(page.locator('html')).toHaveAttribute('data-copied',/lab=/)
  const href=new URL((await page.locator('html').getAttribute('data-copied'))!)
  const values=JSON.parse(href.searchParams.get('lab')!)[2]
  expect(Object.keys(values.contours).sort()).toEqual(['cut','point','scene'])
  expect(href.href).not.toContain('ignore-me')
})
