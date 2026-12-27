import assert from 'node:assert/strict'
import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady,baseReady,renderFrames} from './map-readiness'
import {all,decode,estimate,valid,widths} from '../src/components/reading-labs/AustraliaCoastModel'
import model from '../data/reading/explore/australia-coast.json' with {type:'json'}
import study from '../data/reading/field-studies/australia-coast.json' with {type:'json'}

const route='/topics/australia-coast/?activity=1#coast-band'
const readings=(lab:Locator)=>lab.locator('.au-measure strong')
const control=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
test.use({reducedMotion:'reduce'})

test('every circle combination partitions both populations and areas and preserves the rainfall sample',()=>{
  const bytes=decode()
  assert.equal(bytes.length,model.picture.width*model.picture.height)
  for(const v of bytes)assert(v===255||((v&15)<=widths.length&&((v>>4)&7)<=model.picture.thresholds.length))
  assert.equal(all,31)
  for(let omit=0;omit<=all;omit++){
    let last=0
    for(const km of widths){
      const {people,surface}=estimate(km,omit)
      assert(people.share>last&&people.share<=1&&surface.share>0&&surface.share<1)
      assert.equal(people.total,estimate(10,omit).people.total)
      assert.equal(surface.total,estimate(10,omit).surface.total)
      last=people.share
    }
  }
  assert(estimate(10,all).people.share>estimate(10).people.share)
  assert(estimate(50,all).people.share<estimate(50).people.share)
  assert(!valid({km:5,omit:0,dry:false})&&!valid({km:50,omit:32,dry:true})&&!valid({km:10,omit:1.5,dry:true}))
  const rainfall=study.article.sections.find(s=>s.id==='dry-centre')!.visuals![0]
  assert.deepEqual(rainfall.rows.map(row=>Array.isArray(row)&&row.slice(1).map(Number)),
    model.rain.map(row=>[row.monthly[0],row.monthly[6],row.monthly.reduce((sum,v)=>sum+v,0)].map(Math.round)))
})

async function fits(lab:Locator){
  await expect.poll(()=>lab.evaluate(e=>{
    const body=e.closest('.reading-body')!
    return body.scrollWidth<=body.clientWidth+1&&e.scrollWidth<=e.clientWidth+1&&
      Array.from(e.querySelectorAll('button')).every(b=>b.getBoundingClientRect().height>=39)
  })).toBe(true)
}
async function open(page:Page,url=route){
  await page.goto(url)
  await articleReady(page,'australia-coast')
  const lab=page.locator('.app #coast-band .au-lab')
  await expect(lab).toBeVisible()
  await expect(lab).toBeInViewport()
  await fits(lab)
  await expect.poll(()=>lab.locator('.au-map').evaluate(el=>{
    const bounds=el.getBoundingClientRect()
    const labels=Array.from(el.querySelectorAll('text'),t=>t.getBoundingClientRect())
    const body=el.closest('.reading-body')!.getBoundingClientRect()
    return bounds.height<=body.height+1&&labels.length===8&&labels.every((a,i)=>
      a.left>=bounds.left&&a.right<=bounds.right&&a.top>=bounds.top&&a.bottom<=bounds.bottom&&
      labels.every((b,j)=>i===j||a.left>=b.right||b.left>=a.right||a.top>=b.bottom||b.top>=a.bottom))
  })).toBe(true)
  return lab
}

const pixels=(lab:Locator)=>lab.locator('canvas').evaluate((el:HTMLCanvasElement)=>{
  const data=el.getContext('2d')!.getImageData(0,0,el.width,el.height).data
  return data.reduce((sum,value,i)=>i%4===0?sum+value:sum,0)
})

test('coastal width resolves the reversal between ten and fifty kilometres by touch or keyboard',async({page,hasTouch})=>{
  const lab=await open(page)
  const values=readings(lab)
  await expect(values).toHaveText(['86.3%','11.3%'])
  const first=await pixels(lab)
  expect(first).toBeGreaterThan(0)
  const slider=lab.getByRole('slider',{name:'海岸带宽度'})
  await slider.press('Home')
  await expect(values).toHaveText(['40.8%','2.9%'])
  expect(await pixels(lab)).not.toBe(first)
  const remove=control(lab,'扣除五圈')
  if(hasTouch)await remove.tap()
  else await remove.press('Enter')
  await expect(values).toHaveText(['43.1%','2.8%'])
  await expect(lab.locator('.au-finding')).toContainText('上升')
  await control(lab,'五圈仍然扣除，改看距海 50 千米内').click()
  await expect(values).toHaveText(['65.1%','11.0%'])
  await control(lab,'五圈仍然扣除，改看距海 10 千米内').click()
  await expect(values).toHaveText(['43.1%','2.8%'])
  await control(lab,'选择 50 千米').click()
  await expect(values).toHaveText(['65.1%','11.0%'])
  await expect(lab.locator('.au-finding')).toContainText('下降')
  await expect(lab.locator('.au-omitted')).toHaveCount(5)
  await control(lab,'扣除悉尼观察圈').click()
  await expect(lab.locator('.au-omitted')).toHaveCount(4)
  await slider.press('End')
  await expect(control(lab,'加宽海岸带')).toBeDisabled()
  await control(lab,'缩窄海岸带').click()
  await expect(slider).toHaveAttribute('aria-valuetext','300 千米')
  await control(lab,'重置海岸带实验').click()
  await expect(values).toHaveText(['86.3%','11.3%'])
  await expect(lab.locator('.au-omitted')).toHaveCount(0)
})

test('climate overlay, selected cities and coastline width travel together in a shared link',async({page,context},info)=>{
  if(info.project.name==='mobile')await page.setViewportSize({width:320,height:710})
  await page.emulateMedia({colorScheme:'dark'})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  const lab=await open(page)
  const start=await pixels(lab)
  await lab.getByRole('button',{name:/叠加干旱气候/}).click()
  expect(await pixels(lab)).not.toBe(start)
  await expect(readings(lab)).toHaveText(['86.3%','11.3%'])
  await control(lab,'选择 100 千米').click()
  await control(lab,'扣除珀斯观察圈').click()
  const result=await readings(lab).allTextContents()
  await lab.locator('summary').click()
  await expect(lab.locator('details')).toContainText('岸线')
  await fits(lab)
  await page.locator('.app #coast-band .reading-lab-share button').click()
  const url=await page.getByRole('dialog',{name:'分享这次实验'}).locator('input').inputValue()
  const other=await context.newPage()
  try{
    const shared=await open(other,url)
    await expect(readings(shared)).toHaveText(result)
    await expect(control(shared,'扣除珀斯观察圈')).toHaveAttribute('aria-pressed','true')
    await expect(shared.getByRole('button',{name:/叠加干旱气候/})).toHaveAttribute('aria-pressed','true')
    await control(shared,'扣除五圈').click()
    await other.reload()
    await expect(shared.locator('.au-omitted')).toHaveCount(5)
    await expect(readings(lab)).toHaveText(result)
  }finally{await other.close()}
})

test('coastal city bars open the right point and Back returns to the article',async({page})=>{
  await page.goto('/topics/australia-coast/#coastal-count')
  await articleReady(page,'australia-coast')
  const section=page.locator('.app #coastal-count')
  await expect(section.locator('.topic-bar')).toHaveCount(4)
  await section.locator('[data-place-id=darwin]').first().click()
  await baseReady(page)
  await expect(page.locator('.topic-reader .knowledge-panel h2')).toHaveText('达尔文')
  await expect(page.locator('.topic-reader .knowledge-panel')).toContainText('拉拉基亚')
  await page.goBack()
  await articleReady(page,'australia-coast')
  await renderFrames(page)
  await expect(section).toBeInViewport()
})
