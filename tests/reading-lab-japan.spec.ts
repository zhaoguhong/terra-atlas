import {expect,test,type Page} from '@playwright/test'
import {articleReady} from './map-readiness'
import {sites,height,width,closest,valid} from '../src/components/reading-labs/JapanArcModel'

const url='/topics/japan-arc/?activity=1#magma'
test.use({reducedMotion:'reduce'})

test('eighteen JMA volcanoes and one epicentre each use a trench cell on their own parallel',()=>{
  expect(sites).toHaveLength(19)
  for(const s of sites){
    expect(closest(s.x,s.y)).toBe(s)
    expect(Math.abs(s.row-s.y)).toBeLessThan(.58)
    expect(s.end).toBeGreaterThan(s.x)
    expect(s.depth).toBeGreaterThan(7000)
    const approx=111.32*Math.cos(s.lat*Math.PI/180)*(s.end-s.x)/width*8.4
    expect(Math.abs(s.km-approx)).toBeLessThan(1.2)
  }
  expect(sites[1].row).toBe(sites[2].row)
  expect(sites[1].end).toBe(sites[2].end)
  expect(sites[6].lon).toBeCloseTo(141+4/3600,6)
  expect(valid({point:19,other:0})).toBe(false)
  expect(valid({point:1,other:1.5})).toBe(false)
})

async function open(page:Page,href=url){
  await page.goto(href)
  await articleReady(page,'japan-arc')
  const lab=page.locator('.app #magma .ja-lab')
  await expect(lab.locator('img')).toHaveJSProperty('naturalWidth',252)
  expect(await lab.evaluate(el=>{
    const body=el.closest('.reading-body')!
    return [...el.querySelectorAll('select,button')].every(c=>c.getBoundingClientRect().height>=44)&&
      el.scrollWidth<=el.clientWidth+1&&body.scrollWidth<=body.clientWidth+1&&
      el.querySelector('.ja-map')!.clientHeight<=body.clientHeight+1
  })).toBe(true)
  return lab
}

test('map taps, a keyboard swap and two independent point choices give the same distances',async({page,hasTouch})=>{
  const lab=await open(page)
  const map=lab.locator('.ja-map')
  const values=lab.locator('.ja-metric strong')
  await expect(values).toHaveText(['约 313 千米','约 361 千米'])
  await map.evaluate(el=>el.scrollIntoView({block:'center'}))
  const box=(await map.boundingBox())!
  const position={x:sites[6].x/width*box.width,y:sites[6].y/height*box.height}
  if(hasTouch)await map.tap({position})
  else await map.click({position})
  await expect(lab.getByRole('combobox',{name:'测点'})).toHaveValue('6')
  await lab.getByRole('combobox',{name:'对照'}).selectOption('18')
  await expect(values).toHaveText(['约 283 千米','约 99 千米'])
  await lab.locator('summary').click()
  await expect(lab.locator('details')).toContainText('7384 米')
  await lab.getByRole('button',{name:'交换两地'}).press('Space')
  await expect(values).toHaveText(['约 99 千米','约 283 千米'])
  await expect(lab.locator('details')).toContainText('7563 米')
})

test('the island arc comparison survives a reload and a shared copy in a narrow dark reader',async({page,context,hasTouch})=>{
  const {width:w,height:h}=page.viewportSize()!
  await page.setViewportSize(!hasTouch?{width:820,height:900}:w>h?{width:568,height:320}:{width:320,height:668})
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  const lab=await open(page)
  if(hasTouch&&w>h){
    const map=lab.locator('.ja-map')
    await map.evaluate(el=>el.scrollIntoView({block:'center'}))
    const box=(await map.boundingBox())!
    for(const i of [12,13,14,15]){
      await page.touchscreen.tap(box.x+sites[i].x/width*box.width,box.y+sites[i].y/height*box.height)
      await expect(lab.getByRole('combobox',{name:'测点'})).toHaveValue(String(i))
    }
  }
  const preset=lab.getByRole('button',{name:'藏王与震中'})
  await preset.click()
  await page.reload()
  await expect(preset).toHaveAttribute('aria-pressed','true')
  await page.locator('#magma .reading-lab-share button').click()
  const href=await page.getByRole('dialog',{name:'分享这次实验'}).locator('input').inputValue()
  await page.keyboard.press('Escape')
  const other=await context.newPage()
  const copy=await open(other,href)
  await expect(copy.locator('.ja-metric strong')).toHaveText(['约 313 千米','约 99 千米'])
  await copy.getByRole('button',{name:'八甲田与岩木'}).click()
  await expect(copy.getByRole('status')).toContainText('同一个沟底格')
  await other.close()
  await expect(preset).toHaveAttribute('aria-pressed','true')
})
