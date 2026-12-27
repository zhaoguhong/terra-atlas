import {expect,test,type Locator,type Page} from '@playwright/test'

const topic='/topics/population/?activity=1'
const section='#people-migration-section-1'
const path=topic+section
const controls=(page:Page)=>page.locator(section+' .mg-lab')
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const values=(lab:Locator)=>lab.locator('.mg-account strong,.mg-year b')
const slider=(lab:Locator,name:string)=>lab.getByRole('slider',{name:name+'人次',exact:true})
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'migration activity errors').toEqual([]))

async function open(page:Page,url=path){
  await page.goto(url)
  const lab=controls(page)
  await expect(lab).toBeVisible()
  await expect(lab.getByRole('slider')).toHaveCount(2)
  return lab
}
async function layout(lab:Locator){
  const sizes=await lab.evaluate(root=>{
    const body=root.closest('.reading-body')!
    const bounds=root.getBoundingClientRect()
    const children=Array.from(root.querySelectorAll('button,input,.mg-row,.mg-count,.mg-year span,.mg-mode'))
    const clipped=children.filter(el=>{
      const b=el.getBoundingClientRect()
      return el.scrollWidth>el.clientWidth+1||b.left<bounds.left||b.right>bounds.right||
        el.matches('button,input')&&b.height<43
    })
    return {
      overflow:Math.max(body.scrollWidth-body.clientWidth,root.scrollWidth-root.clientWidth),
      clipped:clipped.map(el=>[el.className,el.textContent]),
    }
  })
  expect(sizes.overflow).toBeLessThanOrEqual(1)
  expect(sizes.clipped).toEqual([])
}
test('migration: reconcile reported flows and both January stocks in three municipalities',async({page})=>{
  const lab=await open(page)
  const choices=[
    ['菲勒斯达尔','71','71','142 人次','0 人','0 人','1,256','0','1,256'],
    ['于伦斯旺','419','411','830 人次','+8 人','−44 人','11,017','−36','10,981'],
    ['兰达贝格','708','715','1,423 人次','−7 人','+60 人','11,742','+53','11,795'],
  ]
  for(const [name,arrivals,departures,...expected] of choices){
    await button(lab,name).click()
    await expect(button(lab,name)).toHaveAttribute('aria-pressed','true')
    await expect(slider(lab,'迁入')).toHaveValue(arrivals)
    await expect(slider(lab,'迁出')).toHaveValue(departures)
    await expect(values(lab)).toHaveText(expected)
    await expect(lab.locator('.mg-mode')).toContainText('2024 年统计')
    await layout(lab)
  }
  await lab.locator('summary').click()
  await expect(lab.locator('.mg-notes')).toContainText('统计差额')
  await expect(lab.locator('.mg-notes a').first()).toHaveAttribute('href','https://www.ssb.no/en/statbank/table/06913/')
})

test('migration: distinguish gross, net, natural and total change in hypothetical flows',async({page},info)=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page)
  await button(lab,'无人迁移').click()
  await expect(values(lab)).toHaveText(['0 人次','0 人','0 人','1,256','0','1,256'])
  await expect(lab.locator('.mg-mode')).toContainText('教学假设')
  await button(lab,'各加 50 人次').click()
  await expect(values(lab)).toHaveText(['100 人次','0 人','0 人','1,256','0','1,256'])
  await button(lab,'于伦斯旺').click()
  await button(lab,'让人口持平').click()
  await expect(values(lab)).toHaveText(['866 人次','+44 人','−44 人','11,017','0','11,017'])
  await expect(button(lab,'让人口持平')).toBeDisabled()
  await button(lab,'兰达贝格').click()
  await button(lab,'各加 50 人次').click()
  await expect(values(lab)).toHaveText(['1,523 人次','−7 人','+60 人','11,742','+53','11,795'])
  await expect(button(lab,'各加 50 人次')).toBeDisabled()
  const a=slider(lab,'迁入'),b=slider(lab,'迁出')
  await a.press('End')
  await b.press('Home')
  await expect(values(lab)).toHaveText(['800 人次','+800 人','+60 人','11,742','+860','12,602'])
  await button(lab,'让人口持平').click()
  await expect(a).toHaveValue('0')
  await expect(b).toHaveValue('60')
  await expect(values(lab).last()).toHaveText('11,742')
  await a.evaluate(el=>el.scrollIntoView({block:'center'}))
  const box=(await a.boundingBox())!
  const position={x:box.width/2,y:box.height/2}
  if(info.project.use.hasTouch)await a.tap({position})
  else await a.click({position})
  expect(Math.abs(Number(await a.inputValue())-400)).toBeLessThan(10)
  await b.press('End')
  await b.press('ArrowLeft')
  await expect(b).toHaveValue('799')
  await layout(lab)
  await button(lab,'恢复原数').click()
  await expect(values(lab).last()).toHaveText('11,795')
  await expect(button(lab,'恢复原数')).toBeDisabled()
})

test('migration: share, restore and reject impossible values without leaking a changed town',async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(text:string)=>document.documentElement.dataset.saved=text}}))
  const lab=await open(page)
  await button(lab,'于伦斯旺').click()
  await button(lab,'各加 50 人次').click()
  await page.locator(section+' .reading-lab-share button').click()
  const saved=new URL((await page.locator('html').getAttribute('data-saved'))!)
  expect(saved.hash).toBe(section)
  expect(JSON.parse(saved.searchParams.get('lab')!)).toEqual([1,'migration',{migration:{id:'4618',arrivals:469,departures:461}}])
  await slider(lab,'迁出').press('ArrowLeft')
  await page.reload()
  await expect(values(lab)).toHaveText(['929 人次','+9 人','−44 人','11,017','−35','10,982'])
  const tab=await context.newPage()
  try{
    const shared=await open(tab,saved.href)
    await expect(values(shared)).toHaveText(['930 人次','+8 人','−44 人','11,017','−36','10,981'])
    await expect(shared.locator('.mg-mode')).toContainText('教学假设')
    const bad=[1,'migration',{migration:{id:'4618',arrivals:801,departures:461}}]
    const fresh=await open(tab,topic+'&lab='+encodeURIComponent(JSON.stringify(bad))+section)
    await expect(values(fresh).first()).toHaveText('142 人次')
    await expect(fresh.locator('.mg-mode')).toContainText('2024 年统计')
  }finally{await tab.close()}
  await expect(values(lab).last()).toHaveText('10,982')
})
