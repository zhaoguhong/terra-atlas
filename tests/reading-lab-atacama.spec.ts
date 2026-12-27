import {expect,test,type Page} from '@playwright/test'
import data from '../data/reading/explore/atacama-coast.json' with {type:'json'}
import {rows,cells,indexAt,valid} from '../src/components/reading-labs/AtacamaCoastModel'
import {articleReady} from './map-readiness'

const path='/topics/atacama-coast/?activity=1#transect'
test.use({reducedMotion:'reduce'})
const issues:string[]=[]
test.beforeEach(({page})=>{
  issues.length=0
  page.on('pageerror',e=>issues.push(e.message))
})
test.afterEach(()=>expect(issues).toEqual([]))

test('half-degree estimates, airport measurements and missing Pacific cells stay distinct',()=>{
  expect(rows.map(r=>r.station.annual)).toEqual([.9,6.8,4.4])
  expect(rows.map(r=>r.latitude)).toEqual([20.75,22.25,23.25])
  for(const row of rows){
    expect(row.cells).toHaveLength(cells)
    expect(row.cells[0].rain).toBeNull()
    expect(row.cells.slice(1).every(c=>c.rain&&c.rain.share<100)).toBe(true)
    expect(Math.abs(row.cells[row.stationIndex].lon+row.station.xy[0])).toBeLessThan(.25)
    expect(Math.abs(row.latitude+row.station.xy[1])).toBeLessThan(.25)
    for(const c of row.cells)expect(indexAt((c.index+.5)/cells)).toBe(c.index)
  }
  const high=rows[0].cells[4]
  expect([high.low,high.high,high.rain?.year,high.rain?.summer]).toEqual([3701,4489,177.9375,131.875])
  expect(data.ascent).toMatchObject({pairs:7367,warmerAbove:6528,medianDifference:6.4})
  expect(data.ascent.profile.map(v=>v[2])).toEqual([14.6,8.2,18.2,11])
  expect(indexAt(1)).toBe(12)
  expect(valid({row:3,cell:1})).toBe(false)
  expect(valid({row:1,cell:1.2})).toBe(false)
})

async function open(page:Page,url=path){
  await page.goto(url)
  await articleReady(page,'atacama-coast')
  const lab=page.locator('.app #transect .ata-lab')
  await expect(lab.getByRole('slider')).toBeVisible()
  expect(await lab.evaluate(el=>{
    const panel=el.closest('.reading-body')!
    return [el,panel].every(e=>e.scrollWidth<=e.clientWidth+1)&&
      [...el.querySelectorAll('button,input')].every(e=>e.getBoundingClientRect().height>=44)&&
      el.querySelector('.ata-panel')!.clientHeight<=panel.clientHeight
  })).toBe(true)
  return lab
}

test('terrain and rain share one cursor through a map tap, station change and keyboard steps',async({page,hasTouch})=>{
  const lab=await open(page)
  const status=lab.getByRole('status')
  const slider=lab.getByRole('slider')
  await expect(status).toContainText('约 26 毫米')
  await expect(status).toContainText('0.9 毫米')
  const chart=lab.locator('.ata-panel')
  await chart.evaluate(e=>e.scrollIntoView({block:'center'}))
  const box=(await chart.boundingBox())!
  const x=box.x+box.width*4.5/13,y=box.y+box.height*.3
  if(hasTouch)await page.touchscreen.tap(x,y)
  else await page.mouse.click(x,y)
  await expect(slider).toHaveValue('4')
  await expect(status).toContainText('约 178 毫米')
  await expect(status).toContainText('约 132 毫米')
  await expect(slider).toHaveAttribute('aria-valuetext',/西经 68.75°.*3701 至 4489 米/)
  await slider.press('ArrowLeft')
  await expect(status).toContainText('约 50 毫米')
  await slider.press('Home')
  await expect(status).toContainText('缺少降水估计')
  await expect(status).not.toContainText('毫米')
  await lab.getByRole('button',{name:'回到伊基克机场站所在格'}).press('Enter')
  await expect(slider).toHaveValue('1')
  await expect(slider).toBeFocused()
  await lab.getByRole('button',{name:'卡拉马'}).click()
  await expect(status).toContainText('6.8 毫米')
  await expect(slider).toHaveValue('4')
  await lab.locator('summary').click()
  await expect(lab.locator('details')).toContainText('卡拉马机场站气候常年值')
})

test('a non-station sample survives reload and a new-tab share in the dark narrow reader',async({page,context,hasTouch})=>{
  const {width,height}=page.viewportSize()!
  if(hasTouch)await page.setViewportSize(width>height?{width:568,height:320}:{width:320,height:668})
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  const lab=await open(page)
  await lab.getByRole('button',{name:'安托法加斯塔'}).click()
  await lab.getByRole('slider').press('End')
  await expect(lab.getByRole('status')).toContainText('约 1117 毫米')
  await page.reload()
  await expect(lab.getByRole('slider')).toHaveValue('12')
  await page.locator('#transect .reading-lab-share button').click()
  const href=await page.getByRole('dialog',{name:'分享这次实验'}).locator('input').inputValue()
  await page.keyboard.press('Escape')
  const other=await context.newPage()
  other.on('pageerror',e=>issues.push(e.message))
  const copy=await open(other,href)
  await expect(copy.getByRole('status')).toContainText('约 1117 毫米')
  await copy.getByRole('button',{name:'向西一格'}).click()
  await expect(copy.getByRole('slider')).toHaveValue('11')
  await other.close()
  await expect(lab.getByRole('slider')).toHaveValue('12')
})
