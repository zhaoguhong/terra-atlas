import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady} from './map-readiness'
test.use({reducedMotion:'reduce'})
test.beforeEach(async({page},info)=>{
  if(info.project.name==='mobile')await page.setViewportSize({width:320,height:710})
  if(info.project.name==='mobile-landscape')await page.setViewportSize({width:568,height:320})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async(url:string)=>document.documentElement.dataset.labLink=url}}))
})
async function chapter(page:Page,topic:string,section:string){
  await page.goto('/topics/'+topic.replace(/^map-/,'')+'/?activity=1#'+section)
  await articleReady(page,topic)
  const target=page.locator('.topic-reading-page:not([hidden]) #'+section+' [data-reading-anchor="activity"]')
  await expect(target).toBeInViewport()
  return target
}
async function share(page:Page,lab:Locator){
  await lab.getByRole('button',{name:/^分享这次实验/}).click()
  const url=await page.locator('html').getAttribute('data-lab-link')
  expect(url).toMatch(/activity=1&lab=/)
  return url!
}
async function chart(lab:Locator,count:number){
  const text=lab.locator('.sec-picture text')
  await expect(text).toHaveCount(count)
  const issues=await lab.evaluate(root=>{
    const b=root.getBoundingClientRect()
    const labels=Array.from(root.querySelectorAll('.sec-picture text')).map(el=>el.getBoundingClientRect())
    const overlaps=labels.some((a,i)=>labels.some((c,j)=>j>i&&a.left<c.right&&a.right>c.left&&a.bottom>c.top&&a.top<c.bottom))
    const clipped=labels.some(box=>box.left<b.left-1||box.right>b.right+1)
    return {overlaps,clipped,overflow:root.scrollWidth>root.clientWidth+1}
  })
  expect(issues).toEqual({overlaps:false,clipped:false,overflow:false})
}

test('sections: all twelve plate views replace their labels and preserve the plan view on a shared link',async({page,context})=>{
  const lab=await chapter(page,'landform-processes','uplift')
  const buttons=lab.getByRole('group',{name:'选择板块运动类型'}).locator('button')
  const layers=lab.getByRole('group',{name:'选择观察内容'}).locator('button')
  for(const i of [0,1,2,3]){
    await buttons.nth(i).click()
    for(const j of [0,1,2]){
      await layers.nth(j).click()
      await chart(lab,[4,5,4,4][i])
      await expect(lab.locator('.sec-view b')).toHaveText(i===3?'俯视图':'剖面图')
      await expect(lab.locator('svg circle').first()).toBeVisible({visible:j===2})
    }
  }
  await expect(lab.locator('.sec-picture')).not.toContainText('洋壳')
  const url=await share(page,lab)
  const other=await context.newPage()
  try{
    await other.goto(url)
    await expect(other.locator('.sec-view b')).toHaveText('俯视图')
    await expect(other.locator('.sec-note')).toContainText('浅源地震')
  }finally{await other.close()}
})

test('sections: humidity can change while each type of uplift stays fixed',async({page})=>{
  const lab=await chapter(page,'weather-systems','section-4')
  for(const name of ['冷锋','暖锋','翻越山脉']){
    await lab.getByRole('button',{name,exact:true}).click()
    for(const wet of [true,false]){
      await lab.getByRole('button',{name:wet?'水汽充足':'空气较干'}).click()
      await chart(lab,4)
      await expect(lab.locator('.sec-view')).toContainText(name)
      await expect(lab.locator('.sec-picture path[vector-effect]')).toHaveCount(wet?1:0)
    }
  }
  await page.reload()
  await expect(lab.locator('.sec-view')).toContainText('翻越山脉')
  await expect(lab.getByRole('button',{name:'空气较干'})).toHaveAttribute('aria-pressed','true')
})

test('sections: share a particular snow map without downloading any other months',async({page,context})=>{
  const lab=await chapter(page,'earth-seasons','section-3')
  await lab.getByRole('button',{name:'逐月观察全球积雪'}).click()
  const dialog=page.getByRole('dialog',{name:'一年中的积雪'})
  await dialog.getByRole('combobox').selectOption({label:'东北亚'})
  await dialog.getByRole('slider').press('End')
  await dialog.getByRole('button',{name:'关闭积雪地图'}).click()
  const url=await share(page,lab)
  const other=await context.newPage()
  try{
    const frames:string[]=[]
    other.on('request',req=>{if(req.url().includes('/season-snow/'))frames.push(req.url())})
    await other.goto(url)
    await expect(other.locator('.snow-summary')).toContainText('12 月 · 东北亚')
    expect(frames).toHaveLength(0)
    await other.getByRole('button',{name:'逐月观察全球积雪'}).click()
    await expect(other.getByRole('img',{name:'东北亚 · 2024年12月平均积雪覆盖率'})).toBeVisible()
    expect(frames).toHaveLength(1)
    expect(frames[0]).toContain('2024-12.png')
  }finally{await other.close()}
})

test('sections: the Sichuan comparison keeps its split through a retry, reopen and share',async({page,context})=>{
  const lab=await chapter(page,'map-population','map-population-module-module-2')
  const open=lab.getByRole('button',{name:'对照四川盆地的地形与人口'})
  const dialog=page.getByRole('dialog',{name:'四川盆地 · 地形与人口'})
  const tiles:string[]=[]
  page.on('request',req=>{if(/\/(terrain|population)\/\d+\/\d+\/\d+\.(png|jpg)/.test(req.url()))tiles.push(req.url())})
  await page.route('**/population/*/*/*.png',route=>route.abort(),{times:1})
  await open.click()
  await dialog.getByRole('slider').press('Home')
  await dialog.getByRole('slider').press('ArrowRight')
  await dialog.getByRole('button',{name:'重新加载对照图'}).click()
  await expect.poll(()=>dialog.locator('img').evaluateAll(els=>els.every(el=>(el as HTMLImageElement).naturalWidth>0))).toBe(true)
  expect(tiles.filter(url=>url.includes('/terrain/'))).toHaveLength(1)
  expect(tiles.filter(url=>url.includes('/population/'))).toHaveLength(2)
  await expect(dialog.getByRole('slider')).toHaveValue('1')
  await dialog.getByRole('button',{name:'关闭地形与人口对照'}).click()
  const url=await share(page,lab)
  await open.click()
  await expect(dialog.getByRole('slider')).toHaveValue('1')
  const other=await context.newPage()
  try{
    await other.goto(url)
    await other.getByRole('button',{name:'对照四川盆地的地形与人口'}).click()
    await expect(other.getByRole('dialog').getByRole('slider')).toHaveValue('1')
  }finally{await other.close()}
})
