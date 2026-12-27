import {test,expect} from '@playwright/test'
import routes from './fixtures/route-terrain/routes.json' with {type:'json'}
import {stubInteractionTerrain} from './fixtures/interaction-terrain'

const shared='./routes/#'+new URLSearchParams({points:JSON.stringify(routes.qinling)})
const places=/\/data\/(gazetteer\.json|auxiliary-cities\.geojson)(\.gz)?$/

test('opening an example from an empty route skips unused search files',async({page})=>{
  await stubInteractionTerrain(page)
  const files:string[]=[]
  page.on('request',r=>{if(places.test(r.url()))files.push(r.url())})
  await page.goto('./routes/')
  await page.getByRole('button',{name:'西安至汉中',exact:true}).click()
  await expect(page.getByRole('button',{name:'对照秦岭北坡的陡升'})).toBeVisible()
  expect(files).toEqual([])
  await page.getByRole('textbox',{name:'起点',exact:true}).fill('汉中')
  await expect(page.locator('.planner-results')).toContainText('107.0300')
  expect(files).toHaveLength(2)
})

test('both Valencias show their countries before and after the full index loads',async({page,hasTouch},info)=>{
  await stubInteractionTerrain(page)
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route(places,async route=>{await gate;await route.continue()})
  await page.goto(shared)
  const start=page.getByRole('textbox',{name:'起点',exact:true})
  const results=page.locator('.planner-results')
  const spain=results.getByRole('button',{name:/巴伦西亚.*西班牙/})
  try{
    await start.fill('巴伦西亚')
    await expect(results.getByRole('button',{name:/巴伦西亚.*委内瑞拉/})).toContainText('-67.9820')
    await expect(spain).toContainText('-0.4020')
    await start.press('ArrowDown')
    await start.press('ArrowDown')
    await expect(spain).toHaveAttribute('data-highlight','true')
  }finally{release()}
  await start.fill('Valencia')
  await expect(spain).toContainText('-0.4020')
  expect(await results.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await results.screenshot({path:info.outputPath('valencia.png')})
  if(hasTouch)await spain.tap()
  else{
    await spain.hover()
    await page.mouse.down()
    // A press must neither commit early nor let blur remove the button
    // before the click. WebKit does not move focus to a clicked button.
    await expect(start).toBeFocused()
    await expect(spain).toBeVisible()
    await expect(start).toHaveValue('Valencia')
    await page.mouse.up()
  }
  await expect(start).toHaveValue('巴伦西亚')
  await expect(start).not.toBeFocused()
  await expect(results).toHaveCount(0)
  await expect.poll(()=>page.evaluate(()=>JSON.parse(new URLSearchParams(location.hash.slice(1)).get('points')!)[0])).toEqual({name:'巴伦西亚',coordinate:[-0.40196,39.48696]})
})

test('a city name remains ahead of another city’s alias as full search arrives',async({page})=>{
  await stubInteractionTerrain(page)
  let release!:()=>void
  const gate=new Promise<void>(done=>{release=done})
  await page.route(places,async route=>{await gate;await route.continue()})
  await page.goto(shared)
  const start=page.getByRole('textbox',{name:'起点',exact:true})
  const active=page.locator('.planner-results [data-highlight=true]')
  try{
    await start.fill('达卡')
    await start.press('ArrowDown')
    await expect(active).toContainText('90.4066')
  }finally{release()}
  await expect(page.locator('.planner-results')).toContainText('达喀尔')
  await expect(active).toContainText('90.4066',{timeout:2000})
  await start.press('Enter')
  await expect(start).toHaveValue('达卡')
  await start.fill('Dakar')
  await expect(page.locator('.planner-results button').first()).toContainText('-17.4751')
  await start.press('Enter')
  await expect(start).toHaveValue('达喀尔')
})

test('a shared route starts at its own bounds and waits for editing before loading full search',async({page})=>{
  await stubInteractionTerrain(page)
  let release!:()=>void
  const gate=new Promise<void>(done=>{release=done})
  const relief:string[]=[],requests:string[]=[]
  page.on('request',request=>{
    const path=new URL(request.url()).pathname
    if(path.startsWith('/terrain/'))relief.push(path)
    if(places.test(path))requests.push(path)
  })
  await page.route(places,async route=>{await gate;await route.continue()})
  await page.goto(shared)
  await expect(page.locator('.planner-profile')).toBeVisible()
  await expect(page.getByRole('button',{name:'查看全线'})).toBeVisible()
  await expect.poll(()=>relief.length).toBeGreaterThan(0)
  expect(relief.every(path=>path.startsWith('/terrain/4/'))).toBe(true)
  expect(requests).toEqual([])
  const start=page.getByRole('textbox',{name:'起点',exact:true})
  const end=page.getByRole('textbox',{name:'终点',exact:true})
  await start.fill('西安')
  await expect.poll(()=>requests.length).toBe(2)
  await expect(page.locator('.planner-results')).toContainText('108.8931')
  await start.press('Enter')
  await end.fill('汉水')
  await end.press('Enter')
  await expect(end).toHaveValue('汉江（汉中段）')
  release()
  const via=page.getByRole('textbox',{name:'途经点 1'})
  await via.fill('汉中')
  await expect(page.locator('.planner-results')).toContainText('107.0300')
  await via.press('Escape')
  await expect(start).toHaveValue('西安')
  await expect(end).toHaveValue('汉江（汉中段）')
  expect(requests).toHaveLength(2)
})

test('both place files can fail and recover without replacing the city chosen offline',async({page})=>{
  await stubInteractionTerrain(page)
  await page.route(places,route=>route.abort())
  await page.goto(shared)
  const end=page.getByRole('textbox',{name:'终点',exact:true})
  await end.fill('拉萨')
  const retry=page.getByRole('button',{name:'重试地名'})
  await expect(retry).toBeVisible()
  await end.press('Enter')
  await expect(end).toHaveValue('拉萨')
  await page.unroute(places)
  await retry.click()
  const start=page.getByRole('textbox',{name:'起点',exact:true})
  await start.fill('汉中')
  await expect(page.locator('.planner-results')).toContainText('107.0300')
  await start.press('Enter')
  await expect(end).toHaveValue('拉萨')
  await expect(retry).toBeHidden()
})
