import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady} from './map-readiness'

test.use({reducedMotion:'reduce'})
const issues:string[]=[]
test.beforeEach(({page})=>{
  issues.length=0
  page.on('pageerror',error=>issues.push(error.message))
})
test.afterEach(()=>expect(issues).toEqual([]))
const section=(page:Page,id:string)=>page.locator('.app [data-reading-section="'+id+'"] .activity-anchor')
const pick=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
async function openLab(page:Page,id:string){
  const article=id.startsWith('world-')?'world-rivers':'water-cycle'
  await page.goto('/topics/'+article+'/?activity=1#'+id)
  await articleReady(page,article)
  const lab=section(page,id)
  await expect(lab.locator('.reading-experiment[aria-label]')).toBeInViewport()
  return lab
}
async function layout(lab:Locator){
  await expect.poll(()=>lab.evaluate(root=>{
    const bad:string[]=[]
    for(const el of Array.from(root.querySelectorAll<HTMLElement>('.ws-lab, .ws-grid span, .ws-x, .ws-lab button, .ws-lab input'))){
      if(!el.clientWidth)continue
      const box=el.getBoundingClientRect()
      if(box.left<0||box.right>innerWidth+1||el.scrollWidth>el.clientWidth+2)bad.push(el.innerText.slice(0,20))
      if(el.matches('.ws-grid span,.ws-x')&&box.height>parseFloat(getComputedStyle(el).fontSize)*1.8)bad.push('wrapped '+el.innerText)
      if(el.matches('button,input')&&box.height<43.9)bad.push('small '+el.innerText)
    }
    if(root.querySelector('.reading-experiment')!.getBoundingClientRect().bottom>root.querySelector('.reading-lab-share button')!.getBoundingClientRect().top)bad.push('overlap')
    return bad
  })).toEqual([])
}

test('rain budget: changing the time, initial deficit and loss rate conserves 60 mm',async({page})=>{
  const lab=await openLab(page,'section-2')
  await layout(lab)
  const records=lab.locator('dd')
  await expect(records).toHaveText(['20 毫米','13.33 毫米','26.67 毫米'])
  await expect(lab.locator('.ws-observation')).toContainText('40 分钟')
  await pick(lab,'6 小时').click()
  await expect(records).toHaveText(['20 毫米','40 毫米','0 毫米'])
  await pick(lab,'半小时').click()
  await expect(records).toHaveText(['20 毫米','3.33 毫米','36.67 毫米'])
  await pick(lab,'不透水路面').click()
  await expect(records).toHaveText(['0 毫米','0 毫米','60 毫米'])
  await lab.getByRole('slider').first().press('End')
  await expect(records).toHaveText(['60 毫米','0 毫米','0 毫米'])
  await lab.getByRole('slider').first().press('Home')
  await lab.getByRole('slider').last().press('End')
  await expect(records).toHaveText(['0 毫米','30 毫米','30 毫米'])
  await page.reload()
  await expect(records).toHaveText(['0 毫米','30 毫米','30 毫米'])
  await pick(lab,'重置').click()
  await expect(lab.getByRole('slider').first()).toHaveValue('20')
  await lab.locator('summary').click()
  await expect(lab.locator('details a')).toHaveCount(2)
})

test('baseflow: compare daily supply and storage at equal times, tap the chart and step by keyboard',async({page},info)=>{
  const lab=await openLab(page,'section-3')
  await layout(lab)
  const readout=lab.locator('.ws-pair')
  await expect(readout.locator('b')).toHaveText(['206.3 立方米','56.13 立方米'])
  await pick(lab,'3 天').click()
  await expect(readout.locator('small').nth(1)).toContainText('500 立方米')
  await pick(lab,'12 天').click()
  await expect(readout.locator('small').nth(1)).toContainText('62.5 立方米')
  await expect(readout.locator('small').nth(3)).toContainText('500 立方米')
  await expect(lab.locator('.ws-reading p')).toContainText('乙河得到的水更多')
  const chart=lab.locator('.ws-plot')
  const box=(await chart.boundingBox())!
  const position={x:box.width/2,y:box.height/2}
  if(info.project.use.hasTouch)await chart.tap({position})
  else await chart.click({position})
  const slider=lab.getByRole('slider')
  await expect(slider).toHaveValue('30')
  await slider.press('End')
  await expect(readout.locator('b').first()).toContainText('不足 0.01')
  await slider.press('Home')
  await expect(lab.locator('.ws-reading p')).toContainText('甲河得到的水更多')
})

test('lake: an open lake may get saltier, a share reproduces both controls, and outflow can remove all new salt',async({page,context})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async(value:string)=>{document.documentElement.dataset.link=value},
  }}))
  const lab=await openLab(page,'world-lakes-section-2')
  await layout(lab)
  const values=lab.locator('.ws-pair b')
  await expect(values).toHaveText(['0.323 克／升','0.6 克／升'])
  await pick(lab,'全部流出').click()
  await lab.getByRole('slider').last().press('End')
  await expect(values).toHaveText(['0.2 克／升','2.2 克／升'])
  await pick(lab,'全部蒸发').click()
  await expect(values).toHaveText(['2.2 克／升','2.2 克／升'])
  await expect(lab.locator('.ws-reading p')).toContainText('带走 0 吨')
  await lab.locator('.reading-lab-share button').click()
  await expect(page.locator('html')).toHaveAttribute('data-link',/lab=/)
  const url=new URL((await page.locator('html').getAttribute('data-link'))!)
  expect(JSON.parse(url.searchParams.get('lab')!)[2]).toEqual({'lake-evap':100,'lake-years':50})
  const other=await context.newPage()
  await other.goto(url.href)
  await expect(section(other,'world-lakes-section-2').locator('.ws-pair b')).toHaveText(['2.2 克／升','2.2 克／升'])
  await other.close()
  await lab.getByRole('slider').last().press('Home')
  await expect(values).toHaveText(['0.2 克／升','0.2 克／升'])
})

test('rainfall in four study cells is compared as monthly climate, distinct from the rainfall example',async({page})=>{
  const lab=await openLab(page,'module-case-tarim-river')
  await expect(lab.getByRole('slider')).toHaveValue('6')
  const values=lab.locator('.cr-month-readout')
  await expect(values).toContainText('415.9 mm')
  await expect(values).toContainText('9.6 mm')
  await pick(lab,'长江与青海湖').click()
  await expect(values).toContainText('170.8 mm')
  await expect(values).toContainText('66.0 mm')
  await lab.getByRole('slider').press('ArrowRight')
  await expect(values).toContainText('225.5 mm')
  await page.reload()
  await expect(lab.getByRole('combobox',{name:'地点 B'})).toHaveValue('qinghai-lake')
  await expect(values).toContainText('86.4 mm')
})

test('narrow dark articles keep scale ticks on one line and actions in bounds',async({page})=>{
  await page.emulateMedia({colorScheme:'dark'})
  await page.setViewportSize({width:320,height:658})
  for(const id of ['section-2','section-3','world-lakes-section-2']){
    const lab=await openLab(page,id)
    await layout(lab)
  }
})
