import {test,expect,type Page} from '@playwright/test'
import series from '../public/data/learning-climate.json' with {type:'json'}

const section='map-climate-module-module-1'
const route='/topics/climate/?activity=1#'+section
const lab=(page:Page)=>page.locator('.kg-lab')
const cells=(page:Page)=>lab(page).locator('.kg-results strong')
const select=(page:Page)=>lab(page).getByRole('combobox')
const rain=(page:Page)=>lab(page).getByRole('slider',{name:'各月降水调至'})
async function open(page:Page,url=route){
  await page.goto(url)
  await expect(select(page)).toBeAttached()
}

test('an official climate class survives hypothetical changes and a reset returns to the same monthly series',async({page})=>{
  await open(page)
  await expect(lab(page).getByRole('heading').first()).toBeInViewport()
  await expect(cells(page)).toHaveText(['Dwa','Dwa'])
  await expect(select(page).locator('option')).toHaveCount(series.places.length)
  await expect(lab(page).locator('.kg-gates')).toContainText('556.8 mm')
  await rain(page).press('Home')
  await expect(cells(page)).toHaveText(['Dwa','BWk'])
  await rain(page).press('ArrowRight')
  await expect(rain(page)).toHaveValue('1')
  await expect(lab(page).locator('.kg-results')).toContainText('假设情景')
  await lab(page).getByRole('button',{name:'还原'}).click()
  await expect(cells(page)).toHaveText(['Dwa','Dwa'])
  await lab(page).getByRole('button',{name:'乌鲁木齐'}).click()
  await expect(cells(page)).toHaveText(['BSk','Dfb'])
  await expect(lab(page).locator('.kg-note')).toContainText('先平均')
  await select(page).selectOption('tibetan-plateau')
  await expect(cells(page)).toHaveText(['ET','ET'])
  await lab(page).getByRole('slider',{name:'各月气温变化'}).press('Home')
  await expect(cells(page)).toHaveText(['ET','EF'])
  await select(page).selectOption('rome')
  await expect(cells(page)).toHaveText(['Csa','Csa'])
  await expect(rain(page)).toHaveValue('100')
  await expect(page.locator('.atlas-map canvas')).toHaveCount(0)
})

test('the classification link carries only the chosen site and controls, including when reopened in another tab',async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(url:string)=>document.documentElement.dataset.trial=url}}))
  await open(page)
  await select(page).selectOption('singapore')
  await rain(page).press('Home')
  await expect(cells(page)).toHaveText(['Af','BWh'])
  await page.locator('#'+section+' .reading-lab-share button').click()
  const url=new URL((await page.locator('html').getAttribute('data-trial'))!)
  const data=JSON.parse(url.searchParams.get('lab')!)
  expect(data).toEqual([1,'climate-class',{classify:{place:'singapore',shift:0,rain:0}}])
  await rain(page).press('End')
  await page.reload()
  await expect(rain(page)).toHaveValue('200')
  const other=await context.newPage()
  try{
    await open(other,url.href)
    await expect(cells(other)).toHaveText(['Af','BWh'])
    data[2].classify.rain=-1
    url.searchParams.set('lab',JSON.stringify(data))
    await open(other,url.href)
    await expect(select(other)).toHaveValue('harbin')
    await expect(rain(other)).toHaveValue('100')
  }finally{await other.close()}
})

test('the source and controls fit a narrow dark screen, with an explicit fallback for nearby cells',async({page})=>{
  await page.setViewportSize({width:320,height:668})
  await page.emulateMedia({colorScheme:'dark'})
  await open(page)
  await select(page).selectOption('lima')
  await lab(page).locator('summary').click()
  await expect(lab(page).locator('details')).toContainText('陆地格网')
  await expect(lab(page).locator('details a')).toHaveCount(3)
  await select(page).selectOption('kenya')
  expect(await lab(page).evaluate(el=>{
    const body=el.closest('.reading-body')!
    return [body.scrollWidth-body.clientWidth,el.scrollWidth-el.clientWidth,
      [...el.querySelectorAll('button,select,input,summary')].filter(c=>c.getBoundingClientRect().height<43).length]
  })).toEqual([0,0,0])
})
