import {test,expect} from '@playwright/test'
import views from '../data/reading/explore/climate-views.json' with {type:'json'}
import climate from '../public/data/learning-climate.json' with {type:'json'}

test('each climate example opens the locations and season discussed in its chapter', async({page})=>{
  for(const [view,id,chapter] of [
    [views.forests,'world-ecosystems','world-ecosystems-module-forests'],
    [views.altitude,'world-terrain','world-high-peaks-section-3'],
    [views.regional,'world-regional-comparison','world-regional-comparison-section-2'],
    [views.provinces,'china-provinces','section-2'],
  ] as const){
    await page.goto('/topics/'+id+'/?activity=1#'+chapter)
    const lab=page.getByRole('region',{name:'两地月气候对比'})
    await expect(lab.getByRole('heading')).toHaveText(view.heading)
    const slider=lab.getByRole('slider')
    await expect(slider).toHaveValue(String(view.month))
    const metric=lab.getByRole('table')
    if(view===views.forests){
      await expect(metric).toContainText('12 个月')
      await expect(metric).toContainText('3 个月')
      await expect(metric).toContainText('109.4 mm')
    }
    for(const [i,pair] of view.pairs.entries()){
      if(i)await lab.getByRole('button',{name:pair.title}).click()
      await expect(lab.getByRole('combobox',{name:'地点 A'})).toHaveValue(pair.a)
      await expect(lab.getByRole('combobox',{name:'地点 B'})).toHaveValue(pair.b)
      await expect(lab.locator('.cr-insight')).toHaveText(pair.note)
    }
    expect(await lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  }
})

test('look up any listed place by name, jump to the widest gap and compare the monthly readings by keyboard',async({page})=>{
  await page.goto('/topics/world-regional-comparison/?activity=1#world-regional-comparison-section-2')
  const lab=page.locator('.cr-comparison')
  await lab.locator('summary').click()
  const input=lab.getByRole('searchbox')
  await input.fill('并不存在的地名')
  await expect(lab.getByRole('status')).toContainText('没有匹配')
  await input.fill('利马')
  await lab.getByRole('button',{name:'将利马设为地点 A',exact:true}).click()
  await expect(input).toBeHidden()
  await expect(lab.locator('summary')).toBeFocused()
  await expect(lab.locator('.cr-footnote')).toContainText('利马所在格网缺测')
  const [a,b]=['lima','harbin'].map(id=>climate.places.find(p=>p.id==='climate-place-'+id)!)
  const slider=lab.getByRole('slider')
  for(const key of ['temperature','precipitation'] as const){
    const gap=a[key].map((value,i)=>Math.abs(value-b[key][i]))
    await lab.getByRole('button',{name:key==='temperature'?/温差最大/:/降水差最大/}).click()
    await expect(slider).toHaveValue(String(gap.indexOf(Math.max(...gap))+1))
  }
  await slider.press('Home')
  await expect(slider).toHaveValue('1')
  await lab.locator('summary').click()
  await input.fill('lima')
  await lab.getByRole('button',{name:'将利马设为地点 B'}).click()
  await expect(lab.getByRole('status')).toContainText('两边都选了利马')
  await expect(lab.locator('.cr-jumps')).toHaveCount(0)
})
