import {expect,test,type Locator,type Page} from '@playwright/test'

const chapter='#paired-terms'
const path='/topics/china-seasons/?activity=1'
const city=(lab:Locator)=>lab.getByRole('combobox',{name:'选择地点'})
const pair=(lab:Locator,n:number)=>lab.locator('.cst-pairs button').nth(n)
const sun=(lab:Locator)=>lab.locator('.cst-sun b')
const values=(lab:Locator)=>lab.locator('.cst-temps strong')
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'season experiment page errors').toEqual([]))

async function open(page:Page,url=path+chapter){
  await page.goto(url)
  const lab=page.locator('.app '+chapter+' .cst-lab')
  await expect(lab).toBeVisible()
  await expect(city(lab).locator('option')).toHaveCount(10)
  await expect(lab.locator('.cst-pairs button')).toHaveCount(5)
  return lab
}

async function fit(lab:Locator){
  const result=await lab.evaluate(root=>{
    const container=root.getBoundingClientRect()
    const curve=root.querySelector('.cst-curve')!.getBoundingClientRect()
    const [first,second]=Array.from(root.querySelectorAll('.cst-spot b')).map(e=>e.getBoundingClientRect())
    const over=Array.from(root.querySelectorAll('button,select,.cst-temps>div,.cst-sun span,.cst-answer')).filter(e=>{
      const b=e.getBoundingClientRect()
      return e.scrollWidth>e.clientWidth+1||b.left<container.left||b.right>container.right||
        (e.matches('button,select')&&b.height<43)
    }).map(e=>e.textContent)
    return {over,extra:root.scrollWidth-root.clientWidth,
      fit:first.left>=curve.left-1&&second.right<=curve.right+1&&first.right<second.left}
  })
  expect(result).toEqual({over:[],extra:0,fit:true})
}

test('China seasons: equinox and paired terms, high and tropical latitudes',async({page},info)=>{
  const assets:string[]=[]
  page.on('request',r=>{if(/eastern[^/]*\.bin/.test(r.url()))assets.push(r.url())})
  const lab=await open(page)
  await expect(city(lab)).toHaveValue('beijing')
  await expect(sun(lab)).toHaveText(['赤道','50.1°','12 小时 00 分'])
  await expect(values(lab)).toHaveText(['7.1℃','20.8℃'])
  await expect(lab.locator('.cst-answer')).toContainText('13.7℃')
  await fit(lab)
  await city(lab).selectOption('mohe')
  if(info.project.use.hasTouch)await pair(lab,0).tap()
  else await pair(lab,0).press('Enter')
  await expect(sun(lab)).toHaveText(['南纬 16.3°','20.7°','8 小时 57 分'])
  await expect(values(lab)).toHaveText(['−21.3℃','−16.6℃'])
  await fit(lab)
  await pair(lab,4).press('Space')
  await expect(sun(lab)).toHaveText(['北纬 22.6°','59.6°','16 小时 28 分'])
  await expect(values(lab)).toHaveText(['15.8℃','18.4℃'])
  await fit(lab)
  await city(lab).selectOption('sanya')
  await expect(values(lab)).toHaveText(['28.2℃','27.9℃'])
  await expect(lab.locator('.cst-answer')).toContainText('冷 0.3℃')
  await pair(lab,3).click()
  await expect(values(lab)).toHaveText(['27.6℃','27.6℃'])
  await expect(lab.locator('.cst-answer')).toContainText('不到 0.1℃')
  await lab.getByRole('button',{name:'恢复初始设置'}).click()
  await expect(city(lab)).toHaveValue('beijing')
  await expect(pair(lab,1)).toHaveAttribute('aria-pressed','true')
  expect(assets).toEqual([])
})

test('China seasons: sharing preserves just one pair and one city',async({page,context})=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(text:string)=>document.documentElement.dataset.saved=text}}))
  const lab=await open(page)
  if(page.viewportSize()!.width===390)await page.setViewportSize({width:320,height:568})
  await city(lab).selectOption('harbin')
  for(let i=0;i<5;i++){
    await pair(lab,i).click()
    await expect(pair(lab,i)).toHaveAttribute('aria-pressed','true')
    await fit(lab)
  }
  await lab.locator('summary').click()
  await expect(lab.locator('details')).toContainText('黄赤交角')
  await expect(lab.locator('a[href*="figshare.com"]')).toBeVisible()
  await page.locator('.app '+chapter+' .reading-lab-share button').click()
  const url=new URL((await page.locator('html').getAttribute('data-saved'))!)
  expect(url.hash).toBe(chapter)
  const state={pair:4,city:'harbin'}
  expect(JSON.parse(url.searchParams.get('lab')!)).toEqual([1,'china-seasons',{'china-seasons':state}])
  await pair(lab,2).click()
  await page.reload()
  await expect(city(lab)).toHaveValue('harbin')
  await expect(pair(lab,2)).toHaveAttribute('aria-pressed','true')
  const other=await context.newPage()
  try{
    const shared=await open(other,url.href)
    await expect(city(shared)).toHaveValue('harbin')
    await expect(pair(shared,4)).toHaveAttribute('aria-pressed','true')
    url.searchParams.set('lab',JSON.stringify([1,'china-seasons',{'china-seasons':{...state,pair:5}}]))
    const bad=await open(other,url.href)
    await expect(city(bad)).toHaveValue('beijing')
    await expect(pair(bad,1)).toHaveAttribute('aria-pressed','true')
  }finally{await other.close()}
})
