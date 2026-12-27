import {expect,test,type Locator,type Page} from '@playwright/test'

const route='/topics/beijing-water/?activity=1'
const button=(root:Locator,name:string)=>root.getByRole('button',{name,exact:true})
async function open(page:Page,section:string,url=route+'#'+section){
  await page.goto(url)
  const lab=page.locator('#'+section+' .cw-lab')
  await expect(lab).toBeVisible()
  return lab
}
async function layout(lab:Locator){
  const overflow=await lab.evaluate(root=>{
    const body=root.closest('.reading-body')!
    const rect=root.getBoundingClientRect()
    const controls=Array.from(root.querySelectorAll('button,select,.cw-line'))
    return {excess:Math.max(body.scrollWidth-body.clientWidth,root.scrollWidth-root.clientWidth),
      clipped:controls.filter(el=>{
        const r=el.getBoundingClientRect()
        return r.width<=0||r.left<rect.left||r.right>rect.right||el.matches('button,select')&&r.height<43
      }).map(el=>el.outerHTML.slice(0,120))}
  })
  expect(overflow.excess).toBeLessThanOrEqual(1)
  expect(overflow.clipped).toEqual([])
}
test('water sources and uses keep gross figures, swap equal years and use the correct denominator',async({page})=>{
  const lab=await open(page,'allocation')
  const primary=lab.getByRole('combobox',{name:'查看年份'})
  const other=lab.getByRole('combobox',{name:'对照年份'})
  const values=lab.locator('.cw-bars [role=listitem]>div>span:last-child')
  const result=lab.getByRole('status')
  await expect(values).toHaveText(['8.36','4.37','11.06','13.92','14.48','12.03','8.43','10.51'].map(v=>v+'亿立方米'))
  await expect(result).toContainText('34.2%')
  await button(lab,'按用途').click()
  await expect(values).toHaveText(['2.19','2.81','2.73','2.94','19.34','18.40','18.07','16.68'].map(v=>v+'亿立方米'))
  await button(lab,'按占比比较').click()
  await expect(values.nth(4)).toHaveText('45.7%')
  await button(lab,'追踪再生水').click()
  await expect(values).toHaveText(['100.0%','100.0%','89.8%','91.0%'])
  await expect(result).toContainText('89.8%')
  await primary.selectOption('2021')
  await expect(other).toHaveValue('2025')
  await other.selectOption('2021')
  await expect(primary).toHaveValue('2025')
  await primary.selectOption('2023')
  await expect(lab.locator('.cw-legend strong').first()).toContainText('12.77')
  await button(lab,'按水源').click()
  await expect(lab.locator('.cw-legend strong').first()).toContainText('40.69')
  await other.selectOption('2024')
  await expect(lab.locator('.cw-footnote')).toContainText('2024 年各项相加比公报总量少 0.01')
  await primary.selectOption('2022')
  await expect(lab.locator('.cw-footnote')).toHaveCount(2)
  await lab.locator('summary').click()
  await expect(lab.locator('details a')).toHaveCount(6)
  await layout(lab)
})

test('annual inflow and end stock are not interchangeable, including the first year',async({page})=>{
  const lab=await open(page,'reservoirs')
  const result=lab.getByRole('status')
  await expect(result).toContainText('多了 22.58 亿立方米')
  await expect(result).toContainText('少了 0.28 亿立方米')
  await button(lab,'官厅水库').click()
  await expect(result).toContainText('多了 17.89 亿立方米')
  await expect(result).toContainText('多了 0.20 亿立方米')
  await lab.getByRole('button',{name:/^2021 年/}).press('Enter')
  await expect(result).toContainText('3.14 亿立方米')
  await expect(result).toContainText('6.23 亿立方米')
  await expect(result).not.toContainText('比上年')
  await button(lab,'密云水库').click()
  await expect(lab.getByRole('button',{name:/^2021 年/})).toHaveAttribute('aria-pressed','true')
  await lab.getByRole('button',{name:/^2022 年/}).click()
  await expect(result).toContainText('少了 17.73 亿立方米')
  await expect(result).toContainText('少了 3.46 亿立方米')
  await page.reload()
  await expect(result).toContainText('少了 3.46 亿立方米')
  await layout(lab)
})

test('shared water comparisons are isolated from later edits, invalid years and new tabs',async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(text:string)=>document.documentElement.dataset.saved=text}}))
  const lab=await open(page,'allocation')
  await lab.locator('select').first().selectOption('2024')
  await button(lab,'追踪再生水').click()
  await button(lab,'按占比比较').click()
  await page.locator('#allocation .reading-lab-share button').click()
  const url=new URL((await page.locator('html').getAttribute('data-saved'))!)
  expect(url.hash).toBe('#allocation')
  const shared=JSON.parse(url.searchParams.get('lab')!)
  expect(shared).toEqual([1,'city-water',{'city-water':{year:2024,other:2021,view:'river',percent:true}}])
  await button(lab,'按用途').click()
  await page.reload()
  await expect(button(lab,'按用途')).toHaveAttribute('aria-pressed','true')
  const tab=await context.newPage()
  try{
    const other=await open(tab,'allocation',url.href)
    await expect(button(other,'追踪再生水')).toHaveAttribute('aria-pressed','true')
    await expect(other.locator('select').first()).toHaveValue('2024')
    shared[2]['city-water'].year=2028
    url.searchParams.set('lab',JSON.stringify(shared))
    await open(tab,'allocation',url.href)
    await expect(other.locator('select').first()).toHaveValue('2025')
    await expect(button(other,'按水源')).toHaveAttribute('aria-pressed','true')
  }finally{await tab.close()}
})

test('narrow dark layout keeps both comparisons readable and operable',async({page})=>{
  await page.emulateMedia({colorScheme:'dark'})
  await page.setViewportSize({width:320,height:668})
  for(const id of ['allocation','reservoirs']){
    const lab=await open(page,id)
    await layout(lab)
    await page.setViewportSize({width:568,height:320})
    await layout(lab)
    await page.setViewportSize({width:320,height:668})
  }
})
