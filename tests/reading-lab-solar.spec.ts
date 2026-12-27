import {expect,test,type Locator,type Page} from '@playwright/test'

const url='/topics/earth-seasons/?activity=1'
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const slider=(lab:Locator,name:string)=>lab.getByRole('slider',{name,exact:true})
const noonTimes=(lab:Locator)=>lab.locator('.slab-noon-at b')
const meanTimes=(lab:Locator)=>lab.locator('.slab-digital b')
const shadow=(lab:Locator)=>lab.locator('.slab-result strong,.slab-result b')
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'solar lab errors').toEqual([]))

async function open(page:Page,clock=false,state?:object){
  const kind=clock?'solar-clock':'noon-shadow'
  const section=clock?'module-time':'module-rotation'
  const share=state?'&lab='+encodeURIComponent(JSON.stringify([1,kind,{[kind]:state}])):''
  await page.goto(url+share+'#'+section)
  const lab=page.locator('#'+section+' .slab-lab')
  await expect(lab).toBeVisible()
  await expect(lab.getByRole('slider')).toHaveCount(clock?4:2)
  await lab.locator(clock?'.slab-two':'.slab-setup').evaluate(el=>el.scrollIntoView({block:'center'}))
  return lab
}

async function fit(lab:Locator){
  const result=await lab.evaluate(el=>{
    const body=el.closest('.reading-body')!
    const rect=el.getBoundingClientRect()
    const controls=Array.from(el.querySelectorAll('button,input,svg,.slab-scale span'))
    return {
      reading:body.scrollWidth-body.clientWidth,
      lab:el.scrollWidth-el.clientWidth,
      clipped:controls.filter(item=>{
        const r=item.getBoundingClientRect()
        return r.left<rect.left||r.right>rect.right||(item.tagName==='BUTTON'&&r.height<41)||(item.tagName==='INPUT'&&r.height<44)
      }).map(c=>[c.tagName,c.getAttribute('aria-label'),c.getBoundingClientRect().height]),
      crowded:Array.from(el.querySelectorAll('.slab-days button,.slab-watch,.slab-lat')).filter(c=>c.scrollWidth>c.clientWidth+1).map(c=>c.className),
    }
  })
  expect(result.reading).toBeLessThanOrEqual(1)
  expect(result.lab).toBeLessThanOrEqual(1)
  expect(result.clipped).toEqual([])
  expect(result.crowded).toEqual([])
}

async function pick(range:Locator,fraction:number,touch:boolean){
  await range.evaluate(el=>el.scrollIntoView({block:'center'}))
  const box=(await range.boundingBox())!
  const position={x:box.width*fraction,y:box.height/2}
  if(touch)await range.tap({position})
  else await range.click({position})
}

async function checkDrawing(lab:Locator,metres:number){
  const [rod,shadow]=await lab.locator('.slab-rod,.slab-shadow').evaluateAll(nodes=>nodes.map(n=>(n as SVGPathElement).getTotalLength()))
  expect(shadow/rod).toBeCloseTo(Math.abs(metres),3)
  const x=Number(await lab.locator('.slab-sun').getAttribute('cx'))
  const tip=Number(await lab.locator('.slab-tip').last().getAttribute('cx'))
  expect(tip).toBeCloseTo(250+80*metres,2)
  expect((tip-250)*(x-250)).toBeLessThanOrEqual(0)
}

test('solar noon: the shadow crosses the rod at the Tropic of Cancer; compare both hemispheres',async({page},info)=>{
  const lab=await open(page)
  await expect(shadow(lab)).toHaveText(['影朝北','29.5 厘米'])
  await expect(lab.getByRole('img')).toHaveAttribute('aria-label',/73.54°/)
  await checkDrawing(lab,.295454)
  await button(lab,'海口').click()
  await expect(shadow(lab)).toHaveText(['影朝南','6.0 厘米'])
  await checkDrawing(lab,-.059586)
  await button(lab,'北回归线').click()
  await expect(shadow(lab)).toHaveText(['直射','0 米'])
  await checkDrawing(lab,0)
  const lat=slider(lab,'直杆所在纬度')
  await lat.press('ArrowRight')
  await expect(shadow(lab)).toHaveText(['影朝北','不足 1 毫米'])
  await lat.press('ArrowLeft')
  await lat.press('ArrowLeft')
  await expect(shadow(lab)).toHaveText(['影朝南','不足 1 毫米'])
  await button(lab,'墨尔本').click()
  await expect(shadow(lab)).toHaveText(['影朝南','1.82 米'])
  await lab.getByRole('button',{name:/^冬至/}).click()
  await expect(shadow(lab)).toHaveText(['影朝南','25.6 厘米'])
  await button(lab,'换到北半球').click()
  await expect(shadow(lab)).toHaveText(['影朝北','1.82 米'])
  await button(lab,'北京').click()
  await checkDrawing(lab,1.991742)
  await pick(lat,.2,!!info.project.use.hasTouch)
  await expect(lat).toHaveAttribute('aria-valuetext',/^南纬/)
  await button(lab,'赤道').click()
  await lab.getByRole('button',{name:/^秋分/}).click()
  await expect(shadow(lab)).toHaveText(['直射','0 米'])
  await expect(slider(lab,'选择日期')).toHaveAttribute('aria-valuetext','世界时 9 月 22 日')
  await fit(lab)
})

test('solar noon: grazing sunlight, extremely long shadows and the polar night are distinct',async({page})=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page)
  await button(lab,'北极圈').click()
  await lab.getByRole('button',{name:/^冬至/}).click()
  await expect(shadow(lab)).toHaveText(['贴地平线','无有限影长'])
  const lat=slider(lab,'直杆所在纬度')
  await lat.press('ArrowLeft')
  await expect(shadow(lab)).toHaveText(['影朝北','至少 1 千米'])
  await expect(lab.locator('.slab-over')).toHaveCount(1)
  await expect(lab.locator('.slab-caption').first()).toContainText('影尖在图外')
  await lat.press('ArrowRight')
  await lat.press('ArrowRight')
  await expect(shadow(lab)).toHaveText(['极夜','无阳光'])
  await expect(lab.locator('.slab-shadow,.slab-sun,.slab-light')).toHaveCount(0)
  await page.reload()
  await expect(shadow(lab)).toHaveText(['极夜','无阳光'])
  await button(lab,'换到南半球').click()
  await expect(shadow(lab).first()).toHaveText('影朝南')
  await slider(lab,'选择日期').press('End')
  await expect(button(lab,'后一天')).toBeDisabled()
  await slider(lab,'选择日期').press('Home')
  await expect(button(lab,'前一天')).toBeDisabled()
  await lab.locator('summary').click()
  await expect(lab.locator('.slab-notes')).toContainText('大气折射')
  await fit(lab)
})

test('solar clocks: compare reference meridians and USNO noon times across dates and midnight',async({page},info)=>{
  const lab=await open(page,true)
  await expect(meanTimes(lab)).toHaveText(['12:00:41','11:06:12'])
  await expect(noonTimes(lab)).toHaveText(['12:14','13:08'])
  await expect(lab.locator('.slab-gap b')).toHaveText('54 分 29 秒')
  await lab.locator('.slab-noon-at').first().click()
  await expect(meanTimes(lab)).toHaveText(['12:14:41','11:20:12'])
  await button(lab,'11 月 3 日').click()
  await expect(noonTimes(lab)).toHaveText(['11:43','12:37'])
  await expect(meanTimes(lab)).toHaveText(['12:14:41','11:20:12'])
  await button(lab,'北京与乌鲁木齐').click()
  await expect(noonTimes(lab).last()).toHaveText('13:53')
  await button(lab,'杭州与重庆').click()
  await button(lab,'4 月 15 日').click()
  await expect(noonTimes(lab).last()).toHaveText('12:54')
  await button(lab,'相隔 15°').click()
  await button(lab,'北京时间调到零点').click()
  await expect(meanTimes(lab)).toHaveText(['00:00:00','23:00:00'])
  await expect(lab.locator('.slab-digital span:last-child')).toHaveText(['当天','前一天'])
  await expect(lab.locator('.slab-gap b')).toHaveText('1 小时')
  await slider(lab,'甲地经度').press('End')
  await slider(lab,'乙地经度').press('End')
  await expect(lab.locator('.slab-gap')).toContainText('同一条经线')
  await slider(lab,'北京时间').press('End')
  await expect(meanTimes(lab)).toHaveText(['01:19:00','01:19:00'])
  await expect(lab.locator('.slab-digital span:last-child')).toHaveText(['后一天','后一天'])
  await pick(slider(lab,'乙地经度'),.3,!!info.project.use.hasTouch)
  await expect(lab.locator('.slab-digital span:last-child')).toHaveText(['后一天','当天'])
  await lab.locator('summary').click()
  await expect(lab.locator('.slab-notes')).toContainText('均时差')
  await fit(lab)
})

test('solar labs: resume each clock independently of fresh and invalid shared views',async({page,context})=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page,true,{a:12000,b:10500,day:42,minute:0})
  await expect(meanTimes(lab)).toHaveText(['00:00:00','23:00:00'])
  await button(lab,'杭州与重庆').click()
  await button(lab,'11 月 3 日').click()
  await page.reload()
  await expect(meanTimes(lab)).toHaveText(['00:00:41','23:06:12'])
  await expect(noonTimes(lab)).toHaveText(['11:43','12:37'])
  const other=await context.newPage()
  try{
    const invalid=await open(other,true,{a:14001,b:10500,day:42,minute:0})
    await expect(meanTimes(invalid)).toHaveText(['12:00:41','11:06:12'])
    const fresh=await open(other,false,{lat:2344,day:172})
    await expect(shadow(fresh)).toHaveText(['直射','0 米'])
  }finally{await other.close()}
  await expect(meanTimes(lab)).toHaveText(['00:00:41','23:06:12'])
  await fit(lab)
})
