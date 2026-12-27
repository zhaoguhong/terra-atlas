import {expect,test,type Locator,type Page} from '@playwright/test'

const url='/topics/world-oceans/?activity=1#pacific'
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const values=(lab:Locator)=>lab.locator('.eh-values b')
const phases=(lab:Locator)=>lab.locator('.eh-phase')
const dates=(lab:Locator)=>lab.locator('.eh-values>div')
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'ONI lab errors').toEqual([]))

async function open(page:Page,state?:object){
  const link=state?url.replace('#pacific','&lab='+encodeURIComponent(JSON.stringify([1,'enso-history',{'enso-history':state}]))+'#pacific'):url
  await page.goto(link)
  const lab=page.locator('#pacific .eh-lab')
  await expect(lab).toBeVisible()
  await expect(lab.getByRole('slider')).toHaveCount(2)
  await lab.locator('.eh-reads').evaluate(el=>el.scrollIntoView({block:'center'}))
  return lab
}

async function fit(lab:Locator){
  const result=await lab.evaluate(el=>{
    const body=el.closest('.reading-body')!
    const rect=el.getBoundingClientRect()
    const controls=Array.from(el.querySelectorAll('button,select,.eh-plot,.eh-pin,.eh-mark,.eh-axis,.eh-x'))
    return {
      reading:body.scrollWidth-body.clientWidth,
      lab:el.scrollWidth-el.clientWidth,
      clipped:controls.filter(item=>{
        const r=item.getBoundingClientRect()
        return r.left<rect.left||r.right>rect.right||(item.tagName==='BUTTON'&&r.height<39)||(item.tagName==='SELECT'&&r.height<44)
      }).map(c=>[c.tagName,c.getAttribute('aria-label'),c.getBoundingClientRect().height]),
      crowded:Array.from(el.querySelectorAll('.eh-read,.eh-cell')).filter(c=>c.scrollWidth>c.clientWidth+1).map(c=>c.className),
    }
  })
  expect(result.reading).toBeLessThanOrEqual(1)
  expect(result.lab).toBeLessThanOrEqual(1)
  expect(result.clipped).toEqual([])
  expect(result.crowded).toEqual([])
}

async function pick(plot:Locator,x:number,y:number,touch:boolean){
  await plot.evaluate(el=>el.scrollIntoView({block:'center'}))
  const box=(await plot.boundingBox())!
  const position={x:box.width*x,y:box.height*y}
  if(touch)await plot.tap({position})
  else await plot.click({position})
}

async function verify(lab:Locator,y:number,k:number,a:number,b:number){
  const [h,p,q]=await lab.locator('.eh-pin,.eh-mark').evaluateAll(nodes=>nodes.map(dot=>{
    const area=dot.closest('[role=slider]')!.getBoundingClientRect()
    const box=dot.getBoundingClientRect()
    return {x:(box.left+box.width/2-area.left)/area.width,y:(box.top+box.height/2-area.top)/area.height}
  }))
  expect(h.x).toBeCloseTo((y-1950+.5)/76,3)
  expect(h.y).toBeCloseTo((k%12+.5)/12,3)
  expect(p.x).toBeCloseTo(k/23,3)
  expect(q.x).toBeCloseTo(k/23,3)
  expect(p.y).toBeCloseTo((3-a)/6,3)
  expect(q.y).toBeCloseTo((3-b)/6,3)
}

test('historical ONI: compare peaks, following summers and two sustained cold periods',async({page},info)=>{
  const lab=await open(page)
  const plot=lab.locator('.eh-overlay')
  await expect(dates(lab)).toHaveText(['1997.11 – 1998.01','2015.11 – 2016.01'])
  await expect(values(lab)).toHaveText(['+2.37℃','+2.59℃'])
  await expect(phases(lab)).toHaveText(['暖期 · 第 8 / 12 期','暖期 · 第 15 / 20 期'])
  await expect(lab.locator('.eh-comment')).toContainText('1981—2010 年和 1996—2025 年')
  await verify(lab,1997,11,2.37,2.59)
  await pick(plot,18/23,.4,!!info.project.use.hasTouch)
  await expect(values(lab)).toHaveText(['−0.63℃','−0.19℃'])
  await expect(dates(lab)).toHaveText(['1998.06 – 1998.08','2016.06 – 2016.08'])
  await expect(phases(lab)).toHaveText(['冷期 · 第 1 / 25 期','未列入冷暖期'])
  await expect(button(lab,'次年 7 月')).toHaveAttribute('aria-pressed','true')
  await verify(lab,1998,18,-.63,-.19)
  await plot.press('Home')
  await expect(button(lab,'向前比较一个月')).toBeDisabled()
  await expect(values(lab)).toHaveText(['−0.41℃','+0.73℃'])
  await plot.press('End')
  await expect(button(lab,'向后比较一个月')).toBeDisabled()
  await expect(values(lab)).toHaveText(['−1.47℃','−0.37℃'])
  await button(lab,'持续偏冷').click()
  await expect(values(lab)).toHaveText(['−1.47℃','−0.83℃'])
  await expect(phases(lab)).toHaveText(['冷期 · 第 6 / 25 期','冷期 · 第 5 / 18 期'])
  await button(lab,'一冷一暖').click()
  await expect(values(lab)).toHaveText(['−2.04℃','+2.59℃'])
  await expect(lab.locator('.eh-calc')).toContainText('相差 0.01℃')
  await expect(lab.locator('.eh-calendar button[aria-pressed=true]')).toContainText('−2.03℃')
  await lab.locator('summary').click()
  const notes=lab.locator('.eh-notes')
  await expect(notes).toContainText('只跨七个月')
  await expect(notes).toContainText('2026 年 2 月 1 日')
  await expect(notes.getByRole('link',{name:/冷暖期历史表/})).toHaveAttribute('href',/oni\/v6\/$/)
  await fit(lab)
})

test('historical ONI: linked calendar, moving window, rounding boundaries and first and last months',async({page},info)=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page)
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  const calendar=lab.locator('.eh-history')
  const data=lab.locator('.eh-cell b')
  await expect(data).toHaveText(['+2.26℃','+2.42℃','+2.36℃','+2.33℃','+1.98℃'])
  await lab.getByRole('button',{name:/查看 1998 年 1 月 对应/}).click()
  await expect(data).toHaveText(['+2.42℃','+2.36℃','+2.33℃','+1.98℃','+1.43℃'])
  await expect(values(lab)).toHaveText(['+2.22℃','+2.50℃'])
  await verify(lab,1998,12,2.22,2.50)
  await lab.getByRole('button',{name:/查看 1997 年 12 月 对应/}).click()
  await expect(values(lab)).toHaveText(['+2.37℃','+2.59℃'])
  await pick(calendar,3.5/76,2.5/12,!!info.project.use.hasTouch)
  await expect(calendar).toHaveAttribute('aria-valuetext',/1953 年 3 月/)
  await expect(values(lab).first()).toHaveText('+0.48℃')
  await expect(lab.locator('.eh-values small').first()).toHaveText('历史表 +0.5℃')
  await expect(phases(lab).first()).toContainText('暖期')
  await calendar.press('ArrowRight')
  await expect(calendar).toHaveAttribute('aria-valuetext',/1954 年 3 月/)
  await calendar.press('Home')
  await expect(values(lab).first()).toHaveText('−1.32℃')
  await expect(lab.locator('.eh-cell span').first()).toHaveText('1949.12')
  await expect(lab.locator('.eh-calendar button')).toHaveCount(2)
  await calendar.press('End')
  await expect(calendar).toHaveAttribute('aria-valuenow','912')
  await expect(values(lab).first()).toHaveText('−0.60℃')
  await expect(lab.locator('.eh-cell span').last()).toHaveText('2026.01')
  await expect(phases(lab).first()).toHaveText('未列入冷暖期')
  await fit(lab)
  await button(lab,'还原海温对照').click()
  await expect(values(lab)).toHaveText(['+2.37℃','+2.59℃'])
})

test('historical ONI: restore the two date ranges, honour a shared comparison, reject invalid periods',async({page,context})=>{
  const lab=await open(page)
  const a=lab.getByRole('combobox',{name:'选择查看年份'})
  const b=lab.getByRole('combobox',{name:'选择对照年份'})
  await b.selectOption('1997')
  await expect(a).toHaveValue('2015')
  await expect(b).toHaveValue('1997')
  await expect(values(lab)).toHaveText(['+2.59℃','+2.37℃'])
  await a.selectOption('1973')
  await button(lab,'向后比较一个月').click()
  await page.reload()
  await expect(dates(lab)).toHaveText(['1973.12 – 1974.02','1997.12 – 1998.02'])
  const other=await context.newPage()
  try{
    const shared=await open(other,{start:1998,peer:2021,step:11})
    await expect(values(shared)).toHaveText(['−1.47℃','−0.83℃'])
    await button(shared,'向后比较一个月').click()
    await other.reload()
    await expect(dates(shared)).toHaveText(['1998.12 – 1999.02','2021.12 – 2022.02'])
    await open(other,{start:2000,peer:2025,step:25})
    await expect(values(shared)).toHaveText(['+2.37℃','+2.59℃'])
  }finally{await other.close()}
  await page.reload()
  await expect(dates(lab)).toHaveText(['1973.12 – 1974.02','1997.12 – 1998.02'])
})
