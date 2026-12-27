import {expect,test,type Locator,type Page} from '@playwright/test'
import examples from '../src/data/route-examples.json' with {type:'json'}

const chapter='#measure-valley'
const path='/topics/sichuan-tibet/?activity=1'
const select=(lab:Locator)=>lab.getByRole('combobox',{name:'选择基点'})
const reach=(lab:Locator,r:number)=>lab.getByRole('button',{name:'两侧各看 '+r+' 千米',exact:true})
const alt=(lab:Locator)=>lab.locator('.st-alt strong')
const result=(lab:Locator)=>lab.locator('.st-alt b')
const full=(lab:Locator)=>lab.getByRole('slider',{name:'全线选择基点'})
const detail=(lab:Locator)=>lab.getByRole('slider',{name:'在局部剖面选择对照点'})
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'Sichuan-Tibet experiment page errors').toEqual([]))

async function open(page:Page,url=path+chapter){
  await page.goto(url)
  const lab=page.locator('.app '+chapter+' .st-lab')
  await expect(lab).toBeVisible()
  await expect(select(lab).locator('option:not([disabled])')).toHaveCount(12)
  await expect(lab.locator('.st-map img')).toHaveJSProperty('naturalWidth',2100)
  return lab
}

async function fit(lab:Locator){
  const result=await lab.evaluate(root=>{
    const bounds=root.getBoundingClientRect()
    const map=root.querySelector('.st-map')!.getBoundingClientRect()
    const labels=Array.from(root.querySelectorAll('.st-town b')).map(e=>e.getBoundingClientRect()).filter(d=>d.width>0)
    const clip=labels.some((d,i)=>d.top<map.top-.5||d.left<map.left-.5||d.bottom>map.bottom+.5||d.right>map.right+.5
      ||labels.some((k,j)=>j<i&&k.right>d.left&&k.bottom>d.top&&k.left<d.right&&k.top<d.bottom))
    const over=Array.from(root.querySelectorAll('button,select,.st-alt>div,.st-tops b,.st-cardinals,.st-steps')).filter(e=>{
      const b=e.getBoundingClientRect()
      return e.scrollWidth>e.clientWidth+1||b.left<bounds.left||b.right>bounds.right||(e.matches('button,select')&&b.height<43)
    }).map(e=>e.textContent)
    return {over,clip,extra:root.scrollWidth-root.clientWidth}
  })
  expect(result).toEqual({over:[],clip:false,extra:0})
}

test('Sichuan to Tibet: measure each slope at two scales and across the bend',async({page},info)=>{
  const lab=await open(page)
  const west=lab.locator('.st-tops button').first()
  await expect(select(lab)).toHaveValue('5005')
  await expect(alt(lab)).toHaveText(['2,470 米','4,186 米'])
  await expect(result(lab)).toHaveText('向东 5.0 千米，高 1,716 米')
  await expect(lab.locator('.st-low')).toBeDisabled()
  await fit(lab)
  if(info.project.use.hasTouch)await west.tap()
  else await west.press('Enter')
  await expect(result(lab)).toHaveText('向西 4.2 千米，高 1,192 米')
  await reach(lab,20).click()
  await expect(result(lab)).toHaveText('向西 12.6 千米，高 2,182 米')
  await expect(lab.locator('.st-change')).toContainText('西侧最高样点高了 990 米，东侧最高样点高了 905 米')
  await lab.locator('.st-tops button').last().click()
  await expect(result(lab)).toHaveText('向东 19.0 千米，高 2,621 米')
  await select(lab).selectOption('1915')
  await expect(alt(lab)).toHaveText(['1,400 米','4,730 米'])
  await expect(result(lab)).toHaveText('向东 12.3 千米，高 3,330 米')
  await select(lab).selectOption('8682')
  await reach(lab,40).click()
  await west.click()
  await expect(alt(lab)).toHaveText(['1,402 米','6,734 米'])
  await expect(result(lab)).toHaveText('向西 32.2 千米，高 5,332 米')
  await lab.getByRole('button',{name:'设为基点'}).click()
  await expect(select(lab)).toHaveValue('9004')
  await expect(result(lab)).toHaveText('向东 0.1 千米，低 43 米')
  await expect(west).toContainText('低 35 米')
  await lab.locator('.st-low').click()
  await expect(select(lab)).toHaveValue('8682')
  await fit(lab)
  await lab.getByRole('button',{name:'恢复初始设置'}).click()
  await expect(select(lab)).toHaveValue('5005')
  await expect(reach(lab,5)).toHaveAttribute('aria-pressed','true')
})

test('Sichuan to Tibet: oriented sliders, endpoints, manual picks and map links',async({page},info)=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page)
  if(page.viewportSize()!.width===390)await page.setViewportSize({width:320,height:568})
  await full(lab).press('Home')
  await expect(select(lab)).toHaveValue('12631')
  await expect(lab.locator('.st-tops button').first()).toBeDisabled()
  await reach(lab,20).click()
  await expect(alt(lab)).toHaveText(['3,649 米','3,738 米'])
  await fit(lab)
  await full(lab).press('End')
  await expect(select(lab)).toHaveValue('0')
  await expect(lab.locator('.st-tops button').last()).toBeDisabled()
  await expect(alt(lab)).toHaveText(['500 米','515 米'])
  await full(lab).press('ArrowLeft')
  await expect(full(lab)).toHaveAttribute('aria-valuetext',/距成都 0.1 千米/)
  await expect(select(lab)).toHaveValue('')
  const map=lab.locator('.st-map')
  const bounds=(await map.boundingBox())!
  const position={x:Math.round(bounds.width*.5722),y:Math.round(bounds.height*.61)}
  if(info.project.use.hasTouch)await map.tap({position})
  else await map.click({position})
  expect(Math.abs(Number(await full(lab).getAttribute('aria-valuenow'))-(12631-5005))).toBeLessThan(65)
  await select(lab).selectOption('5005')
  await reach(lab,5).click()
  if(info.project.use.hasTouch)await detail(lab).tap()
  else await detail(lab).click()
  await expect(result(lab)).toHaveText('两点重合')
  await detail(lab).press('ArrowLeft')
  await expect(result(lab)).toContainText('向西 0.1 千米')
  await lab.getByRole('button',{name:'对照点向东移一个样点'}).click()
  await expect(result(lab)).toHaveText('两点重合')
  await detail(lab).press('End')
  await expect(result(lab)).toContainText('向东 5.0 千米')
  await expect(lab.getByRole('button',{name:'对照点向东移一个样点'})).toBeDisabled()
  await lab.locator('summary').click()
  const links=await lab.locator('.st-coords').evaluateAll(nodes=>nodes.map(n=>(n as HTMLAnchorElement).href))
  expect(links).toHaveLength(3)
  const hash=(n:number)=>new URLSearchParams(new URL(links[n]).hash.slice(1))
  expect([hash(0).get('lng'),hash(0).get('lat')]).toEqual(['99.010706','29.771517'])
  expect(Number(hash(1).get('lng'))).toBeGreaterThan(99.01)
  expect(JSON.parse(hash(2).get('points')!)).toEqual([{name:'成都',coordinate:[104.06807,30.67195]},...examples.chuanzang])
  await fit(lab)
})

test('Sichuan to Tibet: share and restore exact sample indices, reject an out-of-range comparison',async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(text:string)=>document.documentElement.dataset.saved=text}}))
  const lab=await open(page)
  await reach(lab,20).click()
  await lab.locator('.st-tops button').first().click()
  await detail(lab).press('ArrowLeft')
  await page.locator('.app '+chapter+' .reading-lab-share button').click()
  const url=new URL((await page.locator('html').getAttribute('data-saved'))!)
  expect(url.hash).toBe(chapter)
  const state={base:5005,reach:20,pick:5132}
  expect(JSON.parse(url.searchParams.get('lab')!)).toEqual([1,'sichuan-tibet',{'sichuan-tibet':state}])
  await select(lab).selectOption('8682')
  await page.reload()
  await expect(select(lab)).toHaveValue('8682')
  await expect(reach(lab,20)).toHaveAttribute('aria-pressed','true')
  const other=await context.newPage()
  try{
    const shared=await open(other,url.href)
    await expect(select(shared)).toHaveValue('5005')
    await expect(reach(shared,20)).toHaveAttribute('aria-pressed','true')
    await expect(detail(shared)).toHaveAttribute('aria-valuenow',String(12631-5132))
    url.searchParams.set('lab',JSON.stringify([1,'sichuan-tibet',{'sichuan-tibet':{...state,reach:5}}]))
    const bad=await open(other,url.href)
    await expect(detail(bad)).toHaveAttribute('aria-valuenow',String(12631-4955))
    await expect(reach(bad,5)).toHaveAttribute('aria-pressed','true')
  }finally{await other.close()}
})
