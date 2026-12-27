import {test,expect} from '@playwright/test'
import climate from '../public/data/learning-climate.json' with {type:'json'}
import indicators from '../public/data/learning-country-indicators.json' with {type:'json'}

test('monthly comparisons match the climate cells and support keyboard and touch',async({page})=>{
  for(const [topic,pair,id] of [
    ['drylands','锡林郭勒与河套','xilingol-pasture'],
    ['china-regions','武汉与拉萨','wuhan'],
    ['climate','罗马与上海','rome'],
  ]){
    await page.goto('./topics/'+topic+'/')
    const chart=page.locator('.cr-comparison')
    await chart.getByRole('button',{name:pair}).click()
    const point=climate.places.find(p=>p.id==='climate-place-'+id)!
    const annual=Math.round(point.precipitation.reduce((n,v)=>n+v))
    await expect(chart.getByRole('table')).toContainText(annual+' mm')
    if(topic==='drylands'){
      const summer=Math.round(point.precipitation.slice(5,8).reduce((n,v)=>n+v))
      await expect(chart.locator('.cr-insight')).toContainText('年降水约 '+annual+' 毫米，其中 6 至 8 月约 '+summer+' 毫米')
    }
    const slider=chart.getByRole('slider',{name:'对照月份'})
    await slider.press('End')
    await expect(chart.locator('.cr-month-readout')).toContainText(point.temperature[11].toFixed(1)+' °C / '+point.precipitation[11].toFixed(1)+' mm')
    await chart.locator('.cr-month-hit').first().click()
    await expect(slider).toHaveValue('1')
    await expect(chart.locator('.cr-month-readout')).toContainText(point.temperature[0].toFixed(1)+' °C / '+point.precipitation[0].toFixed(1)+' mm')
    expect(await chart.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  }
})

test('population comparison respects WDI units and preserves true small proportions',async({page})=>{
  await page.goto('./topics/population/')
  const groups=page.locator('.ta-pop-group')
  await expect(groups.first()).toContainText('中国大陆')
  await page.getByRole('button',{name:'日本与尼日利亚'}).click()
  const country=(iso:string)=>indicators.countries.find(c=>c.iso3===iso)!
  const nga=country('NGA'),jpn=country('JPN')
  await expect(groups.last()).toContainText(nga.urbanPercent.toFixed(1)+'%')
  await expect(page.locator('.cr-insight')).toContainText((jpn.urbanPercent-nga.urbanPercent).toFixed(1)+' 个百分点')
  await page.getByRole('combobox',{name:'选择国家或地区 A'}).selectOption('country-chn')
  await page.getByRole('combobox',{name:'选择国家或地区 B'}).selectOption('country-tuv')
  await expect(groups.first()).toContainText(country('TUV').population.toLocaleString('zh-CN')+' 人')
  const width=await groups.first().locator('.ta-fill-b').evaluate(el=>parseFloat((el as HTMLElement).style.width))
  expect(width).toBeCloseTo(country('TUV').population/country('CHN').population*100,7)
})

test('a blocked optional experiment leaves the article readable and recovers on reload',async({page})=>{
  const bundle=/\/(?:assets\/TopicClimateCompare-[^/]+\.js|src\/components\/TopicClimateCompare\.tsx)(?:\?.*)?$/
  await page.route(bundle,route=>route.abort())
  await page.goto('./topics/drylands/')
  const error=page.getByRole('alert').filter({hasText:'互动实验'})
  await expect(error).toBeVisible()
  await expect(page.locator('.reading-title h1')).toBeVisible()
  await expect(page.getByRole('button',{name:'收藏专题',exact:true})).toBeEnabled()
  await page.unroute(bundle)
  await error.getByRole('button',{name:'刷新页面'}).click()
  await expect(page.locator('.cr-comparison .cr-month-control')).toBeVisible()
})

test('climate selectors cover real classification cells and disclose coastal substitutions',async({page})=>{
  await page.goto('./topics/climate/')
  const widget=page.locator('.cr-comparison')
  const a=widget.getByRole('combobox',{name:'地点 A',exact:true})
  const b=widget.getByRole('combobox',{name:'地点 B',exact:true})
  await expect(a.locator('optgroup')).toHaveCount(28)
  // Both selectors include the two grassland and irrigation case studies
  // in addition to the climate reference cities and research stations.
  const sites=climate.places.filter(p=>!p.referenceCardId).map(p=>p.id.slice('climate-place-'.length))
  const cases=['hetao-irrigation','xilingol-pasture']
  const values=()=>a.locator('option').evaluateAll(options=>options.map(o=>o.getAttribute('value')).sort())
  await expect(a.locator('option')).toHaveCount(234)
  expect(await values()).toEqual([...sites,...cases].sort())
  await expect(a.locator('optgroup[label^="EF"]')).toContainText('东方站')
  await expect(a.locator('optgroup[label^="Dfd"]')).toContainText('奥伊米亚康')
  const polar=climate.places.find(p=>p.name==='东方站')!
  await a.selectOption(polar.id.slice('climate-place-'.length))
  await b.selectOption('lima')
  await expect(widget.locator('.cr-month-readout')).toContainText(polar.temperature[6].toFixed(1)+' °C')
  await expect(widget.locator('.cr-footnote')).toContainText('利马所在格网缺测')
  await b.selectOption('city-ne-1159150965')
  await expect(widget.locator('.cr-footnote')).not.toContainText('格网缺测')
  await expect(widget.getByRole('table')).toContainText('阿斯塔纳')
  expect(await widget.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  await page.goto('./topics/china-regions/')
  const domestic=climate.places.filter(p=>p.inChina&&!p.referenceCardId).map(p=>p.id.slice('climate-place-'.length))
  await expect(a.locator('option')).toHaveCount(38)
  expect(await values()).toEqual([...domestic,...cases].sort())
  await expect(a.locator('option[value="city-ne-1159151381"]')).toContainText('天津')
  await expect(a.locator('option[value="city-ne-1159130275"]')).toContainText('根河')
})
