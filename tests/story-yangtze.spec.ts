import {expect,test,type Page} from '@playwright/test'

const url='/explore/yangtze/'
const slider=(page:Page)=>page.getByRole('slider',{name:'沿河移动水滴'})
const station=(page:Page)=>page.getByRole('combobox',{name:'跳到沿江地点'})
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})

test.use({reducedMotion:'reduce'})
let errors:string[]=[]
test.beforeEach(({page})=>{
  errors=[]
  page.on('pageerror',error=>errors.push(error.message))
})
test.afterEach(()=>expect(errors).toEqual([]))

test('Yangtze: both headwaters join at Wuhan and the same downstream points remain selected',async({page})=>{
  await page.goto(url)
  await expect(station(page)).toHaveValue('tuotuo')
  await expect(station(page).locator('option')).toHaveCount(14)
  await expect(slider(page)).toHaveAttribute('max','6154')
  await expect(page.locator('.water-projection img')).toHaveJSProperty('naturalWidth',3233)
  for(const id of ['tongtian','jinsha','shigu','panzhihua','yibin','chongqing','wuxia','yichang','wuhan','hukou','nanjing','wusong','estuary']){
    await button(page,'下一站').click()
    await expect(station(page)).toHaveValue(id)
    const within=await page.locator('.water-now').evaluate(element=>{
      const dot=element.getBoundingClientRect(),box=element.parentElement!.getBoundingClientRect()
      return dot.left>=box.left&&dot.top>=box.top&&dot.right<=box.right&&dot.bottom<=box.bottom
    })
    expect(within,id).toBe(true)
  }
  await expect(button(page,'下一站')).toBeDisabled()
  await expect(page.getByText('已抵达东海')).toBeVisible()
  await station(page).selectOption('wuhan')
  const href=await page.getByRole('link',{name:'在完整地图看水滴位置'}).getAttribute('href')
  expect(href).toContain('lng=114.29454&lat=30.56782')
  await page.getByRole('group',{name:'选择出发河道'}).getByRole('button',{name:/^汉江/}).click()
  await expect(station(page)).toHaveValue('wuhan')
  await expect(station(page).locator('option')).toHaveCount(9)
  await expect(slider(page)).toHaveAttribute('max','2437')
  await expect(slider(page)).toHaveValue('1302')
  await expect(page.getByRole('link',{name:'在完整地图看水滴位置'})).toHaveAttribute('href',href!)
  await button(page,'上一站').click()
  await expect(station(page)).toHaveValue('xiangyang')
  await page.reload()
  await expect(station(page)).toHaveValue('xiangyang')
  await expect(page.locator('.water-metrics')).toContainText('491')
  await expect(page.locator('.water-metrics')).toContainText('261')
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth',page.viewportSize()!.width)
})

test('Yangtze: explicit chapter links, chart, guided tour and arbitrary river positions',async({page})=>{
  await page.goto(url+'#route=han&stop=hanzhong&view=close')
  await expect(page.locator('.water-chart')).toHaveAttribute('data-view','close')
  await expect(station(page)).toHaveValue('hanzhong')
  await expect(page.getByRole('link',{name:'回到秦岭的分水岭'})).toHaveAttribute('href','/explore/qinling/')
  await button(page,'看全程').click()
  await button(page,'沿河定位 · 武汉').click()
  await expect(station(page)).toHaveValue('wuhan')
  await slider(page).press('Home')
  await expect(slider(page)).toHaveValue('0')
  await button(page,'沿河播放').click()
  await expect.poll(async()=>Number(await slider(page).inputValue())).toBeGreaterThan(0)
  await button(page,'暂停沿河播放').click()
  const km=await slider(page).inputValue()
  await expect.poll(()=>new URLSearchParams(new URL(page.url()).hash.slice(1)).get('km')).toBe(km)
  await page.reload()
  await expect(slider(page)).toHaveValue(km)
  await expect(button(page,'沿河播放')).toBeEnabled()
  await button(page,'跟随水滴').click()
  await slider(page).press('End')
  await expect(station(page)).toHaveValue('estuary')
  await expect(page.getByRole('link',{name:'阅读全文 · 中国河流与湖泊'})).toHaveAttribute('href','/topics/china-rivers/#china-water-journey-section-3')
})

test('Yangtze: downstream predictions, correction, reset and station shortcut',async({page})=>{
  await page.goto(url+'#route=unknown&km=NaN&stop=none')
  await expect(station(page)).toHaveValue('tuotuo')
  await button(page,'会经过').click()
  await expect(page.locator('.water-answer')).toContainText('顺流到不了')
  await button(page,'不会经过').click()
  for(const answer of ['会经过','会经过','不会经过']){
    await button(page,'下一条水路').click()
    await button(page,answer).click()
    await expect(page.locator('.water-answer')).toContainText('答对了')
  }
  await button(page,'重新推演').click()
  await button(page,'回到丹江口看水路').click()
  await expect(station(page)).toHaveValue('danjiangkou')
  await expect(page.locator('.water-kicker').first()).toContainText('汉江')
  await page.getByText('河道、里程与资料来源').click()
  await expect(page.locator('.water-sources')).toContainText('6,300 公里')
})

test('Yangtze: missing channel or relief can each be retried independently',async({page})=>{
  await page.route('**/explore-data/yangtze/reaches.geojson',route=>route.abort(),{times:1})
  await page.route('**/explore-data/terrain/yangtze.webp',route=>route.abort(),{times:1})
  await page.goto(url+'#stop=shigu')
  await button(page,'重新加载').click()
  await expect(station(page)).toHaveValue('shigu')
  await expect(page.locator('.water-metrics')).toContainText('565')
  await expect(page.locator('.water-metrics')).toContainText('186')
  await button(page,'地形底图未加载 · 重试').click()
  await expect(page.locator('.water-projection img')).toHaveJSProperty('naturalWidth',3233)
  await expect(station(page)).toHaveValue('shigu')
})

test('interactive story: a rapid drag and immediate reload keeps the final view only in this history entry',async({page,context})=>{
  const initial=url+'#route=main&stop=shigu'
  await page.goto(initial)
  await expect(station(page)).toHaveValue('shigu')
  await slider(page).evaluate(async (input:HTMLInputElement)=>{
    const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!
    for(const km of [100,200,300,400,500,600,700,800,991]){
      set.call(input,String(km))
      input.dispatchEvent(new Event('input',{bubbles:true}))
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
    }
  })
  await page.reload()
  await expect(slider(page)).toHaveValue('991')
  await expect(page).toHaveURL(/km=991/)
  const other=await context.newPage()
  await other.goto(initial)
  await expect(station(other)).toHaveValue('shigu')
  await expect(slider(page)).toHaveValue('991')
  await other.close()
})

test('Yangtze: share, reload and correct a past answer without losing the next question',async({page,context})=>{
  await page.goto(url+'#stop=wuhan')
  await button(page,'会经过').click()
  await button(page,'下一条水路').click()
  await button(page,'会经过').click()
  await expect.poll(()=>new URLSearchParams(new URL(page.url()).hash.slice(1)).get('answers')).toBe('yy')
  const other=await context.newPage()
  await other.goto(page.url())
  await expect(station(other)).toHaveValue('wuhan')
  await expect(button(other,'第 2 题 · 答对')).toHaveAttribute('aria-current','step')
  await button(other,'第 1 题 · 再想想').click()
  await button(other,'不会经过').click()
  await expect.poll(()=>new URLSearchParams(new URL(other.url()).hash.slice(1)).get('answers')).toBe('ny')
  await other.reload()
  await expect(button(other,'第 1 题 · 答对')).toHaveAttribute('aria-current','step')
  await button(other,'下一条水路').click()
  await expect(button(other,'会经过')).toHaveAttribute('aria-pressed','true')
  await expect(button(page,'第 1 题 · 再想想')).toBeVisible()
  await other.close()
})

test('a suspended page can recover a delayed river position without pagehide or another history write',async({page})=>{
  await page.addInitScript(()=>window.addEventListener('pagehide',event=>event.stopImmediatePropagation(),{capture:true}))
  await page.goto(url+'#route=main&km=400')
  await expect(slider(page)).toHaveValue('400')
  await slider(page).evaluate((input:HTMLInputElement)=>{
    history.replaceState=()=>{throw new DOMException('Try again later','SecurityError')}
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'991')
    input.dispatchEvent(new Event('input',{bubbles:true}))
  })
  await expect(slider(page)).toHaveValue('991')
  await expect(page).toHaveURL(/km=400$/)
  await page.reload()
  await expect(slider(page)).toHaveValue('991')
  await expect(page).toHaveURL(/km=991$/)
  await page.goto(url+'#route=main&km=400')
  await expect(slider(page)).toHaveValue('400')
  await page.reload()
  await expect(slider(page)).toHaveValue('400')
})
