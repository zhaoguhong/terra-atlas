import assert from 'node:assert/strict'
import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady,baseReady,renderFrames} from './map-readiness'
import {
  dateAt,hourAt,hours,initial,nextHour,reference,stations,valid,
} from '../src/components/reading-labs/SeaLevelModel'
import observations from '../data/reading/explore/sea-level.json' with {type:'json'}
import entry from '../data/reading/field-studies/sea-level.json' with {type:'json'}

const route='/topics/sea-level/?activity=1#tide-hours'
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const results=(lab:Locator)=>lab.locator('.tide-result strong')
const readout=(lab:Locator)=>lab.locator('.tide-reading')
test.use({reducedMotion:'reduce'})

test('both station years preserve signed millimetres and count strict exceedances at all 101 settings',()=>{
  assert.equal(reference,300)
  assert.equal(hours,8760)
  assert.equal(dateAt(0),'1 月 1 日')
  assert.equal(dateAt(hours-1),'12 月 31 日')
  assert.equal(hourAt(hours-1),'23:00')
  for(const [i,s] of stations.entries()){
    assert.equal(s.heights.length,hours)
    assert.equal(s.predicted.length,hours)
    assert.deepEqual(entry.places[i].coordinates,observations.stations[i].coordinates)
    for(let cm=0;cm<=100;cm++){
      let sum=0
      for(const v of s.heights)if(v+cm*10>300)sum++
      assert.equal(s.totals[cm],sum)
      const delta=sum-(cm?s.totals[cm-1]:0)
      let at:number=hours-1
      const seen=new Set<number>()
      for(let j=0;j<delta;j++){
        at=nextHour(s,cm,at)
        assert(s.heights[at]+cm*10>300)
        if(cm>0)assert(s.heights[at]+(cm-1)*10<=300)
        seen.add(at)
      }
      assert.equal(seen.size,delta)
      if(delta)assert.equal(nextHour(s,cm,at),seen.values().next().value)
    }
  }
  const [sf,boston]=stations
  assert.equal(sf.heights[1880],-100)
  assert.deepEqual([0,40,41,100].map(cm=>[sf.totals[cm],boston.totals[cm]]),[[56,128],[787,791],[824,818],[4186,2691]])
  const table=entry.article.sections.find(s=>s.id==='higher-high')!.visuals![0]
  assert.deepEqual(table.rows,observations.stations.map(s=>[s.name,String(s.meanRangeMm/10),String(s.mhhwAboveMslMm/10)]))
  const events=entry.article.sections.find(s=>s.id==='high-water')!.visuals![0]
  assert.deepEqual(events.rows.map(row=>row.slice(1).map(v=>Math.round(Number(v.replace('−','-'))*10))),[691,8559].map(i=>
    [boston.predicted[i],boston.heights[i]-boston.predicted[i],boston.heights[i]]))
  assert.equal(Math.max(...boston.heights),1049)
  assert.equal(Math.max(...boston.heights.map((v,i)=>v-boston.predicted[i])),1083)
  assert(valid(initial))
  for(const bad of [{at:-1},{at:hours},{cm:40.5},{station:2},{cm:101}])assert(!valid({...initial,...bad}))
})

async function fits(lab:Locator){
  await expect.poll(()=>lab.evaluate(e=>{
    const body=e.closest('.reading-body')!
    const landscape=innerWidth>700&&innerHeight<500
    return body.scrollWidth<=body.clientWidth+1&&e.scrollWidth<=e.clientWidth+1&&
      Array.from(e.querySelectorAll('button')).every(b=>b.clientHeight>=38)&&
      (!landscape||Array.from(e.querySelectorAll('.tide-years,.tide-profile')).every(b=>b.clientHeight<=body.clientHeight))&&
      Array.from(e.querySelectorAll('.tide-year-field,.tide-plot')).every(b=>b.clientWidth>=144)
  })).toBe(true)
}

async function open(page:Page,url=route){
  await page.goto(url)
  await articleReady(page,'sea-level')
  const lab=page.locator('.app #tide-hours .tide-lab')
  await expect(lab).toBeVisible()
  await expect(lab).toBeInViewport()
  await fits(lab)
  return lab
}

const ink=(lab:Locator)=>lab.locator('canvas').evaluateAll(nodes=>nodes.map(el=>{
  const c=el as HTMLCanvasElement
  const rgba=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data
  let n=0
  for(let i=3;i<rgba.length;i+=4)if(rgba[i]>0)n++
  return n
}))

test('a single centimetre reverses the order, excludes ties and preserves the underlying hour',async({page,hasTouch})=>{
  const lab=await open(page)
  const slider=lab.getByRole('slider',{name:'整体抬高水位'})
  await expect(results(lab)).toHaveText(['787','791'])
  await expect(readout(lab)).toContainText('恰好碰线，不计入')
  await expect(readout(lab)).toContainText('实测 −10.0 厘米')
  const up=button(lab,'抬高 1 厘米')
  if(hasTouch)await up.tap()
  else await up.press('Enter')
  await expect(results(lab)).toHaveText(['824','818'])
  await expect(readout(lab)).toContainText('+31.0 厘米，高于参考线，计入')
  await expect.poll(()=>ink(lab)).toEqual([824,818])
  await button(lab,'查波士顿下一条越线记录，共 27 个整点').click()
  const next=nextHour(stations[1],41,initial.at)
  await expect(readout(lab)).toContainText(hourAt(next)+' · 波士顿')
  await expect(lab.locator('.tide-day')).toContainText(dateAt(next))
  await expect(readout(lab)).toContainText('高于参考线，计入')
  await slider.press('Home')
  await expect(results(lab)).toHaveText(['56','128'])
  await expect(button(lab,'降低 1 厘米')).toBeDisabled()
  await slider.press('End')
  await expect(results(lab)).toHaveText(['4186','2691'])
  await expect(up).toBeDisabled()
  await expect.poll(()=>ink(lab)).toEqual([4186,2691])
  await button(lab,'重置海平面实验').click()
  await expect(results(lab)).toHaveText(['787','791'])
})

test('annual date and hourly charts, astronomical tide and shared scene agree across tabs and on reload',async({page,context},info)=>{
  if(info.project.name==='mobile')await page.setViewportSize({width:320,height:740})
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  const lab=await open(page)
  const when=lab.getByRole('slider',{name:'选择波士顿的日期'})
  await when.press('Home')
  await expect(lab.locator('.tide-day')).toContainText('波士顿 · 1 月 1 日')
  await expect(button(lab,'前一天')).toBeDisabled()
  await when.press('End')
  await expect(button(lab,'后一天')).toBeDisabled()
  await button(lab,'前一天').click()
  await expect(when).toHaveAttribute('aria-valuetext','12 月 30 日')
  const hour=lab.getByRole('slider',{name:'选择整点'})
  await hour.press('End')
  await expect(readout(lab)).toContainText('23:00 · 波士顿')
  const plot=lab.locator('.tide-plot')
  const point=await plot.evaluate(e=>({x:e.clientWidth*.24,y:e.clientHeight*.75}))
  if(info.project.name==='desktop')await hour.click({position:point})
  else await hour.tap({position:point})
  await expect(hour).not.toHaveAttribute('aria-valuetext','23:00 GMT')
  await button(lab,'低潮附近').click()
  await expect(readout(lab)).toContainText('实测 −212.8 厘米')
  await expect(readout(lab)).toContainText('实测比预报高 108.3 厘米')
  await button(lab,'高潮附近').click()
  await expect(readout(lab)).toContainText('实测 +104.9 厘米')
  await expect(readout(lab)).toContainText('实测比预报高 68.2 厘米')
  await button(lab,'41 厘米').click()
  await lab.locator('summary').click()
  await expect(lab.locator('details a')).toHaveCount(5)
  await fits(lab)
  await page.locator('.app #tide-hours .reading-lab-share button').click()
  const url=await page.getByRole('dialog',{name:'分享这次实验'}).locator('input').inputValue()
  const other=await context.newPage()
  try{
    const shared=await open(other,url)
    await expect(readout(shared)).toHaveText(await readout(lab).textContent()||'')
    await expect(results(shared)).toHaveText(['824','818'])
    await button(shared,'恰好碰线').click()
    await other.reload()
    await expect(readout(shared)).toContainText('恰好碰线，不计入')
    await expect(results(shared)).toHaveText(['787','791'])
    await expect(results(lab)).toHaveText(['824','818'])
  }finally{await other.close()}
})

test('the article links to an actual point station and Back returns to the selected experiment',async({page})=>{
  const lab=await open(page)
  await button(lab,'1 米').click()
  const section=page.locator('.app #tide-hours')
  await section.locator('[data-place-id=boston-gauge]').first().click()
  await baseReady(page)
  await expect(page.locator('.topic-reader .knowledge-panel h2')).toHaveText('波士顿验潮站')
  await expect(page.locator('.topic-reader .knowledge-panel')).toContainText('8443970')
  await page.goBack()
  await articleReady(page,'sea-level')
  await renderFrames(page)
  await expect(section).toBeInViewport()
  await expect(results(lab)).toHaveText(['4186','2691'])
})
