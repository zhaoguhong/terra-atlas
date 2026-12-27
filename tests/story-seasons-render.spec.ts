import {expect,test,type Page} from '@playwright/test'

const path = '/explore/seasons/'
const globe = (page:Page) => page.locator('.se-sphere canvas[data-ready="true"]')

// Inspect only this globe. An input burst runs in one browser task so that
// slow test runners do not accidentally space changes hundreds of ms apart.
async function scrub(page:Page,selector:string,values:number[]) {
  return page.evaluate(async ({selector,values})=>{
    const canvas = document.querySelector<HTMLCanvasElement>('.se-sphere canvas')!
    const ctx = canvas.getContext('2d')!
    const paint = ctx.putImageData
    const widths:number[] = []
    ctx.putImageData = new Proxy(paint,{apply(fn,self,args) {
      widths.push(canvas.width)
      return Reflect.apply(fn,self,args)
    }})
    const field = document.querySelector<HTMLInputElement>(selector)!
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!
    try {
      for (const value of values) {
        set.call(field,String(value))
        field.dispatchEvent(new Event('input',{bubbles:true}))
        await Promise.resolve()
      }
    } finally { ctx.putImageData = paint }
    return widths
  },{selector,values})
}

test('seasons: quick date changes settle on the same pixels as opening that date',async ({page})=>{
  await page.goto(path+'#date=04-15&place=sydney&tilt=32')
  await expect(globe(page)).toBeVisible()
  const reference = await globe(page).evaluateHandle((el:HTMLCanvasElement)=>
    el.getContext('2d')!.getImageData(0,0,el.width,el.height).data)
  const day = page.getByTestId('season-day')
  const initial = await day.textContent()
  const widths = await scrub(page,'.se-calendar input',[181,240,292,350,24,105])
  expect(widths).toContain(240)
  await expect(globe(page)).toHaveAttribute('width','480')
  await expect(globe(page)).toHaveAttribute('height','480')
  await expect(day).toHaveText(initial!)
  await expect(page.getByRole('slider',{name:'选择日期'})).toHaveAttribute('aria-valuetext','4 月 15 日')
  expect(await globe(page).evaluate((el:HTMLCanvasElement,expected)=>{
    const pixels = el.getContext('2d')!.getImageData(0,0,el.width,el.height).data
    return pixels.length===expected.length && pixels.every((value,i)=>value===expected[i])
  },reference)).toBe(true)
  await reference.dispose()
})

test('seasons: solstice tilt rotates the terrain without reprojecting it',async ({page})=>{
  await page.goto(path+'#date=06-21&place=beijing')
  await expect(globe(page)).toBeVisible()
  const widths = await scrub(page,'#se-tilt',[12,21,36,45,0])
  expect(widths).toEqual([])
  await expect(page.getByTestId('season-day')).toHaveText('12 小时')
  await expect(page.getByTestId('season-noon')).toHaveText('50.1°')
  await expect(globe(page)).toHaveAttribute('width','480')
  await expect(globe(page)).toHaveCSS('transform','matrix(1, 0, 0, 1, 0, 0)')
})
