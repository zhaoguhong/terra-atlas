import {test,expect} from '@playwright/test'
import {resolve} from 'node:path'
import routes from './fixtures/route-terrain/routes.json' with {type:'json'}
import benchmarks from './fixtures/route-terrain/expected.json' with {type:'json'}

const folder='tests/fixtures/route-terrain/tiles'
const headers={'Access-Control-Allow-Origin':'*'}
const tileId=(url:string)=>new URL(url).pathname.split('/terrarium/')[1].replace(/\.png$/,'')
const routeUrl=(key:keyof typeof routes)=>'./routes/#'+new URLSearchParams({points:JSON.stringify(routes[key])})
const meters=(height:number)=>height.toLocaleString('zh-CN')+' 米'

for(const key of Object.keys(routes) as (keyof typeof routes)[]){
  test('geographic profile matches pinned terrain: '+key,async({page})=>{
    const expected=benchmarks[key].adaptive
    const requested=new Set<string>()
    page.on('request',request=>{
      if(request.url().includes('/terrarium/'))requested.add(tileId(request.url()))
    })
    if(!process.env.ROUTE_LIVE_TERRAIN){
      await page.route('**/terrarium/**',route=>{
        const id=tileId(route.request().url())
        return expected.tiles.includes(id)
          ?route.fulfill({headers,contentType:'image/png',path:resolve(folder,id+'.png')})
          :route.fulfill({headers,status:404})
      })
    }
    await page.goto(routeUrl(key))
    const details=page.locator('.planner-details')
    await details.locator('summary').click()
    await expect(details).toContainText(expected.samples+' / '+expected.samples+' 个样点有数据')
    expect([...requested].sort()).toEqual(expected.tiles)
    const stats=page.locator('.planner-stats')
    await expect(stats).toContainText(benchmarks[key].km.toLocaleString('zh-CN',{maximumFractionDigits:1})+' 公里')
    await expect(stats.getByTitle('定位最高样点')).toHaveText(meters(expected.max))
    await expect(stats.getByTitle('定位最低样点')).toHaveText(meters(expected.min))
    await expect(details).toContainText('累计上升约 '+meters(expected.gain))
    const caption=page.locator('.planner-profile figcaption')
    for(const [i,stop] of routes[key].entries()){
      await details.getByRole('button',{name:new RegExp(stop.name)}).click()
      await expect(caption).toContainText(meters(expected.stops[i][0]))
    }
  })
}

test('a missing interior tile leaves a gap and retries only the missing tile',async({page})=>{
  const expected=benchmarks.qinling.adaptive
  const missing='11/1638/819'
  const attempts:string[]=[]
  let state:'offline'|'partial'|'complete'='offline'
  await page.route('**/terrarium/**',route=>{
    const id=tileId(route.request().url())
    attempts.push(id)
    if(state==='offline'||(state==='partial'&&id===missing))return route.fulfill({status:503,headers})
    return route.fulfill({headers,contentType:'image/png',path:resolve(folder,id+'.png')})
  })
  await page.goto(routeUrl('qinling'))
  await expect(page.getByText(/沿线高程暂不可用/)).toBeVisible()
  await expect(page.locator('.planner-stats')).toContainText('220.8 公里')
  state='partial'
  await page.getByRole('button',{name:'重新读取高程'}).click()
  await expect(page.getByText(/图中空白表示高程缺失/)).toBeVisible()
  await expect(page.locator('.planner-chart svg g')).toHaveCount(2)
  await page.locator('.planner-details summary').click()
  await expect(page.locator('.planner-details')).toContainText('542 / 553 个样点有数据，相邻有效样段共 216 公里')
  await expect(page.getByText('累计上升',{exact:true})).toHaveCount(0)
  attempts.length=0
  state='complete'
  await page.getByRole('button',{name:'重新读取',exact:true}).click()
  await expect(page.locator('.planner-details')).toContainText('累计上升约 '+meters(expected.gain))
  await expect(page.locator('.planner-chart svg g')).toHaveCount(1)
  expect(attempts).toEqual([missing])
})
