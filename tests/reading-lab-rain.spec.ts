import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady} from './map-readiness'
import {directVolume,districtBalance,durations,lastMinute,stormAt,stormPeak,travelShare} from '../src/components/reading-labs/rainModel'

const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const errors:string[]=[]
test.beforeEach(({page})=>{
  errors.length=0
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'uncaught rain lab errors').toEqual([]))

async function openLab(page:Page,storm=true){
  const id=storm?'earth-hazards':'china-city-environment'
  await page.goto('/topics/'+id+'/#section-3')
  await articleReady(page,id)
  const area=page.locator('[data-reading-topic="'+id+'"] [data-reading-section="section-3"] .activity-anchor')
  const lab=area.locator(storm?'.rain-storm':'.rain-urban')
  await expect(lab).toBeVisible()
  await expect(area.getByRole('region',{name:'降水落地去向模拟器'})).toHaveCount(0)
  await expect(lab.getByRole('slider')).toHaveCount(1)
  await expect.poll(()=>lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  return lab
}

test('rain lab: every storm drains its direct contribution and every street option conserves water',()=>{
  expect(travelShare(-1)).toBe(0)
  expect(travelShare(60)).toBeCloseTo(.5,12)
  expect(travelShare(120)).toBe(1)
  expect(directVolume).toBe(25000)
  for(const duration of durations){
    const peak=stormPeak(duration)
    let sum=0,prev=0,bad=0
    const peakTimes:number[]=[]
    // Check the analytical integral against independent per-second flow samples.
    for(let second=0;second<=lastMinute*60;second++){
      const state=stormAt(duration,second/60)
      if(Math.abs(state.flow-peak.discharge)<1e-10)peakTimes.push(second)
      if(state.flow>peak.discharge+1e-10 || state.arrived<prev || state.travelling<0 || state.remaining<0 ||
        Math.abs(state.arrived+state.travelling+state.remaining-directVolume)>1e-6)bad++
      sum+=state.flow
      prev=state.arrived
    }
    expect(bad).toBe(0)
    expect(sum).toBeCloseTo(25000,6)
    expect(prev).toBeCloseTo(25000,6)
    expect([peakTimes[0],peakTimes.at(-1),peakTimes.length]).toEqual([peak.start*60,peak.end*60,(peak.end-peak.start)*60+1])
  }
  for(let hard=0;hard<=20;hard++)for(let capacity=0;capacity<=300;capacity+=10){
    const {absorbed,runoff,stored,demand,unused}=districtBalance(hard,capacity)
    expect(absorbed+stored+demand).toBe(500)
    expect(runoff).toBe(25*hard+10*(20-hard))
    expect(stored+unused).toBe(capacity)
    expect(Math.min(absorbed,stored,demand,unused)).toBeGreaterThanOrEqual(0)
  }
})

test('rain lab: rain intensity, late peaks and a plateau share fixed chart scales',async({page})=>{
  const lab=await openLab(page)
  const finding=lab.locator('.rain-finding strong')
  const discharge=lab.locator('.rain-clock strong')
  await expect(finding).toContainText('雨已停 45 分钟')
  await expect(lab.locator('.rain-tally b')).toHaveText(['12,500','12,500'])
  const choices=[
    ['半小时','100','75','4.87'],['1 小时','50','90','4.49'],
    ['2 小时','25','120','3.47'],['4 小时','12.5','120','1.74'],
  ]
  for(const [name,intensity,minute,peak] of choices){
    await button(lab,name).click()
    await expect(lab.locator('.rain-setting strong')).toHaveText(intensity)
    await expect(lab.getByRole('slider')).toHaveValue(minute)
    await expect(discharge).toHaveText([minute,peak])
    await expect(lab.locator('.rain-plot svg')).toHaveAttribute('viewBox','0 0 720 180')
  }
  await expect(finding).toContainText('第 120 至 240 分钟')
  await button(lab,'雨停时').click()
  await expect(discharge).toHaveText(['240','1.74'])
  await button(lab,'汇流结束').click()
  await expect(discharge).toHaveText(['360','0.00'])
  await expect(lab.locator('.rain-tally b')).toHaveText(['25,000','0'])
  await button(lab,'看洪峰').click()
  await expect(discharge).toHaveText(['120','1.74'])
})

test('rain lab: the time scale supports direct picks, keyboard steps and exact endpoint budgets',async({page},info)=>{
  const lab=await openLab(page)
  await button(lab,'1 小时').click()
  const plot=lab.locator('.rain-plot')
  const box=(await plot.boundingBox())!
  const position={x:box.width/3,y:box.height/2}
  if(info.project.use.hasTouch)await plot.tap({position})
  else await plot.click({position})
  const slider=lab.getByRole('slider')
  await expect(slider).toHaveValue('120')
  await slider.press('Home')
  await expect(lab.locator('.rain-tally b')).toHaveText(['0','0','25,000'])
  await slider.press('ArrowRight')
  await expect(slider).toHaveValue('5')
  await slider.press('End')
  await expect(lab.locator('.rain-tally b')).toHaveText(['25,000','0'])
  await lab.locator('summary').click()
  await expect(lab.locator('.rain-method a')).toHaveCount(2)
  await expect(lab.locator('.rain-method')).toContainText('不能预报')
})

test('rain lab: individual parcels, keyboard navigation and storage all change the street budget',async({page},info)=>{
  const lab=await openLab(page,false)
  const parcels=lab.locator('.rain-parcels button')
  const totals=lab.locator('.rain-budget strong')
  await expect(parcels).toHaveCount(20)
  await expect(totals).toHaveText(['60','100','340'])
  if(info.project.use.hasTouch)await parcels.first().tap()
  else await parcels.first().click()
  await expect(totals).toHaveText(['75','100','325'])
  await expect(parcels.first()).toHaveAttribute('aria-pressed','false')
  await parcels.first().press('ArrowDown')
  await expect(parcels.nth(5)).toBeFocused()
  await page.keyboard.press('Space')
  await expect(totals).toHaveText(['60','100','340'])
  await button(lab,'全硬化').click()
  await expect(totals).toHaveText(['0','100','400'])
  await button(lab,'各一半').click()
  await expect(totals).toHaveText(['150','100','250'])
  await button(lab,'增加十立方米').click()
  await expect(totals).toHaveText(['150','110','240'])
  await button(lab,'复原街区').click()
  await expect(totals).toHaveText(['60','100','340'])
})

test('rain lab: a partly empty tank never claims rainwater that did not fall',async({page})=>{
  const lab=await openLab(page,false)
  const totals=lab.locator('.rain-budget strong')
  const slider=lab.getByRole('slider')
  await button(lab,'全透水').click()
  await slider.press('End')
  await expect(totals).toHaveText(['300','200','0'])
  await expect(lab.locator('.rain-room')).toContainText('剩余 100 立方米')
  await expect(button(lab,'增加十立方米')).toBeDisabled()
  await button(lab,'减少十立方米').click()
  await expect(totals).toHaveText(['300','200','0'])
  await expect(lab.locator('.rain-room')).toContainText('剩余 90 立方米')
  await slider.press('Home')
  await expect(totals).toHaveText(['300','0','200'])
  await expect(button(lab,'减少十立方米')).toBeDisabled()
  await lab.locator('summary').click()
  await expect(lab.locator('.rain-method a')).toHaveCount(3)
  await expect(lab.locator('.rain-method')).toContainText('无法据此推算')
})

test('rain lab: narrow dark articles keep labels readable and water-cycle retains its own activity',async({page})=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  await page.setViewportSize({width:320,height:660})
  const flood=await openLab(page)
  await expect.poll(()=>flood.locator('.rain-legend').evaluate(el=>el.clientHeight)).toBeGreaterThan(18)
  await button(flood,'4 小时').click()
  await expect(flood.locator('.rain-finding')).toContainText('峰顶')
  const city=await openLab(page,false)
  await expect.poll(()=>city.locator('.rain-parcels button').first().evaluate(el=>el.clientWidth)).toBeGreaterThan(38)
  await page.goto('/topics/water-cycle/#section-2')
  await articleReady(page,'water-cycle')
  await expect(page.getByRole('region',{name:'降水落地去向模拟器'})).toBeVisible()
  await expect(page.locator('.rain-lab')).toHaveCount(0)
})
