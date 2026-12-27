import {expect,test,type Locator,type Page} from '@playwright/test'

const url='/topics/weather-systems/?activity=1#section-5'
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const values=(lab:Locator)=>lab.locator('.cy-values b')
const clock=(lab:Locator)=>lab.locator('.cy-controls time')
const plots=(lab:Locator)=>[lab.locator('.cy-map'),lab.locator('.cy-time')]
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'cyclone history errors').toEqual([]))

async function open(page:Page){
  await page.goto(url)
  const lab=page.locator('#section-5 .cy-lab')
  await expect(lab).toBeVisible()
  await expect(lab.getByRole('slider')).toHaveCount(2)
  await lab.locator('.cy-layout').evaluate(el=>el.scrollIntoView({block:'center'}))
  return lab
}

async function fit(lab:Locator){
  const result=await lab.evaluate(el=>{
    const body=el.closest('.reading-body')!
    const rect=el.getBoundingClientRect()
    const controls=Array.from(el.querySelectorAll('button,.cy-plot,.cy-here,.cy-tick,.cy-point'))
    return {
      reading:body.scrollWidth-body.clientWidth,
      lab:el.scrollWidth-el.clientWidth,
      clipped:controls.some(item=>{
        const box=item.getBoundingClientRect()
        return box.left<rect.left || box.right>rect.right || (item.tagName==='BUTTON'&&box.height<39)
      }),
      collisions:[...el.querySelectorAll('.cy-tick')].some(item=>item.getBoundingClientRect().height>23),
    }
  })
  expect(result.reading).toBeLessThanOrEqual(1)
  expect(result.lab).toBeLessThanOrEqual(1)
  expect(result.clipped||result.collisions).toBe(false)
}

async function pick(plot:Locator,x:number,y:number,touch:boolean){
  await plot.evaluate(el=>el.scrollIntoView({block:'center'}))
  const box=(await plot.boundingBox())!
  const position={x:box.width*x,y:box.height*y}
  if(touch)await plot.tap({position})
  else await plot.click({position})
}

async function verify(lab:Locator,lon:number,lat:number,elapsed:number){
  const [map,time]=await lab.getByRole('slider').evaluateAll(plots=>plots.map((plot,i)=>{
    const rect=plot.getBoundingClientRect()
    const dot=plot.querySelector(i?'.cy-point.cy-wind':'.cy-here')!.getBoundingClientRect()
    return {x:(dot.left+dot.width/2-rect.left)/rect.width,y:(dot.top+dot.height/2-rect.top)/rect.height}
  }))
  expect(map.x).toBeCloseTo((100+lon)/90,3)
  expect(map.y).toBeCloseTo((55-lat)/50,3)
  expect(time.x).toBeCloseTo(elapsed/336,3)
}

test('cyclone history: wind, centre travel, 5 h and 1 h landfall intervals use the real observation times',async({page},info)=>{
  const lab=await open(page)
  const [map,time]=plots(lab)
  await expect(clock(lab)).toHaveAttribute('datetime','2003-09-11T18:00:00Z')
  await expect(values(lab)).toHaveText(['269','14','915'])
  await expect(lab.locator('.cy-phase')).toContainText('五级飓风')
  await expect(lab.locator('.cy-travel')).toContainText('84 千米')
  await verify(lab,-54.8,21.5,138)
  await button(lab,'登陆美国').click()
  await expect(clock(lab)).toContainText('9 月 18 日 17:00 UTC')
  await expect(lab.locator('.cy-phase')).toContainText('二级飓风 · 登陆')
  await expect(lab.locator('.cy-travel')).toHaveText('相隔 5 小时，两次中心位置相距约 162 千米。')
  await expect(values(lab)).toHaveText(['167','32','957'])
  await verify(lab,-76.2,34.9,305)
  await button(lab,'下一条记录').click()
  await expect(lab.locator('.cy-travel')).toHaveText('相隔 1 小时，两次中心位置相距约 29 千米。')
  await expect(values(lab)).toHaveText(['157','29','958'])
  await expect(lab.locator('.cy-reading-note')).toContainText('988 百帕')
  await verify(lab,-76.4,35.1,306)
  await map.press('ArrowLeft')
  await expect(clock(lab)).toContainText('17:00 UTC')
  await time.press('Home')
  await expect(button(lab,'上一条记录')).toBeDisabled()
  await expect(lab.locator('.cy-phase')).toContainText('热带低压')
  await expect(values(lab)).toHaveText(['56','—','1009'])
  await expect(lab.locator('.cy-reading-note')).toContainText('948 百帕')
  await expect(time.locator('.cy-point.cy-speed')).toHaveCount(0)
  await map.press('ArrowRight')
  await expect(lab.locator('.cy-phase')).toContainText('热带风暴')
  await pick(map,(100-81)/90,(55-48)/50,!!info.project.use.hasTouch)
  await expect(button(lab,'下一条记录')).toBeDisabled()
  await expect(values(lab)).toHaveText(['46','76','1000'])
  await expect(lab.locator('.cy-reading-note')).toContainText('并入')
  await verify(lab,-81,48,336)
  await fit(lab)
  await pick(time,138/336,.3,!!info.project.use.hasTouch)
  await expect(values(lab)).toHaveText(['269','14','915'])
  await button(lab,'转为温带').click()
  await expect(map).toHaveAttribute('aria-valuetext',/9 月 19 日 12:00 UTC，温带气旋/)
  await expect(values(lab)).toHaveText(['65','47','997'])
  await expect(lab.locator('.cy-reading-note')).toContainText('温差')
  await lab.locator('summary').click()
  const notes=lab.locator('.cy-notes')
  await expect(notes).toContainText('一分钟')
  await expect(notes).toContainText('球面最短距离')
  await expect(notes.getByRole('link',{name:/历史轨迹原表/})).toHaveAttribute('href',/hurdat2-1851-2025-092326.txt$/)
  await fit(lab)
})

test('cyclone history: the satellite photo date matches a full day of records',async({page})=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page)
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  await button(lab,'照片当天').click()
  await expect(lab.locator('.cy-reading-note')).toContainText('照片说明只给出日期')
  await expect(lab.locator('.cy-photo-dot')).toHaveCount(4)
  await expect(lab.locator('.cy-band')).toBeVisible()
  const time=lab.locator('.cy-time')
  for(const [i,wind] of ['204','204','213','222'].entries()){
    await expect(clock(lab)).toHaveAttribute('datetime','2003-09-10T'+String(i*6).padStart(2,'0')+':00:00Z')
    await expect(values(lab).first()).toHaveText(wind)
    if(i<3)await time.press('ArrowRight')
  }
  await fit(lab)
  await lab.getByRole('link',{name:/卫星照片/}).click()
  const modal=page.locator('[data-media-id="isabel-eye"] dialog')
  await expect(modal).toBeVisible()
  await expect(modal.locator('img')).toHaveAttribute('src',/isabel-eye\.webp$/)
  await modal.getByRole('button',{name:'关闭大图'}).click()
  await expect(modal).not.toBeVisible()
  await expect(clock(lab)).toContainText('9 月 10 日 18:00 UTC')
  await page.reload()
  await expect(clock(lab)).toContainText('9 月 10 日 18:00 UTC')
  await time.press('ArrowRight')
  await expect(lab.locator('.cy-band')).toHaveCount(0)
  await button(lab,'还原伊莎贝尔路径').click()
  await expect(values(lab)).toHaveText(['269','14','915'])
  await lab.getByRole('link',{name:/卫星照片/}).click()
  await expect(modal).toBeVisible()
  await modal.getByRole('button',{name:'关闭大图'}).click()
  await expect(clock(lab)).toContainText('9 月 10 日 00:00 UTC')
})

test('cyclone history: map detours preserve the selected record, shared copies use the peak wind record',async({page,context})=>{
  const lab=await open(page)
  await button(lab,'登陆美国').click()
  await page.locator('.reading-toolbar').getByRole('button',{name:'返回地图',exact:true}).click()
  await expect(page.locator('.reading-return-button')).toBeVisible()
  await page.reload()
  await page.locator('.reading-return-button').click()
  await expect(clock(lab)).toContainText('9 月 18 日 17:00 UTC')
  const other=await context.newPage()
  try{
    const fresh=await open(other)
    await expect(clock(fresh)).toContainText('9 月 11 日 18:00 UTC')
    await button(fresh,'转为温带').click()
  }finally{await other.close()}
  await page.reload()
  await expect(clock(lab)).toContainText('9 月 18 日 17:00 UTC')
})
