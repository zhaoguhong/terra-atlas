import assert from 'node:assert/strict'
import {test,expect,type Locator,type Page} from '@playwright/test'
import {articleReady,renderFrames} from './map-readiness'
import {coasts,initial,length,scales,trace,valid} from '../src/components/reading-labs/CoastMeasureModel'

const route='/topics/china-near-seas/?activity=1#yangtze-zhoushan'
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
test.use({reducedMotion:'reduce'})

test('all 40 divider runs follow one 200 km shoreline, with a valid final partial step',()=>{
  assert.equal(length,200000)
  assert.deepEqual(scales,[5,10,20,40,80])
  assert.deepEqual(coasts.map(c=>c.sea),['渤海','黄海','东海','南海'])
  for(const coast of coasts){
    assert.equal(coast.line[0][2],0)
    assert.equal(coast.line.at(-1)![2],length)
    for(const km of scales)for(const reverse of [false,true]){
      const {scale,points,legs,largest,tail,total}=trace(coast,km,reverse)
      assert(tail>0&&tail<km*1000)
      assert.equal(total,(legs.length-1)*km*1000+tail)
      assert.equal(legs.reduce((n,l)=>n+l.along,0),length)
      assert.equal(legs[largest].loss,Math.max(...legs.map(l=>l.loss)))
      const ends=reverse?[coast.line.at(-1)!,coast.line[0]]:[coast.line[0],coast.line.at(-1)!]
      assert.deepEqual([points[0],points.at(-1)],ends.map(p=>p.slice(0,2).map(x=>x*scale)))
      // Independently measure the projected drawing. Metre rounding and local
      // map distortion allow a few metres here, never kilometres.
      const dist=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1])/scale
      for(const [i,leg] of legs.entries()){
        assert(leg.loss>=0&&leg.along>0)
        assert.equal(leg.span,i<legs.length-1?km*1000:tail)
        assert(Math.abs(dist(points[i],points[i+1])-leg.span)<4)
        assert(leg.arc.every(p=>dist(p,points[i])<=km*1000+4))
        const line=leg.arc.slice(1).reduce((n,p,j)=>n+dist(leg.arc[j],p),0)
        assert(Math.abs(line-leg.along)<8)
      }
    }
  }
  assert(valid(initial))
  for(const invalid of [{coast:'island'},{km:0},{km:'40'},{reverse:1},{step:2},{step:-2},{step:.4},{circle:null}]){
    assert(!valid({...initial,...invalid} as typeof initial))
  }
})

async function fits(lab:Locator){
  await expect.poll(()=>lab.evaluate(el=>{
    const panel=el.closest('.reading-body')!
    const figure=el.querySelector('.cm-chart')!.getBoundingClientRect()
    return el.scrollWidth<=el.clientWidth+1&&panel.scrollWidth<=panel.clientWidth+1&&
      figure.width>150&&figure.height<=panel.clientHeight+1&&
      Array.from(el.querySelectorAll('button')).every(node=>node.clientHeight>=38&&node.scrollWidth<=node.clientWidth+1)
  })).toBe(true)
}

async function open(page:Page,url=route){
  await page.goto(url)
  await articleReady(page,'china-near-seas')
  const lab=page.locator('#yangtze-zhoushan .cm-lab')
  await expect(lab).toBeVisible()
  await fits(lab)
  return lab
}

test('follow a bend on the map, reverse the ruler and compare four seas at the same scale',async({page})=>{
  const lab=await open(page)
  const tally=lab.locator('.cm-compare b')
  const slider=lab.getByRole('slider',{name:'逐跨查看'})
  await expect(tally).toHaveText(['167.1','184.4','54.1','96.4'])
  await expect(lab.locator('.cm-focus')).toContainText('156.9')
  await expect(lab.locator('.cm-focus')).toContainText('14.1')
  const chart=lab.locator('.cm-chart')
  await chart.evaluate(e=>e.scrollIntoView({block:'center'}))
  await renderFrames(page)
  const box=(await chart.boundingBox())!
  const run=trace(coasts[2],40,false)
  const [x,y]=run.legs[0].arc[4]
  await chart.click({position:{x:x*box.width/400,y:y*box.height/320}})
  await expect(slider).toHaveValue('1')
  await expect(lab.locator('.cm-focus')).toContainText('43.1')
  await slider.press('ArrowRight')
  await expect(slider).toHaveValue('2')
  await button(lab,'从 B 端重新量').click()
  await expect(tally).toHaveText(['172.7','186.1','107.4','99.2'])
  await button(lab,'80 千米').click()
  await expect(slider).toBeDisabled()
  await expect(lab.locator('.cm-result')).toContainText('28.4')
  await expect(button(lab,'下一跨')).toBeDisabled()
  await button(lab,'重置岸线测量').click()
  await button(lab,'5 千米').click()
  for(const [i,value] of ['195.2','192.9','164.4','147.8'].entries()){
    await lab.locator('.cm-compare button').nth(i).click()
    await expect(chart).toHaveAccessibleName(new RegExp(coasts[i].name))
    await expect(lab.locator('.cm-result strong')).toContainText(value)
  }
  await lab.locator('.cm-method summary').click()
  await expect(lab.locator('.cm-method')).toContainText('WGS84')
  await expect(lab.locator('.cm-method a')).toHaveCount(2)
  await fits(lab)
})

test('shared starting point, scale and step survive rotation, a narrow dark layout and reload',async({page,context})=>{
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  if(page.viewportSize()!.width===390)await page.setViewportSize({width:320,height:668})
  const lab=await open(page)
  await lab.locator('.cm-compare button').first().click()
  await button(lab,'10 千米').click()
  await button(lab,'从 B 端重新量').click()
  await lab.getByRole('slider').press('End')
  await lab.getByRole('checkbox').uncheck()
  const row=await lab.locator('.cm-focus').textContent()
  const {width,height}=page.viewportSize()!
  await page.setViewportSize({width:height,height:width})
  await renderFrames(page)
  await fits(lab)
  await page.locator('#yangtze-zhoushan .reading-lab-share button').click()
  const url=await page.getByRole('dialog',{name:'分享这次实验'}).locator('input').inputValue()
  const other=await context.newPage()
  try{
    const shared=await open(other,url)
    await expect(shared.locator('.cm-result strong')).toContainText('191.6')
    await expect(shared.getByRole('checkbox')).not.toBeChecked()
    await expect(shared.locator('.cm-focus')).toHaveText(row!)
    await button(shared,'上一跨').click()
    await other.reload()
    await expect(shared.locator('.cm-focus')).not.toHaveText(row!)
    await expect(shared.locator('.cm-result strong')).toContainText('191.6')
    await expect(lab.locator('.cm-focus')).toHaveText(row!)
  }finally{await other.close()}
})
