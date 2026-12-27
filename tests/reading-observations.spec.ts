import {test,expect,type Page} from '@playwright/test'
import observations from '../data/reading/earth-observations.json' with {type:'json'}

async function openReader(page:Page,slug:string){
  await page.goto('/topics/'+slug+'/')
  const article=page.locator('.app .reading-article')
  await expect(article.locator('h1')).toBeVisible()
  return article
}

test('dated satellite frames switch in place and enlarge the selected observation',async({page},info)=>{
  for(const [slug,id] of [['drylands','tarim-january'],['world-rivers','mamore-1985']]){
    const article=await openReader(page,slug)
    const figure=article.locator('[data-media-id="'+id+'"]')
    const primary=observations.find(item=>item.id===id)!
    const pair=primary.comparison!
    const secondary=observations.find(item=>item.id===pair.otherId)!
    const dates=figure.getByRole('group',{name:pair.title})
    for(const [frame,label] of [[secondary,pair.labels[1]],[primary,pair.labels[0]]] as const){
      const button=dates.getByRole('button',{name:label})
      await button.focus()
      await button.press('Enter')
      await expect(button).toHaveAttribute('aria-pressed','true')
      const image=figure.locator('.reading-image-button img')
      await expect(image).toHaveAttribute('alt',frame.alt)
      await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0?img.currentSrc:'')).toContain(frame.path)
      await figure.getByRole('button',{name:'查看大图：'+frame.title,exact:true}).click()
      await expect(figure.getByRole('dialog').locator('img')).toHaveAttribute('src','/'+frame.path)
      await page.keyboard.press('Escape')
    }
    if(slug==='drylands'){
      await figure.screenshot({path:info.outputPath('tarim-comparison.png')})
      await figure.getByRole('button',{name:'看地图：'+primary.title}).click()
      await expect(figure.locator('canvas')).toBeVisible()
    }
  }
})

test('all new satellite scenes decode at their recorded size in the article',async({page})=>{
  const routes:Record<string,string[]>={'world-continents':['tibet-lakes','larsen-shelf','mamore-2014'],population:['nile-lights'],'world-oceans':['bering-ice'],'weather-systems':['isabel-eye'],'china-near-seas':['yangtze-sediment'],'water-cycle':['tarim-august']}
  for(const [slug,ids] of Object.entries(routes)){
    const article=await openReader(page,slug)
    for(const id of ids){
      const frame=observations.find(item=>item.id===id)!
      const fig=article.locator('[data-media-id="'+id+'"]')
      const img=fig.locator('.reading-image-button img')
      await img.scrollIntoViewIfNeeded()
      await expect.poll(()=>img.evaluate((el:HTMLImageElement)=>[el.naturalWidth,el.naturalHeight])).toEqual([frame.width,frame.height])
      await expect(fig.locator('figcaption a').last()).toHaveAttribute('href',frame.sourceUrl)
    }
  }
})

test('changing a denominator, power, operating hours, latitude and scale changes each result',async({page},info)=>{
  let article=await openReader(page,'religion')
  await article.getByRole('button',{name:'看当地占比'}).click()
  await expect(article.locator('.reading-measures strong')).toHaveText(['10%','50%'])
  await article.getByRole('button',{name:'看社群人数'}).click()
  await expect(article.locator('.reading-measures strong')).toHaveText(['10 万人','5 万人'])
  article=await openReader(page,'energy-industry')
  await article.getByRole('button',{name:'100 兆瓦',exact:true}).click()
  const hours=article.getByRole('slider',{name:/运行时长/})
  await hours.focus()
  await hours.press('End')
  await expect(article.locator('.reading-generation-result strong')).toHaveText('2,400 兆瓦时')
  await hours.press('Home')
  await expect(article.locator('.reading-generation-result strong')).toHaveText('0 兆瓦时')
  await hours.press('ArrowRight')
  await article.getByRole('button',{name:'25 兆瓦',exact:true}).click()
  await expect(article.locator('.reading-generation-result strong')).toHaveText('25 兆瓦时')
  await article.getByRole('region',{name:'电站发电量实验'}).screenshot({path:info.outputPath('generation.png')})
  article=await openReader(page,'earth-seasons')
  await article.getByText('换个纬度，看白昼有多长',{exact:true}).click()
  await article.getByRole('slider',{name:'观察纬度'}).press('End')
  await expect(article.locator('.lab-result strong')).toHaveText('白昼 24.0 小时')
  article=await openReader(page,'earth-map-reading')
  await article.getByText('换个比例尺，量同一段路',{exact:true}).click()
  await article.getByRole('combobox',{name:'纸图比例尺'}).selectOption('100000')
  await expect(article.getByTestId('scale-result')).toHaveText('对应实地 4 千米')
})
