import {expect,test,type Locator,type Page} from '@playwright/test'

const path='/topics/atlantic-winter/?activity=1'
const section='#two-shores'
const controls=(page:Page)=>page.locator(section+' .aw-lab')
const choose=(lab:Locator,part:string)=>lab.getByRole('button',{name:new RegExp(part)})
const wind=(lab:Locator)=>lab.getByRole('slider',{name:'沿北纬 50° 选取风向'})
const months=(lab:Locator)=>lab.getByRole('slider',{name:'选择月份'})
const finding=(lab:Locator)=>lab.locator('.aw-finding b')
const records=(lab:Locator)=>lab.getByRole('cell')
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'Atlantic activity errors').toEqual([]))

async function open(page:Page,url=path+section){
  await page.goto(url)
  const lab=controls(page)
  await expect(lab).toBeVisible()
  await expect(lab.getByRole('slider')).toHaveCount(2)
  await expect(lab.locator('.aw-arrow')).toHaveCount(9)
  return lab
}

async function fit(lab:Locator){
  const result=await lab.evaluate(root=>{
    const body=root.closest('.reading-body')!
    const bounds=root.getBoundingClientRect()
    const map=root.querySelector('.aw-map')!.getBoundingClientRect()
    const kids=Array.from(root.querySelectorAll('button,input,.aw-records>div,.aw-tag,.aw-wind'))
    const crop=kids.filter(el=>{
      const b=el.getBoundingClientRect()
      if(el.matches('.aw-tag')&&(b.left<map.left||b.right>map.right||b.top<map.top||b.bottom>map.bottom))return true
      return b.left<bounds.left||b.right>bounds.right||el.scrollWidth>el.clientWidth+1||
        el.matches('input,button')&&b.height<43
    })
    return {
      extra:Math.max(root.scrollWidth-root.clientWidth,body.scrollWidth-body.clientWidth),
      crop:crop.map(el=>[el.className,el.textContent])
    }
  })
  expect(result.extra).toBeLessThanOrEqual(1)
  expect(result.crop).toEqual([])
}
async function pick(control:Locator,point:Locator,touch:boolean){
  await control.evaluate(el=>el.scrollIntoView({block:'center'}))
  const a=(await control.boundingBox())!,b=(await point.boundingBox())!
  const position={x:b.x+b.width/2-a.x,y:a.height/2}
  if(touch)await control.tap({position})
  else await control.click({position})
}

test('Atlantic: same-row temperatures, monthly contrast and annual ranges reverse inland',async({page},info)=>{
  const lab=await open(page)
  await expect(finding(lab)).toContainText('洛里昂比巴斯克港高 13.4℃')
  await expect(records(lab)).toHaveText(['7.3℃','105 毫米','11.0℃','−6.1℃','152 毫米','23.3℃'])
  await expect(lab.locator('.aw-columns span')).toHaveCount(12)
  await expect(lab.locator('.aw-land')).toHaveAttribute('d',/^M.{5000}/)
  await fit(lab)
  await choose(lab,'下一个月').click()
  await expect(finding(lab)).toContainText('高 14.3℃')
  await pick(months(lab),lab.locator('.aw-columns span').nth(7),!!info.project.use.hasTouch)
  await expect(finding(lab)).toContainText('高 2.0℃')
  await expect(months(lab)).toHaveValue('8')
  await choose(lab,'布达佩斯').click()
  await months(lab).press('ArrowLeft')
  await expect(finding(lab)).toContainText('洛里昂比布达佩斯低 3.6℃')
  await expect(records(lab)).toHaveText(['18.0℃','47 毫米','11.0℃','21.6℃','71 毫米','22.3℃'])
  const bars=await lab.locator('.aw-columns').evaluate(el=>{
    const zero=el.querySelector('.aw-zero')!.getBoundingClientRect().top
    return [...el.querySelectorAll('span i')].map(v=>(v.getBoundingClientRect().top+v.getBoundingClientRect().height/2)-zero)
  })
  expect(bars[0]).toBeLessThan(0)
  expect(bars[6]).toBeGreaterThan(0)
  await months(lab).press('Home')
  await expect(finding(lab)).toContainText('高 7.9℃')
  await choose(lab,'上一个月').click()
  await expect(months(lab)).toHaveValue('12')
  await fit(lab)
})

test('Atlantic: near-surface wind arrows use the direction TO, with a distinct weak resultant',async({page},info)=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page)
  await expect(wind(lab)).toHaveAttribute('aria-valuetext',/西经\s*30°.*向东 5\.53、向北 3\.12/)
  await expect(lab.locator('.aw-active')).toHaveAttribute('transform',/rotate\(-29\./)
  await pick(wind(lab),lab.locator('.aw-arrow').first(),!!info.project.use.hasTouch)
  await expect(wind(lab)).toHaveValue('0')
  await expect(lab.locator('.aw-active')).toHaveAttribute('transform',/rotate\(28\./)
  await expect(lab.locator('.aw-wind')).toContainText('向东 2.86、向南 1.56')
  await pick(months(lab),lab.locator('.aw-columns span').nth(4),!!info.project.use.hasTouch)
  await expect(lab.locator('.aw-active .aw-calm')).toHaveCount(1)
  await expect(lab.locator('.aw-wind')).toContainText('平均风矢量很小')
  await wind(lab).press('End')
  await expect(wind(lab)).toHaveAttribute('aria-valuetext',/东经\s*20°/)
  await choose(lab,'恢复初始设置').click()
  await choose(lab,'戈尔韦').click()
  await expect(finding(lab)).toContainText('高 23.1℃')
  await choose(lab,'都柏林').click()
  await expect(records(lab)).toHaveText(['6.1℃','145 毫米','8.9℃','5.1℃','99 毫米','9.7℃'])
  await lab.locator('summary').click()
  await expect(lab.locator('.aw-notes')).toContainText('NASA')
  await fit(lab)
})

test('Atlantic: article entry, reload and a new link retain only the intended choices',async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(text:string)=>document.documentElement.dataset.saved=text}}))
  const lab=await open(page)
  await choose(lab,'戈尔韦').click()
  await choose(lab,'比得哥什').click()
  await wind(lab).press('ArrowRight')
  await months(lab).press('End')
  await page.locator(section+' .reading-lab-share button').click()
  const url=new URL((await page.locator('html').getAttribute('data-saved'))!)
  expect(url.hash).toBe(section)
  const value={row:1,peer:4,month:12,wind:4}
  expect(JSON.parse(url.searchParams.get('lab')!)).toEqual([1,'atlantic-winter',{'atlantic-winter':value}])
  await months(lab).press('Home')
  await page.reload()
  await expect(finding(lab)).toContainText('戈尔韦较比得哥什高 7.1℃')
  await expect(wind(lab)).toHaveValue('4')
  const other=await context.newPage()
  try{
    const shared=await open(other,url.href)
    await expect(months(shared)).toHaveValue('12')
    await expect(wind(shared)).toHaveValue('4')
    await expect(choose(shared,'比得哥什')).toHaveAttribute('aria-pressed','true')
    const bad=[1,'atlantic-winter',{'atlantic-winter':{...value,wind:9}}]
    const fresh=await open(other,path+'&lab='+encodeURIComponent(JSON.stringify(bad))+section)
    await expect(finding(fresh)).toContainText('洛里昂比巴斯克港高 13.4℃')
  }finally{await other.close()}
  await fit(lab)
})
