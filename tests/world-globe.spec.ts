import {expect, test, type Locator, type Page} from '@playwright/test'

const landPath='/topics/world-continents/#continents-boundaries'
const seaPath='/topics/world-oceans/#southern'
const button=(lab:Locator,name:string)=>lab.getByRole('button',{name,exact:true})
const range=(lab:Locator,name:string)=>lab.getByRole('slider',{name,exact:true})
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',error=>errors.push(error.message))
})
test.afterEach(()=>expect(errors,'world globe errors').toEqual([]))

async function open(page:Page,ocean:boolean) {
  await page.goto(ocean?seaPath:landPath)
  const lab=page.locator(ocean?'#southern .wg-ocean':'#continents-boundaries .wg-continent')
  await expect(lab).toBeVisible()
  await lab.scrollIntoViewIfNeeded()
  await expect(lab.locator('canvas[data-ready=true]')).toHaveCount(1)
  await expect(lab.locator('h3')).toHaveText(ocean?'沿哪条纬线，海水能绕地球一圈？':'转到哪里，眼前的陆地最多？')
  return lab
}

async function fits(lab:Locator){
  const overflow=await lab.evaluate(element=>{
    const body=element.closest('.reading-body')!
    const bounds=element.getBoundingClientRect()
    return {reading:body.scrollWidth-body.clientWidth,lab:element.scrollWidth-element.clientWidth,
      clipped:Array.from(element.querySelectorAll('input,button')).some(control=>{
        const box=control.getBoundingClientRect()
        return box.left<bounds.left || box.right>bounds.right
      })}
  })
  expect(overflow.reading).toBeLessThanOrEqual(1)
  expect(overflow.lab).toBeLessThanOrEqual(1)
  expect(overflow.clipped).toBe(false)
}

test('world globe: compare opposing hemispheres by surface area, then turn the globe',async({page},info)=>{
  const lab=await open(page,false)
  const shares=lab.locator('.wg-portion strong')
  await expect(shares).toHaveText(['37.1%','20.5%'])
  await button(lab,'北半球').click()
  await expect(shares).toHaveText(['39.3%','18.4%'])
  await button(lab,'南半球').click()
  await expect(shares).toHaveText(['18.4%','39.3%'])
  await button(lab,'陆地最多').click()
  await expect(shares).toHaveText(['46.8%','10.8%'])
  await page.reload()
  await expect(range(lab,'中心纬度')).toHaveValue('41')
  await expect(range(lab,'中央经线')).toHaveValue('2')
  await button(lab,'翻到背面').click()
  await expect(shares).toHaveText(['10.8%','46.8%'])
  await expect(lab.locator('.wg-finding')).toContainText('太平洋')
  await button(lab,'还原地球仪').click()
  const globe=range(lab,'转动半球地球仪')
  await globe.press('ArrowUp')
  await globe.press('Shift+ArrowRight')
  await expect(range(lab,'中心纬度')).toHaveValue('31')
  await expect(range(lab,'中央经线')).toHaveValue('110')
  const box=(await globe.boundingBox())!
  const position={x:box.width*.5,y:box.height*.75}
  if(info.project.use.hasTouch)await globe.tap({position})
  else await globe.click({position})
  expect(Math.abs(Number(await range(lab,'中心纬度').inputValue())-1)).toBeLessThanOrEqual(2)
  await lab.locator('summary').click()
  await expect(lab.getByRole('link',{name:/全球变化数据学报/})).toHaveAttribute('href',/^https:\/\//)
  await fits(lab)
})

test('world globe: latitude cuts, continuous sea across the date line and real coast crossings',async({page})=>{
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  const lab=await open(page,true)
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  const numbers=lab.locator('.wg-numbers b')
  await expect(numbers).toHaveText(['20,015 千米','20,015 千米','20,015 千米'])
  await expect(lab.locator('.wg-next')).toHaveText('沿线没有遇到陆地')
  await button(lab,'南纬 55°').click()
  await expect(numbers).toHaveText(['22,960 千米','22,752 千米','22,665 千米'])
  await expect(lab.locator('.wg-belt i')).toHaveCount(5)
  await button(lab,'下一段陆地').click()
  await expect(lab.locator('.wg-point b')).toContainText('陆地')
  const landLongitude=await range(lab,'沿纬线选择经度').inputValue()
  await page.reload()
  await expect(range(lab,'所选纬线')).toHaveValue('-55')
  await expect(range(lab,'沿纬线选择经度')).toHaveValue(landLongitude)
  await button(lab,'下一段海面').click()
  await expect(lab.locator('.wg-point b')).toContainText('海面')
  await button(lab,'南纬 65°').click()
  await expect(numbers).toHaveText(['16,917 千米','16,835 千米','16,828 千米'])
  await button(lab,'北纬 60°').click()
  await expect(numbers).toHaveText(['20,015 千米','8,139 千米','2,328 千米'])
  await button(lab,'换到南半球').click()
  await expect(numbers).toHaveText(['20,015 千米','20,015 千米','20,015 千米'])
  await range(lab,'所选纬线').press('End')
  await expect(lab.locator('.wg-finding')).toContainText('北冰洋')
  await range(lab,'沿纬线选择经度').press('Home')
  await expect(lab.locator('.wg-point b')).toHaveText('180° · 海面')
  await lab.locator('summary').click()
  await expect(lab.getByRole('link',{name:/澳大利亚南极计划/})).toHaveAttribute('href',/^https:\/\//)
  await fits(lab)
})

test('world globe: coastlines remain interactive without canvas rendering',async({page})=>{
  await page.addInitScript(()=>{
    const native=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,...args:unknown[]){
      if(this.classList.contains('wg-earth'))return null
      return Reflect.apply(native,this,args)
    } as typeof native
  })
  await page.goto(seaPath)
  const lab=page.locator('#southern .wg-ocean')
  const path=lab.locator('svg.wg-earth path')
  await expect(path).toHaveAttribute('d',/^M/)
  const first=await path.getAttribute('d')
  await button(lab,'北纬 60°').click()
  await expect(path).not.toHaveAttribute('d',first!)
  await expect(lab.locator('.wg-numbers b').last()).toHaveText('2,328 千米')
  await fits(lab)
})
