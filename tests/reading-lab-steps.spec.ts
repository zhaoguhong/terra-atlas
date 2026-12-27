import {readFileSync} from 'node:fs'
import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady,renderFrames} from './map-readiness'
import {centered,elevation,last,measure,readBand,silhouette,span,stations,valid,type Samples} from '../src/components/reading-labs/ChinaStepsModel'

const chapter='part-china-relief-steps'
const route='/topics/china-terrain/?activity=1#'+chapter
const labFor=(page:Page)=>page.locator('#'+chapter+' .cst-lab')
test.use({reducedMotion:'reduce'})

test('the three stretches reuse the actual 31° samples and skip lake and sea gaps',()=>{
  const data=JSON.parse(readFileSync('public/explore-data/transect/samples.json','utf8')) as Samples
  const line=readBand(data)!
  expect(line.heights.length).toBe(last+1)
  expect(Math.round(line.kmPerDegree*span/100)).toBe(191)
  expect(stations.map(s=>[line.heights[s.index],line.heights[s.other]])).toEqual([[5627,3357],[461,1852],[62,1349]])
  for(const index of [0,1,...stations.flatMap(s=>[s.index,s.other]),3022,3150,last]){
    const view=centered(index)
    expect(valid(view)).toBe(true)
    const {count,low,high,below,above}=measure(line,view.start)
    const values=line.heights.slice(view.start,view.start+201).filter((h):h is number=>h!==null)
    expect([count,line.heights[low],line.heights[high],above,below]).toEqual([
      values.length,Math.min(...values),Math.max(...values),
      values.filter(h=>h>=4000).length,values.filter(h=>h<500).length,
    ])
  }
  expect(elevation(line,3022)).toBe('太湖')
  expect(elevation(line,last)).toBe('东海')
  const plot=silhouette(line,0,last,6000)
  expect(plot.line.split('M').length).toBe(3)
  expect(plot.fill.split('Z').length).toBe(3)
  expect(readBand({...data,spacing:1})).toBeUndefined()
  for(const bad of [{at:30,start:60},{at:last+1,start:3100},{start:0,at:1.5},{start:3101,at:3200}])expect(valid(bad)).toBe(false)
})

async function fits(lab:Locator){
  await expect.poll(()=>lab.evaluate(section=>{
    const panel=section.closest('.reading-body')!
    const visible=[section,panel,...section.querySelectorAll('button,.cst-picker,.cst-x')]
    return visible.every(node=>node.scrollWidth<=node.clientWidth+1)&&
      [...section.querySelectorAll('button')].every(btn=>btn.clientHeight>=40)&&
      [...section.querySelectorAll('.cst-axis>span')].every(tick=>{
        const box=tick.getBoundingClientRect()
        return box.height<=parseFloat(getComputedStyle(tick).lineHeight)+1&&box.left>=section.getBoundingClientRect().left
      })&&
      [...section.querySelectorAll('.cst-plot')].every(el=>el.clientWidth>=120&&el.clientHeight>=64)
  })).toBe(true)
}

async function open(page:Page,url=route){
  await page.goto(url)
  await articleReady(page,'china-terrain')
  const lab=labFor(page)
  await expect(lab.getByRole('slider')).toHaveCount(2)
  await fits(lab)
  return lab
}

test('inspect a basin, jump to its heights, follow the river east and pick a new point',async({page},info)=>{
  const requests:string[]=[]
  page.on('request',req=>{if(req.url().includes('/explore-data/transect/'))requests.push(req.url().split('/').at(-1)!)})
  const lab=await open(page)
  const spot=lab.locator('.cst-position')
  const wide=lab.getByRole('slider',{name:'全线选取放大段'})
  const local=lab.getByRole('slider',{name:'放大段内读海拔'})
  const compare=lab.locator('.cst-compare')
  await expect(spot).toContainText('5,627 米')
  await compare.click()
  await expect(lab.locator('.cst-difference')).toContainText('低了 2,270 米')
  await lab.getByRole('button',{name:'以四川盆地为起点'}).click()
  await expect(lab.locator('.cst-count')).toContainText('181 个低于 500 米')
  await lab.getByRole('button',{name:/最低/}).click()
  await expect(spot).toContainText('307 米')
  await lab.getByRole('button',{name:/最高/}).click()
  await expect(spot).toContainText('797 米')
  await compare.click()
  await expect(lab.locator('.cst-difference')).toContainText('高了 1,391 米')
  await expect(lab.locator('.cst-footer>a')).toHaveAttribute('href',/explore\/transect\/#.*lon=110\.80&pin=31,105\.25/)
  await local.press('ArrowLeft')
  await expect(wide).toHaveAttribute('aria-valuenow','110.79')
  await wide.press('End')
  await expect(spot).toContainText('东海')
  await expect(lab.getByRole('button',{name:'向东移一个样点'})).toBeDisabled()
  await wide.press('Home')
  await expect(spot).toContainText('4,757 米')
  await wide.evaluate(el=>el.scrollIntoView({block:'center'}))
  await renderFrames(page)
  const frame=(await wide.boundingBox())!
  const x=frame.x+.55*frame.width,y=frame.y+.5*frame.height
  if(info.project.use.hasTouch)await page.touchscreen.tap(x,y)
  else{
    await page.mouse.move(frame.x+1,y)
    await page.mouse.down()
    await page.mouse.move(x,y,{steps:4})
    await page.mouse.up()
  }
  await expect.poll(async()=>Math.abs(Number(await wide.getAttribute('aria-valuenow'))-108.15)).toBeLessThan(.25)
  await lab.locator('.cst-steps button').first().click()
  await expect(local).toHaveAttribute('aria-valuenow','93.83')
  await lab.locator('.cst-notes summary').click()
  await expect(lab.locator('.cst-notes')).toContainText('Natural Earth')
  await fits(lab)
  expect(requests).toEqual(['samples.json'])
})

test('legacy step links, narrow dark layout, rotation, sharing and reload retain the selected sample',async({page,context})=>{
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  if(page.viewportSize()?.width===390)await page.setViewportSize({width:320,height:658})
  const settings=[1,'china-steps-profile',{'china-steps':'step3','steps-point':{start:100,at:4300}}]
  const lab=await open(page,route.replace('#','&lab='+encodeURIComponent(JSON.stringify(settings))+'#'))
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  await expect(lab.locator('.cst-position')).toContainText('113.50°')
  await lab.locator('.cst-compare').click()
  await expect(lab.locator('.cst-position')).toContainText('1,349 米')
  await expect(lab.locator('.cst-difference')).toContainText('高了 1,287 米')
  const {width,height}=page.viewportSize()!
  if(width===320){
    await page.evaluate(()=>{document.documentElement.style.fontSize='200%'})
    await fits(lab)
    await page.evaluate(()=>{document.documentElement.style.removeProperty('font-size')})
  }
  await page.setViewportSize({width:height,height:width})
  await renderFrames(page)
  await fits(lab)
  await page.locator('#'+chapter+' .reading-lab-share button').click()
  const url=await page.getByRole('dialog',{name:'分享这次实验'}).locator('input').inputValue()
  const other=await context.newPage()
  try{
    const shared=await open(other,url)
    await expect(shared.locator('.cst-position')).toContainText('116.12°')
    await shared.getByRole('button',{name:'向东移一个样点'}).click()
    await other.reload()
    await expect(shared.locator('.cst-position')).toContainText('116.13°')
    await expect(lab.locator('.cst-position')).toContainText('116.12°')
  }finally{await other.close()}
})

test('reload the local sample file when a fetch fails or returns malformed data',async({page})=>{
  let tries=0
  await page.route('**/explore-data/transect/samples.json',route=>{
    tries++
    if(tries===1)return route.abort()
    if(tries===2)return route.fulfill({json:{lines:[]}})
    return route.continue()
  })
  await page.goto(route)
  const lab=labFor(page)
  const retry=lab.getByRole('button',{name:'重试剖面'})
  await retry.click()
  await expect.poll(()=>tries).toBe(2)
  await retry.click()
  await expect(lab.locator('.cst-position')).toContainText('93.83°')
  expect(tries).toBe(3)
})
