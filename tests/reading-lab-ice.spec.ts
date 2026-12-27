import {expect, test, type Locator, type Page} from '@playwright/test'

const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',error=>errors.push(error.message))
})
test.afterEach(()=>expect(errors,'sea ice lab errors').toEqual([]))

async function open(page:Page,polar:boolean){
  const article=polar?'world-polar-comparison':'climate-change'
  const chapter=polar?'section-4':'module-case-arctic-region'
  await page.goto('/topics/'+article+'/#'+chapter)
  const lab=page.locator('#'+chapter+' '+(polar?'.si-polar':'.si-trend'))
  await expect(lab).toBeVisible()
  await lab.scrollIntoViewIfNeeded()
  return lab
}

async function selectAt(plot:Locator,column:number,total:number,touch:boolean){
  await plot.evaluate(element=>element.scrollIntoView({block:'center'}))
  const box=(await plot.boundingBox())!
  const position={x:box.width*(column-.5)/total,y:box.height*.65}
  if(touch)await plot.tap({position})
  else await plot.click({position})
}

async function checkSources(lab:Locator){
  await lab.locator('summary').click()
  const notes=lab.locator('.si-notes')
  await expect(notes).toContainText('15%')
  await expect(notes).toContainText('海冰面积')
  await expect(notes.getByRole('link',{name:/G02135/})).toHaveAttribute('href','https://doi.org/10.7265/a98x-0f50')
  await expect(notes.getByRole('link',{name:/IPCC/})).toHaveAttribute('href','https://www.ipcc.ch/report/ar6/wg1/chapter/chapter-4/')
  const overflow=await lab.evaluate(element=>{
    const body=element.closest('.reading-body')!
    const bounds=element.getBoundingClientRect()
    return {reading:body.scrollWidth-body.clientWidth,lab:element.scrollWidth-element.clientWidth,
      clipped:Array.from(element.querySelectorAll('button,select,.si-plot')).some(control=>{
        const box=control.getBoundingClientRect()
        return box.left<bounds.left || box.right>bounds.right || box.height<39
      })}
  })
  expect(overflow.reading).toBeLessThanOrEqual(1)
  expect(overflow.lab).toBeLessThanOrEqual(1)
  expect(overflow.clipped).toBe(false)
}

test('sea ice: compare the poles and switch between single years and calendar-month means',async({page},info)=>{
  const lab=await open(page,true)
  const plot=lab.getByRole('slider',{name:'沿两极曲线选择月份'})
  const year=lab.getByLabel('两极对照年份')
  const numbers=lab.locator('.si-pole b')
  await expect(numbers).toHaveText(['475','1,764'])
  await expect(lab.locator('.si-message')).toContainText('南极比北极多 1,289')
  await expect(plot.locator('.si-dot')).toHaveCount(24)
  await lab.getByRole('button',{name:/隔半年/}).click()
  await expect(numbers).toHaveText(['1,412','300'])
  await expect(lab.locator('.si-message')).toContainText('北极比南极多 1,112')
  await plot.press('PageUp')
  await year.selectOption('normal')
  await expect(numbers).toHaveText(['641.3','1,848.7'])
  await expect(lab.locator('.si-message')).toContainText('30 年有效记录')
  await plot.press('End')
  await page.reload()
  await expect(year).toHaveValue('normal')
  await expect(plot).toHaveAttribute('aria-valuenow','12')
  await expect(lab.locator('.si-message')).toContainText('29 年有效记录')
  await year.selectOption('1987')
  await expect(numbers).toHaveText(['缺测','缺测'])
  await expect(plot.locator('.si-dot-on')).toHaveCount(0)
  await expect(plot.locator('.si-gap')).toHaveCount(1)
  await selectAt(plot,8,12,!!info.project.use.hasTouch)
  await expect(plot).toHaveAttribute('aria-valuetext',/1987 年 8 月，北极 763/)
  await expect(plot.locator('.si-dot-on')).toHaveCount(2)
  await year.selectOption('1988')
  await plot.press('Home')
  await expect(numbers).toHaveText(['缺测','缺测'])
  await button(lab,'上一个月').click()
  await expect(plot).toHaveAttribute('aria-valuenow','12')
  await button(lab,'下一个月').click()
  await expect(plot).toHaveAttribute('aria-valuenow','1')
  await button(lab,'还原两极同月对照').click()
  await expect(numbers).toHaveText(['475','1,764'])
  await checkSources(lab)
})

test('sea ice: separate interannual changes from the trend and keep missing years blank',async({page},info)=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page,false)
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  const plot=lab.getByRole('slider',{name:'沿北极海冰记录选择年份'})
  const values=lab.locator('.si-year-value b')
  const pair=lab.locator('.si-pair')
  const rate=lab.locator('.si-rate')
  const month=lab.getByLabel('北极对照月份')
  await expect(values).toHaveText(['705','475'])
  await expect(pair).toContainText('少 230')
  await expect(rate).toContainText('47 年有效记录')
  await expect(rate).toContainText('减少 76.1')
  await expect(plot.locator('.si-bar')).toHaveCount(47)
  await expect(lab.locator('.si-key')).toContainText('9 月平均 641.3')
  const fit=await plot.locator('.si-trend-line').getAttribute('d')
  await button(lab,'2012 → 2013').click()
  await expect(values).toHaveText(['357','521'])
  await expect(pair).toContainText('多 164')
  await button(lab,'交换两年').click()
  await expect(pair).toContainText('少 164')
  await expect(plot.locator('.si-trend-line')).toHaveAttribute('d',fit!)
  await selectAt(plot,10,47,!!info.project.use.hasTouch)
  await expect(plot).toHaveAttribute('aria-valuenow','1988')
  await month.selectOption('1')
  await expect(plot.locator('.si-bar')).toHaveCount(46)
  await expect(plot.locator('.si-active-year')).toHaveCount(0)
  await expect(plot.locator('.si-gap')).toHaveText('1988 缺测')
  await expect(pair).toContainText('缺测')
  await expect(rate).toContainText('减少 40.9')
  await plot.press('PageUp')
  await expect(lab.getByLabel('北极观察年份')).toHaveValue('1998')
  await month.selectOption('12')
  await lab.getByLabel('北极对照年份').selectOption('1987')
  await expect(plot.locator('.si-compare-year')).toHaveCount(0)
  await expect(plot.locator('.si-gap')).toHaveText('1987 缺测')
  await expect(rate).toContainText('减少 44.9')
  await lab.getByLabel('北极观察年份').selectOption('2025')
  await page.reload()
  await expect(month).toHaveValue('12')
  await expect(lab.getByLabel('北极对照年份')).toHaveValue('1987')
  await expect(values).toHaveText(['缺测','1,122'])
  await button(lab,'还原北极海冰记录').click()
  await expect(values).toHaveText(['705','475'])
  await checkSources(lab)
})
