import {expect,test,type Locator,type Page} from '@playwright/test'

const path='/topics/nile-desert/?activity=1'
const section='#flood-pulse'
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const months=(lab:Locator)=>lab.getByRole('slider',{name:'选择月份'})
const years=(lab:Locator)=>lab.getByRole('combobox',{name:'选择记录年份'})
const readings=(lab:Locator)=>lab.locator('.nd-station strong')
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',e=>errors.push(e.message))
})
test.afterEach(()=>expect(errors,'Nile activity errors').toEqual([]))

async function open(page:Page,url=path+section){
  await page.goto(url)
  const lab=page.locator('.app '+section+' .nd-lab')
  await expect(lab).toBeVisible()
  await expect(lab.locator('.nd-columns i')).toHaveCount(24)
  await expect(lab.locator('.nd-map img')).toHaveJSProperty('naturalWidth',400)
  await expect(lab.locator('.nd-map .nd-main')).toHaveAttribute('d',/^M.{500}/)
  return lab
}

async function fit(lab:Locator){
  const result=await lab.evaluate(root=>{
    const body=root.closest('.reading-body')!
    const bounds=root.getBoundingClientRect()
    const map=root.querySelector('.nd-map')!.getBoundingClientRect()
    const labels=Array.from(root.querySelectorAll('.nd-map span')).map(t=>t.getBoundingClientRect())
    const overlap=labels.some((a,i)=>labels.slice(i+1).some(b=>
      a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top))
    const parts=Array.from(root.querySelectorAll('button,input,select,.nd-station,.nd-columns,.nd-map span,.nd-period,.nd-month'))
    const crop=parts.filter(el=>{
      const b=el.getBoundingClientRect()
      if(el.matches('.nd-map span')&&(b.left<map.left||b.right>map.right||b.top<map.top||b.bottom>map.bottom))return true
      return b.left<bounds.left||b.right>bounds.right||el.scrollWidth>el.clientWidth+1||
        el.matches('button,input,select')&&b.height<43
    }).map(el=>[el.className,el.textContent])
    return {extra:Math.max(root.scrollWidth-root.clientWidth,body.scrollWidth-body.clientWidth),crop,overlap}
  })
  expect(result.extra).toBeLessThanOrEqual(1)
  expect(result.crop).toEqual([])
  expect(result.overlap).toBe(false)
}

async function pick(lab:Locator,month:number,touch:boolean){
  const control=months(lab)
  await control.evaluate(el=>el.scrollIntoView({block:'center'}))
  const a=(await control.boundingBox())!,b=(await lab.locator('.nd-columns>div').nth(month-1).boundingBox())!
  const position={x:b.x+b.width/2-a.x,y:a.height/2}
  if(touch)await control.tap({position})
  else await control.click({position})
  await expect(control).toHaveValue(String(month))
}

test('Nile: monthly means reverse at the confluence and 1975 peaks later',async({page},info)=>{
  const lab=await open(page)
  await expect(readings(lab)).toHaveText(['5,227.7','535'])
  await expect(years(lab).locator('option')).toHaveCount(11)
  await fit(lab)
  await pick(lab,4,!!info.project.use.hasTouch)
  await expect(readings(lab)).toHaveText(['168','1,161.8'])
  await expect(months(lab)).toHaveAttribute('aria-valuetext',/4 月.*白尼罗河 1,161.8/)
  await button(lab,'对照 8 月').click()
  await years(lab).selectOption('1975')
  await expect(readings(lab)).toHaveText(['5,936','346'])
  await lab.getByRole('button',{name:/查看青尼罗河的最大月均流量/}).click()
  await expect(readings(lab)).toHaveText(['7,098','952'])
  await expect(months(lab)).toHaveValue('9')
  await months(lab).press('End')
  await expect(readings(lab)).toHaveText(['459','1,377'])
  await button(lab,'下一个月').click()
  await expect(months(lab)).toHaveValue('1')
  await button(lab,'上一个月').click()
  await expect(months(lab)).toHaveValue('12')
  await button(lab,'恢复初始设置').click()
  await expect(years(lab)).toHaveValue('0')
  await expect(months(lab)).toHaveValue('8')
})

test('Nile: main-stem gauges and the same Aswan station across two decades',async({page})=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page)
  await button(lab,'干流两站').click()
  await expect(years(lab).locator('option')).toHaveCount(22)
  await button(lab,'看 1975 年 9 月').click()
  await expect(readings(lab)).toHaveText(['11,419','1,496'])
  await expect(lab.locator('.nd-insight')).toContainText('不能直接算成水库的蓄水量')
  await expect(lab.locator('.nd-map')).toHaveClass(/nd-mode-1/)
  await fit(lab)
  await years(lab).selectOption('-1')
  await expect(readings(lab)).toHaveText(['8,903.9','9,235.7'])
  await button(lab,'青白两河').click()
  await expect(years(lab)).toHaveValue('0')
  await button(lab,'阿斯旺前后').click()
  await expect(years(lab)).toHaveCount(0)
  await expect(readings(lab)).toHaveText(['9,235.7','1,658.8'])
  await button(lab,'对照 7 月').click()
  await expect(readings(lab)).toHaveText(['1,782.1','2,578.2'])
  await lab.locator('summary').click()
  await expect(lab.locator('.nd-notes')).toContainText('阿斯旺已有低坝')
  await expect(lab.locator('.nd-notes a[href*="doi.pangaea.de"]')).toHaveCount(5)
  await fit(lab)
  if(page.viewportSize()!.width===390){
    await page.setViewportSize({width:320,height:568})
    await expect(readings(lab)).toHaveText(['1,782.1','2,578.2'])
    await fit(lab)
  }
})

test('Nile: new shared visit, reading refresh and incompatible record year',async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(text:string)=>document.documentElement.dataset.saved=text}}))
  const lab=await open(page)
  await button(lab,'干流两站').click()
  await years(lab).selectOption('1956')
  await months(lab).press('ArrowRight')
  await expect(readings(lab)).toHaveText(['8,024','7,986'])
  await page.locator('.app '+section+' .reading-lab-share button').click()
  const url=new URL((await page.locator('html').getAttribute('data-saved'))!)
  expect(url.hash).toBe(section)
  const selection={view:1,record:1956,month:9}
  expect(JSON.parse(url.searchParams.get('lab')!)).toEqual([1,'nile-desert',{'nile-desert':selection}])
  await months(lab).press('Home')
  await page.reload()
  await expect(readings(lab)).toHaveText(['1,273','1,336'])
  const other=await context.newPage()
  try{
    const shared=await open(other,url.href)
    await expect(readings(shared)).toHaveText(['8,024','7,986'])
    await expect(years(shared)).toHaveValue('1956')
    const bad=[1,'nile-desert',{'nile-desert':{...selection,view:0}}]
    const fresh=await open(other,path+'&lab='+encodeURIComponent(JSON.stringify(bad))+section)
    await expect(readings(fresh)).toHaveText(['5,227.7','535'])
    await expect(years(fresh)).toHaveValue('0')
  }finally{await other.close()}
})
