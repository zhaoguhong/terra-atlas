import {expect, test, type Page, type Locator} from '@playwright/test'

const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const open=async (page:Page,section:string)=>{
  const topic=section==='atlantic'?'world-oceans':'china-near-seas'
  await page.goto('/topics/'+topic+'/?activity=1#'+section)
  const lab=page.locator('#'+section+' .sf-lab')
  await expect(lab).toBeVisible()
  await expect.poll(()=>lab.evaluate(e=>e.getBoundingClientRect().top<window.innerHeight)).toBe(true)
  return lab
}
async function checkWidth(lab:Locator){
  await lab.locator('summary').click()
  await expect(lab.getByRole('link',{name:/ETOPO 2022/})).toHaveAttribute('href','https://doi.org/10.25921/fd45-gt74')
  await expect(lab.locator('details')).toContainText('EGM2008')
  const overflow=await lab.evaluate(el=>{
    const parent=el.closest('.reading-body')!
    return [parent,el,...el.querySelectorAll('button')].some(x=>x.scrollWidth>x.clientWidth+1)
  })
  expect(overflow).toBe(false)
}

test('seafloor: each shelf reaches its reported mean at a different distance',async({page},info)=>{
  const lab=await open(page,'four-seas')
  const slider=lab.getByRole('slider')
  await expect(slider).toHaveAttribute('aria-valuetext',/距西端 362 公里.*水深 114 米/)
  const plot=lab.locator('.sf-plot')
  await plot.evaluate(el=>el.scrollIntoView({block:'center'}))
  const {width}= (await plot.boundingBox())!
  const options={position:{x:width*.1,y:38}}
  if(info.project.use.hasTouch)await plot.tap(options)
  else await plot.click(options)
  expect(Number(await slider.inputValue())).toBeLessThan(48)
  expect(Number(await slider.inputValue())).toBeGreaterThan(40)
  for(const [name,mean,km,reading,max] of [
    ['渤海','18',65,'18','48'],['黄海','44',206,'44','104'],
    ['东海','370',486,'401','1,422'],['南海','1,212',129,'1,266','4,196'],
  ] as const){
    await button(lab,name).click()
    await expect(lab.locator('.sf-key')).toContainText('全海区平均 '+mean+' 米')
    await button(lab,'首次达到平均水深').click()
    await expect(lab.locator('.sf-readout')).toContainText('距西端 '+km+' 公里')
    await expect(lab.locator('.sf-readout b')).toHaveText(reading+' 米')
    await expect(lab.locator('.sf-crossing')).toContainText('前一个样点')
    await slider.press('ArrowLeft')
    await expect(lab.locator('.sf-readout')).toContainText('比平均值浅')
    await button(lab,'剖面最深处').click()
    await expect(lab.locator('.sf-readout b')).toHaveText(max+' 米')
  }
  await checkWidth(lab)
})

test('seafloor: measuring the same distance off each coast updates the two markers together',async({page})=>{
  const lab=await open(page,'taiwan-strait')
  const depths=lab.locator('.sf-two b')
  const slider=lab.getByRole('slider')
  await expect(depths).toHaveText(['水深 106 米','水深 4,766 米'])
  await expect(lab.locator('.sf-mark')).toHaveCount(2)
  await expect(lab.getByRole('link',{name:'定位东侧'})).toHaveAttribute('href',/#lng=121\.89\d+&lat=23\.42500&z=7/)
  await button(lab,'80 公里').click()
  await expect(slider).toHaveAttribute('aria-valuetext','79.2 公里')
  await expect(depths).toHaveText(['水深 49 米','水深 4,902 米'])
  await button(lab,'120 公里').click()
  await expect(depths).toHaveText(['水深 54 米','水深 4,176 米'])
  await slider.press('Home')
  await expect(slider).toHaveValue('0')
  await expect(lab.getByRole('link',{name:'定位西侧'})).toHaveAttribute('href',/#lng=120\.17\d+&lat=23\.42500/)
  await checkWidth(lab)
})

test('seafloor: compare trench and spreading ridge profiles on a common depth scale',async({page})=>{
  const lab=await open(page,'atlantic')
  await expect(lab.locator('.sf-ends')).toHaveText(['西871 公里东','西3,834 公里东'])
  await button(lab,'剖面最深处').click()
  await button(lab,'剖面最浅处').click()
  await expect(lab.locator('.sf-basin b')).toHaveText(['10,541 米','2,073 米'])
  await button(lab,'西太平洋').click()
  await expect(lab.locator('.sf-answer')).toContainText('马里亚纳海沟')
  await button(lab,'北大西洋').click()
  await expect(lab.locator('.sf-answer')).toContainText('答对了')
  await checkWidth(lab)
})
