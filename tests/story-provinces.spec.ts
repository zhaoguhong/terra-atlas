import {expect,test,type Page,type Locator} from '@playwright/test'

const path='/explore/provinces/'
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const map=(page:Page)=>page.locator('.pr-sheet>.pr-map>img')
const chart=(page:Page,name:string)=>page.getByRole('slider',{name:name+'地形剖面'})
const hash=(page:Page,name:string)=>new URLSearchParams(new URL(page.url()).hash.slice(1)).get(name)
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',error=>errors.push(error.message))
})
test.afterEach(()=>expect(errors,'uncaught province story errors').toEqual([]))

async function figure(image:Locator) {
  await expect(image).toBeVisible()
  return image.evaluate(async (el:HTMLImageElement)=>{
    await el.decode()
    const svg=new DOMParser().parseFromString(await (await fetch(el.src)).text(),'image/svg+xml')
    return {
      box:svg.documentElement.getAttribute('viewBox'),
      size:[el.naturalWidth,el.naturalHeight],
      labels:[...svg.querySelectorAll('text[font-size="21"]')].map(n=>n.textContent),
      title:svg.querySelector('title')?.textContent,
      terrain:svg.querySelectorAll('image').length,
      inset:svg.documentElement.textContent?.includes('资料收录岛屿'),
      scale:svg.documentElement.textContent?.includes(' km'),
      north:svg.documentElement.textContent?.includes('↑ 北'),
      legend:svg.documentElement.textContent?.includes('海拔（米）'),
      outlines:[...svg.querySelectorAll('path[stroke="#425b52"]')].map(el=>el.getAttribute('d')?.length),
    }
  })
}

test('provinces: reveal only selected labels, compare an alternative, keep the chapter and full map links',async ({page})=>{
  const requests:string[]=[]
  page.on('request',r=>requests.push(r.url()))
  await page.goto(path)
  const original=await figure(map(page))
  expect(original).toMatchObject({title:'省区地形图',box:'0 0 840 564',size:[840,564],labels:[],scale:true,north:true,legend:true})
  expect(original.outlines[0]).toBeGreaterThan(200)
  expect(requests.filter(url=>/\/media\/reading\/relief-.+\.svg/.test(url))).toHaveLength(1)
  await button(page,'提示一 · 看山河').click()
  await expect(map(page)).toHaveAttribute('alt',/已显示地名 大雪山/)
  expect((await figure(map(page))).labels).toEqual(['大雪山'])
  await button(page,'提示二 · 看周边').click()
  await expect(map(page)).toHaveAttribute('alt',/大雪山、成都平原/)
  expect((await figure(map(page))).labels).toEqual(['大雪山','成都平原'])
  await button(page,'青海省').click()
  await expect(page.getByText(/你选了青海省/)).toBeVisible()
  await button(page,'把两幅图放一起').click()
  await expect(chart(page,'四川省')).toBeVisible()
  await expect(chart(page,'青海省')).toBeVisible()
  await button(page,'看地形辨省区').click()
  const shown=await figure(map(page))
  expect(shown.labels).toHaveLength(4)
  expect(shown.outlines).toEqual(original.outlines)
  await expect(page.getByRole('link',{name:'读四川省小传'})).toHaveAttribute('href',/topics\/china-provinces\/#province-sichuan$/)
  await expect(page.getByRole('link',{name:'在完整地图上看'})).toHaveAttribute('href',/topic=china-provinces&place=sichuan&layers=/)
  await button(page,'下一幅').click()
  await expect(button(page,'江苏省')).toBeVisible()
  await button(page,'江苏省').click()
  await expect(page.getByText('认出来了')).toBeVisible()
  await expect.poll(()=>hash(page,'pick')).toBe('jiangsu')
  await page.reload()
  await expect(page.getByRole('heading',{name:'江苏省',exact:true})).toBeVisible()
  expect(requests.filter(url=>/maplibre|\/assets\/map-[^/]+\.js/.test(url))).toEqual([])
})

test('provinces: synchronized terrain profiles, a custom pair, a swap and a full map enlargement',async ({page},info)=>{
  await page.goto(path+'#mode=pair&a=sichuan&b=qinghai&at=200')
  const first=chart(page,'四川省'), second=chart(page,'青海省')
  await expect(first).toHaveAttribute('aria-valuenow','200')
  await expect(second).toHaveAttribute('aria-valuenow','200')
  await first.press('End')
  await expect(second).toHaveAttribute('aria-valuenow','1000')
  const box=(await first.boundingBox())!
  const position={x:box.width/4,y:box.height/2}
  if(info.project.use.hasTouch) await first.tap({position})
  else await first.click({position})
  await expect.poll(async()=>Number(await second.getAttribute('aria-valuenow'))).toBeLessThan(265)
  expect(Number(await second.getAttribute('aria-valuenow'))).toBeGreaterThan(235)
  await second.press('Shift+ArrowRight')
  await expect.poll(async()=>Number(await first.getAttribute('aria-valuenow'))).toBeGreaterThan(270)
  await expect.poll(()=>hash(page,'at')).toBe(await first.getAttribute('aria-valuenow'))
  await page.reload()
  await expect(second).toHaveAttribute('aria-valuenow',hash(page,'at')!)
  const a=page.getByRole('combobox',{name:'第一处省区'})
  const b=page.getByRole('combobox',{name:'第二处省区'})
  await expect(a.locator('option')).toHaveCount(34)
  await b.selectOption('xinjiang')
  await button(page,'互换两地').click()
  await expect(a).toHaveValue('xinjiang')
  await expect(b).toHaveValue('sichuan')
  await a.selectOption('sichuan')
  await expect(b).toHaveValue('xinjiang')
  await button(page,'放大新疆维吾尔自治区地形图').click()
  const dialog=page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  const zoom=await figure(dialog.locator('img'))
  expect(zoom.labels).toHaveLength(5)
  await button(page,'放大细看').click()
  await expect(button(page,'完整图幅')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await button(page,'珠江口两岸').click()
  await expect(chart(page,'香港特别行政区')).toBeVisible()
  await expect(chart(page,'澳门特别行政区')).toBeVisible()
  await button(page,'收起地形剖面').click()
  await expect(page.locator('.pr-transect')).toHaveCount(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBe(0)
})

test('provinces: retry failed relief, preserve outlying islands and safely bound deep links',async ({page})=>{
  await page.route('**/relief-hainan-province.svg',r=>r.abort(),{times:1})
  await page.goto(path+'#round=4&hint=-1&pick=unknown&at=Infinity&profile=1')
  await expect(page.getByRole('alert')).toContainText('地形图暂时无法显示')
  await button(page,'重新加载').click()
  const original=await figure(map(page))
  expect(original).toMatchObject({inset:true,terrain:2,labels:[],scale:true,legend:true,north:true})
  const slider=chart(page,'省区')
  await expect(slider).toHaveAttribute('aria-valuenow','500')
  const shape=page.locator('.pr-transect')
  await shape.scrollIntoViewIfNeeded()
  const start=await shape.evaluate(svg=>{
    const rect=svg.getBoundingClientRect()
    const line=svg.querySelector('line')!
    return {x:rect.x+Number(line.getAttribute('x1'))*rect.width/840,y:rect.y+Number(line.getAttribute('y1'))*rect.height/564}
  })
  await page.mouse.click(start.x,start.y)
  await expect.poll(async()=>Number(await slider.getAttribute('aria-valuenow'))).toBeLessThan(20)
  await button(page,'直接看答案').click()
  const full=await figure(map(page))
  expect(full).toMatchObject({inset:true,terrain:2,labels:['五指山','昌化江流域','海口','三亚'],outlines:original.outlines})
  await button(page,'切换夜间模式').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  await page.getByText('图幅范围、剖面读数与资料来源').click()
  await expect(page.getByText(/右下附图保留/)).toBeVisible()
  await expect(page.getByRole('link',{name:/Mapzen/})).toHaveAttribute('href',/^https:\/\//)
})
