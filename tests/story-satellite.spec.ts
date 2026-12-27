import {expect, test, type Page} from '@playwright/test'

const path = '/explore/satellite/'
const button = (page:Page,name:string) => page.getByRole('button',{name,exact:true})
const split = (page:Page) => page.getByRole('slider',{name:'两期影像分界线'})
const target = (page:Page) => button(page,'移动观察框')
const value = (page:Page,key:string) => new URLSearchParams(new URL(page.url()).hash.slice(1)).get(key)
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',error=>errors.push(error.message))
})
test.afterEach(()=>expect(errors,'uncaught satellite story errors').toEqual([]))

async function verifyPair(page:Page,w:number,h:number) {
  await expect(page.locator('.sat-plane')).toBeVisible()
  await expect(page.locator('.sat-status')).toHaveCount(0)
  const frames = await page.locator('.sat-image,.sat-pair img').evaluateAll(async list=>Promise.all(list.map(async el=>{
    const im = el as HTMLImageElement
    await im.decode()
    return [im.currentSrc,im.naturalWidth,im.naturalHeight]
  })))
  expect(frames).toHaveLength(4)
  expect(frames[0][0]).not.toEqual(frames[1][0])
  expect(frames.slice(0,2)).toEqual(frames.slice(2))
  for (const frame of frames) expect(frame.slice(1)).toEqual([w,h])
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBe(0)
}

// The two enlargements must show exactly the same rectangle as the yellow
// square, irrespective of the screen size, date, zoom and source aspect ratio.
async function verifyCrop(page:Page) {
  const delta = await page.evaluate(()=>{
    const rect = (selector:string)=>document.querySelector(selector)!.getBoundingClientRect()
    const plane = rect('.sat-plane'), window = rect('.sat-reticle')
    const expected = [(window.x-plane.x)/plane.width,(window.y-plane.y)/plane.height,
      window.width/plane.width,window.height/plane.height]
    return [...document.querySelectorAll('.sat-pair img')].map(img=>{
      const area = img.parentElement!.getBoundingClientRect(), full = img.getBoundingClientRect()
      const actual = [(area.x-full.x)/full.width,(area.y-full.y)/full.height,area.width/full.width,area.height/full.height]
      return Math.max(...actual.map((n,i)=>Math.abs(n-expected[i])))
    })
  })
  expect(Math.max(...delta)).toBeLessThan(.004)
}

test('satellite: only load the opening pair, inspect and share a custom crop on either side',async ({page},info) => {
  const urls:string[]=[]
  page.on('request',req=>urls.push(req.url()))
  await page.goto(path)
  await verifyPair(page,1110,800)
  await verifyCrop(page)
  await expect(page.getByText(/左边是北/)).toBeVisible()
  expect(urls.filter(url=>/tarim-(august|january)|\/satellite\/(aralsea|vegas)|maplibre/.test(url))).toEqual([])
  await button(page,'1985.06.11').click()
  await expect(split(page)).toHaveAttribute('aria-valuenow','100')
  await button(page,'切换前后两期整图').click()
  await expect(split(page)).toHaveAttribute('aria-valuenow','0')
  await button(page,'滑动对照').click()
  const seam = split(page)
  await seam.press('Shift+ArrowLeft')
  await expect(seam).toHaveAttribute('aria-valuenow','50')
  await seam.scrollIntoViewIfNeeded()
  const knob=(await seam.boundingBox())!
  await page.mouse.move(knob.x+knob.width/2,knob.y+knob.height/2)
  await page.mouse.down()
  await page.mouse.move(knob.x+knob.width/2-70,knob.y+knob.height/2,{steps:6})
  await page.mouse.up()
  expect(Number(await seam.getAttribute('aria-valuenow'))).toBeLessThan(49)
  await button(page,'新河弯').click()
  await button(page,'放大观察图').click()
  await verifyCrop(page)
  const plane = page.locator('.sat-plane')
  const rect=(await plane.boundingBox())!
  const position={x:Math.round(rect.width*.72),y:Math.round(rect.height*.44)}
  if(info.project.use.hasTouch) await plane.tap({position})
  else await plane.click({position})
  await expect(page.getByText('自选位置 · 同范围')).toBeVisible()
  await verifyCrop(page)
  await expect.poll(()=>value(page,'window')).toMatch(/^\d+_\d+$/)
  const crop = value(page,'window')!
  await target(page).press('ArrowRight')
  await expect.poll(()=>value(page,'window')).not.toBe(crop)
  const latest=value(page,'window')
  const valueBefore=await seam.getAttribute('aria-valuenow')
  await page.reload()
  await verifyPair(page,1110,800)
  expect(value(page,'window')).toBe(latest)
  await expect(seam).toHaveAttribute('aria-valuenow',valueBefore!)
  await expect(button(page,'放大观察图')).toBeDisabled()
  await verifyCrop(page)
  await button(page,'复位观察框').click()
  await expect(button(page,'新河弯')).toHaveAttribute('aria-pressed','true')
  await expect(button(page,'放大观察图')).toBeEnabled()
})

test('satellite: seasons, a historical shoreline and six urban dates use distinct real observations',async ({page}) => {
  await page.goto(path+'#site=tarim&spot=2&cut=45')
  await verifyPair(page,1440,800)
  await expect(button(page,'和田河')).toHaveAttribute('aria-pressed','true')
  await expect(button(page,'2011.08.06')).toBeVisible()
  await expect(page.getByText(/一月和八月都在 2011 年/)).toBeVisible()
  await button(page,'切换夜间模式').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  await button(page,'咸海').click()
  await verifyPair(page,720,720)
  await expect(page.getByText(/1960 年的大致湖岸/)).toBeVisible()
  await button(page,'北咸海').click()
  await button(page,'缩小观察图').click()
  await verifyCrop(page)
  await button(page,'拉斯维加斯').click()
  await verifyPair(page,720,240)
  await button(page,'西南角').click()
  for(const date of ['1989.05.29','1994.06.28','1999.05.09','2004.06.07','2009.01.12']) {
    const year=date.slice(0,4)
    await button(page,year).click()
    await expect(button(page,date)).toBeVisible()
    await verifyPair(page,720,240)
    await verifyCrop(page)
    await expect(page.locator('.sat-image').last()).toHaveAttribute('src',new RegExp('vegas_tm5_'+year+'\\.jpg$'))
  }
  await button(page,'1989').click()
  await expect.poll(()=>value(page,'date')).toBe('1989-05-29')
  await page.reload()
  await expect(button(page,'1989')).toHaveAttribute('aria-pressed','true')
  await expect(button(page,'西南角')).toHaveAttribute('aria-pressed','true')
  await expect(page.getByRole('link',{name:'在地图上看拉斯维加斯一带'})).toHaveAttribute('href',/lng=-115.21&lat=36.12/)
  await page.getByText('这些影像能对多准？').click()
  await expect(page.getByText(/局部抽查/)).toBeVisible()
  await page.getByText('拍摄日期、原图与资料来源').click()
  await expect(page.getByRole('link',{name:/原图 ↗/})).toHaveCount(6)
  await expect(page.getByRole('link',{name:/NASA 影像使用说明/})).toHaveAttribute('href',/^https:\/\/www.nasa.gov\//)
  await verifyPair(page,720,240)
})

test('satellite: broken image can be reloaded and malformed links never create an invalid crop',async ({page}) => {
  await page.route('**/mamore-2014.webp',route=>route.abort())
  await page.goto(path+'#site=missing&date=0&spot=5&window=-29_1&cut=150&zoom=Infinity')
  await expect(page.getByText(/2014.07.13 的影像未能载入/)).toBeVisible()
  await expect(split(page)).toHaveAttribute('aria-valuenow','60')
  await expect(button(page,'旧河弯')).toHaveAttribute('aria-pressed','true')
  await page.unrouteAll()
  await button(page,'重新加载').click()
  await verifyPair(page,1110,800)
  await verifyCrop(page)
  await split(page).press('End')
  await expect(button(page,'1985.06.11')).toHaveAttribute('aria-pressed','true')
  await target(page).press('Shift+ArrowDown')
  await verifyCrop(page)
  await target(page).press('Enter')
  await expect(button(page,'复位观察框')).toBeDisabled()
})
