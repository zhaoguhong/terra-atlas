import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady} from './map-readiness'
import {transmission,valid} from '../src/components/reading-labs/PowerLossModel'

const section='china-energy-resources-section-3'
const url='/topics/energy-industry/?activity=1#'+section
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
test.use({reducedMotion:'reduce'})

test('DC losses match conductor voltage drops and all cases deliver positive power',()=>{
  for(let km=200;km<=2400;km+=200){
    for(const kv of [400,800,1600] as const){
      const t=transmission(km,kv)
      const amps=800_000_000/(kv*1000)
      const dropPerWire=amps*km/100
      const receivedVolts=kv*1000-2*dropPerWire
      expect(t.amps).toBe(amps)
      expect(t.ohms).toBe(km/50)
      expect(t.receivedKV).toBe(receivedVolts/1000)
      expect(t.receivedKV).toBeGreaterThan(0)
      expect(t.received).toBe(receivedVolts*amps/1_000_000)
      expect(t.received+t.lost).toBe(800)
      expect(t.lost).toBe(km/200*(1600/kv)**2)
      expect(t.perSegment).toBe((1600/kv)**2)
      if(kv!==400)expect(valid({km,kv})).toBe(true)
    }
  }
  for(const km of [0,100,201,999,2401,2600,NaN])expect(valid({km,kv:800})).toBe(false)
  for(const kv of [0,400,799,1601,Infinity])expect(valid({km:200,kv})).toBe(false)
})

async function open(page:Page,href=url){
  await page.goto(href)
  await articleReady(page,'energy-industry')
  const lab=page.locator('.app #'+section+' .power-lab')
  await expect(lab).toBeVisible()
  expect(await lab.evaluate(el=>{
    const body=el.closest('.reading-body')!,r=el.getBoundingClientRect()
    const chart=el.querySelector('.power-chart')!
    return body.scrollWidth<=body.clientWidth+1&&el.scrollWidth<=el.clientWidth+1&&
      chart.clientHeight<=body.clientHeight+1&&
      Array.from(el.querySelectorAll('button,input,.power-line svg')).every(c=>{
        const box=c.getBoundingClientRect()
        return box.height>=40&&box.left>=r.left&&box.right<=r.right
      })
  })).toBe(true)
  return lab
}

async function check(lab:Locator,km:number,kv:800|1600){
  await expect(lab.getByRole('slider',{name:'单程输电距离'})).toHaveValue(String(km))
  await expect(button(lab,kv+' 千伏')).toHaveAttribute('aria-pressed','true')
  const before=km/200*16,after=km/200*(kv===800?4:1)
  await expect(lab.locator('.power-totals strong')).toHaveText([before,800-before,after,800-after].map(String))
  await expect(lab.getByRole('status')).toContainText((before-after)*1000+' 度')
  const tiles=await lab.locator('.power-line svg').evaluateAll(svgs=>svgs.map(svg=>{
    const paths=Array.from(svg.querySelectorAll('path'))
    return [paths.length,paths.reduce((sum,p)=>sum+p.getAttribute('d')!.split('M').length-1,0)]
  }))
  expect(tiles).toEqual([[km/200,before],[km/200,after]])
}

test('power loss tiles follow distance, voltage and keyboard controls at the same sending power',async({page,hasTouch})=>{
  const lab=await open(page)
  const slider=lab.getByRole('slider')
  await check(lab,1000,800)
  const row=lab.locator('.power-line svg').last()
  await row.evaluate(el=>el.scrollIntoView({block:'center'}))
  const box=(await row.boundingBox())!
  const position={x:box.width*9.5/12,y:box.height/2}
  if(hasTouch)await row.tap({position})
  else await row.click({position})
  await check(lab,2000,800)
  const voltage=button(lab,'1600 千伏')
  if(hasTouch)await voltage.tap()
  else await voltage.press('Space')
  await check(lab,2000,1600)
  await slider.press('End')
  await check(lab,2400,1600)
  await expect(button(lab,'延长 200 公里')).toBeDisabled()
  await slider.press('Home')
  await check(lab,200,1600)
  await expect(button(lab,'缩短 200 公里')).toBeDisabled()
  await slider.press('ArrowRight')
  await check(lab,400,1600)
  await button(lab,'延长 200 公里').click()
  await check(lab,600,1600)
  await lab.locator('summary').click()
  await expect(lab.locator('.power-equations')).toContainText('1594 千伏')
  await expect(lab.getByRole('link',{name:/美国能源部/})).toBeVisible()
  await expect(lab.locator('details')).toContainText('不能据此推算实际线损')
})

test('power lab keeps distance and voltage on reload, and a shared copy changes independently',async({page,context,hasTouch})=>{
  const {width,height}=page.viewportSize()!
  await page.setViewportSize(!hasTouch?{width:820,height:900}:width>height?{width:568,height:320}:{width:320,height:670})
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  const lab=await open(page)
  await button(lab,'1600 千伏').click()
  await button(lab,'缩短 200 公里').click()
  await page.reload()
  await check(lab,800,1600)
  await page.locator('.app #'+section+' .reading-lab-share button').click()
  const href=await page.getByRole('dialog',{name:'分享这次实验'}).locator('input').inputValue()
  expect(new URL(href).hash).toBe('#'+section)
  await page.keyboard.press('Escape')
  const other=await context.newPage()
  const copy=await open(other,href)
  await check(copy,800,1600)
  await button(copy,'还原输电实验').click()
  await check(copy,1000,800)
  await other.close()
  await page.bringToFront()
  await check(lab,800,1600)
})
