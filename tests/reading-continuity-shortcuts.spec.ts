import {expect,test,type Locator,type Page} from '@playwright/test'
import {articleReady,renderFrames} from './map-readiness'
import {readFileSync} from 'node:fs'
function sourceCount(id:string):number{
  return JSON.parse(readFileSync('public/reading/topics/'+id+'.json','utf8')).sources.length
}

test.use({reducedMotion:'reduce'})

const nearTop=async(target:Locator)=>{
  await expect(target).toBeInViewport()
  await expect.poll(()=>target.evaluate(el=>{
    const panel=el.closest('.reading-body')!
    const top=el.getBoundingClientRect().top-panel.getBoundingClientRect().top
    // A tall screen can already contain the rest of the bibliography.
    return top>0?Math.min(top,panel.scrollHeight-panel.clientHeight-panel.scrollTop):Math.abs(top)
  })).toBeLessThan(38)
}
async function rotate(page:Page){
  const {width,height}=page.viewportSize()!
  await page.setViewportSize({width:height,height:width})
  await renderFrames(page)
}

test('an activity inside a continuation is reachable directly from the title',async({page})=>{
  for(const [id,section] of [['world-polar-comparison','section-4'],['china-rivers','china-water-journey-section-3']]){
    await page.goto('/topics/'+id+'/')
    await articleReady(page,id)
    const jump=page.getByRole('link',{name:/^直达互动/})
    await expect(jump).toHaveAttribute('href','/topics/'+id+'/?activity=1#'+section)
    await jump.press('Enter')
    const target=page.locator('#'+section+' .activity-anchor')
    await expect(target).toBeFocused()
    await expect(target.locator('.reading-lab-share button')).toBeAttached()
    await nearTop(target)
    await page.reload()
    await articleReady(page,id)
    await nearTop(target)
  }
})

test('the article menu lands on the selected experiment without loading earlier labs',async({page})=>{
  const assets:string[]=[]
  page.on('request',request=>assets.push(request.url()))
  await page.goto('/topics/world-oceans/')
  await articleReady(page,'world-oceans')
  const menu=page.locator('.reading-meta button')
  await menu.click()
  await expect(menu).toHaveAttribute('aria-expanded','true')
  const globe=page.locator('#southern .activity-anchor')
  await page.locator('header .reading-quick-list a[href$="#southern"]').click()
  await expect(globe.locator('.reading-lab-share button')).toBeAttached()
  await nearTop(globe)
  await expect(globe).toBeFocused()
  expect(assets.filter(url=>/\/(EnsoHistory|Seafloor)[.-]/.test(url))).toEqual([])
  const select=page.getByRole('combobox',{name:'跳转专题章节'})
  if(await select.isVisible()){
    await select.selectOption('activity:atlantic')
  }else await page.locator('.reading-toc-links a[href$="#atlantic"]').press('Enter')
  const section=page.locator('#atlantic .activity-anchor')
  await expect(section.locator('.reading-lab-share button')).toBeAttached()
  await expect(section).toBeFocused()
  await nearTop(section)
  await expect(page.locator('#pacific .reading-lab-start')).toBeAttached()
})

test('a particular reference survives reload, rotation, sharing to another tab and return from the directory',async({context,page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async(url:string)=>{document.documentElement.dataset.copy=url}}}))
  await page.goto('/topics/china-provinces/')
  await articleReady(page,'china-provinces')
  const menu=page.locator('.reading-meta a[href$="#sources"]')
  await menu.press('Enter')
  const details=page.locator('.article-sources details')
  await expect(details).toHaveAttribute('open','')
  await expect(details.locator('summary')).toBeFocused()
  await expect(details.locator('summary')).toBeInViewport()
  const row='[data-reading-anchor="source-103"]'
  const source=page.locator(row)
  await source.evaluate(el=>el.scrollIntoView({block:'start'}))
  await renderFrames(page)
  await page.reload()
  await articleReady(page,'china-provinces')
  await expect(details).toHaveAttribute('open','')
  await nearTop(source)
  await rotate(page)
  await nearTop(source)
  await page.getByRole('button',{name:'分享专题阅读'}).click()
  const url=await page.locator('html').getAttribute('data-copy')
  expect(url).toMatch(/\/topics\/china-provinces\/\?source=103#sources$/)
  const other=await context.newPage()
  await other.goto(url!)
  await articleReady(other,'china-provinces')
  await expect(other.locator(row)).toBeFocused()
  await nearTop(other.locator(row))
  await other.close()
  await page.locator('.reading-toolbar').getByRole('button',{name:'主题目录'}).click()
  await page.goBack()
  await articleReady(page,'china-provinces')
  await nearTop(source)
  await details.locator('summary').click()
  await expect(details).not.toHaveAttribute('open','')
  await renderFrames(page)
  await page.reload()
  await articleReady(page,'china-provinces')
  await expect(details).not.toHaveAttribute('open','')
})

test('a direct jump opens a collapsed experiment and retains previous settings',async({page})=>{
  await page.goto('/topics/earth-seasons/#module-time')
  await articleReady(page,'earth-seasons')
  const select=page.getByRole('combobox',{name:'跳转专题章节'})
  const go=async()=>{
    if(await select.isVisible())await select.selectOption('activity:module-seasons')
    else await page.locator('.reading-toc-links a[href$="#module-seasons"]').click()
  }
  const details=page.locator('#module-seasons .reading-lab-disclosure')
  const season=details.getByLabel('季节位置')
  await go()
  await expect(details).toHaveAttribute('open','')
  await season.selectOption('december')
  await details.locator('summary').click()
  await expect(details).not.toHaveAttribute('open','')
  await go()
  await expect(details).toHaveAttribute('open','')
  await expect(season).toHaveValue('december')
})

test('sharing a reference twice keeps its exact number, including the very last row',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async(url:string)=>{document.documentElement.dataset.copy=url}}}))
  for(const [id,number] of [['china-provinces',103],['china-provinces',sourceCount('china-provinces')],['world-polar-comparison',sourceCount('world-polar-comparison')]] as const){
    const url='/topics/'+id+'/?source='+number+'#sources'
    const target=page.locator('[data-reading-anchor="source-'+number+'"]')
    await page.goto(url)
    for(let attempt=0;attempt<2;attempt++){
      await articleReady(page,id)
      await expect(target).toBeFocused()
      await expect(target).toBeInViewport()
      await page.getByRole('button',{name:'分享专题阅读'}).click()
      expect(new URL((await page.locator('html').getAttribute('data-copy'))!).href).toBe(new URL(url,page.url()).href)
      if(!attempt)await page.reload()
    }
  }
  const switcher=page.getByRole('combobox',{name:'跳转专题章节'})
  if(await switcher.isVisible())await switcher.selectOption('introduction')
  else await page.locator('.reading-toc-flat button').first().click()
  await page.locator('.reading-meta a[href$="#sources"]').click()
  await page.getByRole('button',{name:'分享专题阅读'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-copy',/\/topics\/world-polar-comparison\/#sources$/)
})

test('source lookup handles numbering, institutions, keyboard selection and clipboard fallback',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await page.goto('/topics/china-provinces/#sources')
  await articleReady(page,'china-provinces')
  const find=page.getByRole('combobox',{name:'查找资料来源'})
  const results=page.getByRole('listbox',{name:'匹配的来源'})
  await find.fill('不存在的资料')
  await expect(page.getByText('没找到这项来源')).toBeVisible()
  await find.press('Escape')
  await expect(find).toHaveValue('')
  await expect(find).toBeFocused()
  await find.fill('国家统计局')
  await expect(results.getByRole('option')).toHaveCount(2)
  await find.press('ArrowDown')
  await expect(results.locator('[aria-selected=true]')).toContainText('125')
  await find.press('Enter')
  const row=page.locator('[data-reading-anchor="source-125"]')
  await expect(row).toBeFocused()
  await expect(row).toBeInViewport()
  await expect(results).toHaveCount(0)
  const share=page.getByRole('button',{name:'分享第 124 项来源'})
  await share.press('Enter')
  const dialog=page.getByRole('dialog')
  await expect(dialog.locator('input')).toHaveValue(/\/topics\/china-provinces\/\?source=124#sources$/)
  await dialog.getByRole('button',{name:'关闭'}).click()
  await expect(share).toBeFocused()
  await find.fill('第１０３项')
  await results.getByRole('option').filter({hasText:'英歌舞'}).click()
  await expect(page.locator('[data-reading-anchor="source-103"]')).toBeFocused()
  await page.reload()
  await articleReady(page,'china-provinces')
  await nearTop(page.locator('[data-reading-anchor="source-103"]'))
  await expect(page.locator('.article-sources a')).toHaveCount(sourceCount('china-provinces'))
})
