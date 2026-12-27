import {expect,test,type Locator,type Page} from '@playwright/test'

const url='/topics/world-tectonics/?activity=1#world-tectonics-section-2'
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'quake lab errors').toEqual([]))

async function open(page:Page){
  await page.goto(url)
  const lab=page.locator('#world-tectonics-section-2 .qd-lab')
  await expect(lab).toBeVisible()
  await expect(lab.getByRole('slider')).toHaveCount(2)
  await lab.locator('.qd-pair').evaluate(el=>el.scrollIntoView({block:'center'}))
  return lab
}

async function fits(lab:Locator){
  const overflow=await lab.evaluate(el=>{
    const body=el.closest('.reading-body')!
    const rect=el.getBoundingClientRect()
    return {
      reading:body.scrollWidth-body.clientWidth,
      lab:el.scrollWidth-el.clientWidth,
      clipped:Array.from(el.querySelectorAll('button,.qd-plot,.qd-target,.qd-peer')).some(item=>{
        const box=item.getBoundingClientRect()
        return box.left<rect.left || box.right>rect.right || (item.tagName==='BUTTON'&&box.height<39)
      }),
    }
  })
  expect(overflow.reading).toBeLessThanOrEqual(1)
  expect(overflow.lab).toBeLessThanOrEqual(1)
  expect(overflow.clipped).toBe(false)
}

async function pick(plot:Locator,x:number,y:number,touch:boolean){
  await plot.evaluate(el=>el.scrollIntoView({block:'center'}))
  const box=(await plot.boundingBox())!
  const position={x:box.width*x,y:box.height*y}
  if(touch)await plot.tap({position})
  else await plot.click({position})
}

async function verifyLocation(lab:Locator,lon:number,lat:number,depth:number){
  const positions=await lab.locator('.qd-plot').evaluateAll(plots=>plots.map(plot=>{
    const rect=plot.getBoundingClientRect()
    const dot=plot.querySelector('.qd-target')!.getBoundingClientRect()
    return {x:(dot.left+.5*dot.width-rect.left)/rect.width,y:(dot.top+.5*dot.height-rect.top)/rect.height}
  }))
  for(const point of positions)expect(point.x).toBeCloseTo((72+lon)/6,2)
  expect(positions[0].y).toBeCloseTo((-21-lat)/3,2)
  expect(positions[1].y).toBeCloseTo(depth/300,2)
}

test('quake depth: pick either view and check both against the same catalog event',async({page},info)=>{
  const lab=await open(page)
  const map=lab.getByRole('slider',{name:'从震中图选择地震'})
  const section=lab.getByRole('slider',{name:'从震源剖面选择地震'})
  const values=lab.locator('.qd-stats b')
  const source=lab.locator('.qd-url')
  await expect(lab.locator('.qd-count')).toHaveText('258 次地震')
  await expect(lab.locator('.qd-relief')).toHaveJSProperty('naturalWidth',360)
  await expect(values).toHaveText(['99','6.1'])
  await expect(source).toHaveAttribute('href','https://earthquake.usgs.gov/earthquakes/eventpage/us6000phap/executive')
  await expect(lab.locator('.qd-event')).toContainText('mww')
  await verifyLocation(lab,-69.1069,-21.7109,99)
  await button(lab,'震源最深').click()
  await expect(values).toHaveText(['279.6','4.2'])
  await expect(lab.locator('.qd-event')).toContainText('深度误差 11.1 千米')
  await verifyLocation(lab,-66.3512,-22.569,279.6)
  await pick(map,(72-71.6357)/6,(22.2228-21)/3,!!info.project.use.hasTouch)
  await expect(source).toContainText('us6000q54q')
  await expect(section).toHaveAttribute('aria-valuenow','1')
  await expect(button(lab,'向西选一次地震')).toBeDisabled()
  await section.press('End')
  await expect(map).toHaveAttribute('aria-valuenow','258')
  await expect(button(lab,'向东选一次地震')).toBeDisabled()
  await map.press('Home')
  await section.press('ArrowRight')
  await expect(map).toHaveAttribute('aria-valuetext',/2025-12-09/)
  await button(lab,'向西选一次地震').click()
  await expect(source).toContainText('us6000q54q')
  await button(lab,'5.0').click()
  await pick(section,(72-70.4225)/6,52.408/300,!!info.project.use.hasTouch)
  await expect(source).toContainText('us6000rmki')
  await verifyLocation(lab,-70.4225,-23.4587,52.408)
  await button(lab,'还原震源剖面').click()
  await expect(values).toHaveText(['99','6.1'])
  await lab.locator('summary').click()
  const notes=lab.locator('.qd-notes')
  await expect(notes).toContainText('固定值')
  await expect(notes.getByRole('link',{name:/ANSS/})).toHaveAttribute('href','https://doi.org/10.5066/F7MS3QZH')
  await expect(notes.getByRole('link',{name:/CSV/})).toHaveAttribute('href',/reviewstatus=reviewed/)
  await fits(lab)
})

test('quake depth: compare medians, filter magnitudes and separate overlapping epicentres',async({page},info)=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page)
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  const medians=lab.locator('.qd-bands b')
  const values=lab.locator('.qd-stats b')
  const count=lab.locator('.qd-count')
  await expect(medians).toHaveText(['27 千米','117 千米','209 千米'])
  await lab.getByRole('button',{name:/^西段/}).click()
  await expect(values).toHaveText(['26.7','4.1'])
  await button(lab,'4.5').click()
  await expect(count).toHaveText('73 次地震')
  await expect(medians).toHaveText(['38 千米','115 千米','201 千米'])
  await button(lab,'震源最深').click()
  await page.reload()
  await expect(count).toHaveText('73 次地震')
  await expect(lab.locator('.qd-url')).toContainText('us6000rtp8')
  await button(lab,'5.0').click()
  await expect(count).toHaveText('10 次地震')
  await expect(medians).toHaveText(['52 千米','102 千米','195 千米'])
  await expect(lab.locator('.qd-explain')).toContainText('只剩一次地震')
  await button(lab,'5 月 26 日').click()
  await expect(count).toHaveText('258 次地震')
  await expect(lab.locator('.qd-peer')).toHaveCount(1)
  await expect(values).toHaveText(['258.6','4.3'])
  await expect(lab.locator('.qd-help')).toContainText('50.4 千米')
  await verifyLocation(lab,-66.4749,-22.8151,258.607)
  await button(lab,'7 月 23 日').click()
  await expect(values).toHaveText(['208.2','4.4'])
  await verifyLocation(lab,-66.5065,-22.8642,208.166)
  const [map,section]=await lab.locator('.qd-plot').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()))
  if(info.project.name==='mobile-landscape'){
    expect(map.right).toBeLessThan(section.left)
    expect(Math.abs(map.top-section.top)).toBeLessThan(1)
  }else{
    expect(map.bottom).toBeLessThan(section.top)
    expect(Math.abs(map.left-section.left)).toBeLessThan(1)
  }
  await fits(lab)
})

test('quake depth: still explore the catalog without relief and retry the image',async({page})=>{
  let offline=true
  await page.route('**/QuakeDepthRelief*.webp*',route=>{
    if(offline && route.request().resourceType()==='image')return route.abort()
    return route.continue()
  })
  const lab=await open(page)
  const retry=lab.getByRole('button',{name:/重载地形底图/})
  await expect(retry).toBeVisible()
  await button(lab,'震源最深').click()
  await expect(lab.locator('.qd-stats b')).toHaveText(['279.6','4.2'])
  offline=false
  await retry.click()
  await expect(lab.locator('.qd-relief')).toHaveJSProperty('naturalWidth',360)
  await expect(lab.locator('.qd-url')).toContainText('us6000pv7m')
  await fits(lab)
})

test('quake depth: resume the reading after a map reload and start shared copies independently',async({page,context})=>{
  const lab=await open(page)
  await button(lab,'4.5').click()
  await button(lab,'震源最深').click()
  await page.locator('.reading-toolbar').getByRole('button',{name:'返回地图',exact:true}).click()
  await expect(page.locator('.reading-return-button')).toBeVisible()
  await page.reload()
  await page.locator('.reading-return-button').click()
  await expect(lab.locator('.qd-count')).toHaveText('73 次地震')
  await expect(lab.locator('.qd-url')).toContainText('us6000rtp8')
  const other=await context.newPage()
  try{
    const fresh=await open(other)
    await expect(fresh.locator('.qd-count')).toHaveText('258 次地震')
    await expect(fresh.locator('.qd-url')).toContainText('us6000phap')
    await button(fresh,'5.0').click()
  }finally{await other.close()}
  await page.reload()
  await expect(lab.locator('.qd-count')).toHaveText('73 次地震')
  await expect(lab.locator('.qd-url')).toContainText('us6000rtp8')
})
