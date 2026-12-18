import {test,expect} from '@playwright/test'
import {stubInteractionTerrain} from './fixtures/interaction-terrain'

test('coincident points keep selection editable and a failed gazetteer can be retried',async({page})=>{
  await stubInteractionTerrain(page)
  const gazetteer=/\/data\/gazetteer\.json(?:\.gz)?(?:\?.*)?$/
  await page.route(gazetteer,route=>route.abort())
  await page.goto('./')
  await page.getByRole('button',{name:'画路线',exact:true}).click()
  const editor=page.getByRole('complementary',{name:'地图路线编辑器'})
  const retry=editor.getByRole('button',{name:'重试地名'})
  await expect(retry).toBeVisible()
  await page.unroute(gazetteer)
  await retry.click()
  await expect(retry).toBeHidden()
  const point=(name:string)=>editor.getByRole('textbox',{name,exact:true})
  for(const name of ['起点','终点']){
    await point(name).fill('104,31')
    await point(name).press('Enter')
  }
  await expect(editor.getByText('请至少选择两个不同的位置。')).toBeVisible()
  await expect(point('终点')).toBeVisible()
  await point('终点').fill('拉萨')
  await editor.getByRole('button',{name:/^拉萨 91/}).first().click()
  await expect(editor.getByRole('slider',{name:'沿地形剖面移动'})).toBeVisible()
  await expect(editor.locator('.planner-prompt')).toHaveCount(0)
})

test('polar crossings disclose coverage limits without offering a futile network retry',async({page})=>{
  await stubInteractionTerrain(page)
  const points=[{name:'西',coordinate:[-90,84]},{name:'东',coordinate:[90,84]}]
  await page.goto('./routes/#'+new URLSearchParams({points:JSON.stringify(points)}))
  await expect(page.getByText(/高纬路段超出/)).toBeVisible()
  await expect(page.getByRole('button',{name:'重新读取'})).toHaveCount(0)
  await expect(page.locator('.planner-chart svg g')).toHaveCount(2)
})

test('Chengdu to Lhasa keeps the edited itinerary when a terrain tile is missing',async({page})=>{
  const failed=new Set<string>()
  let offline=true
  await page.route('**/terrarium/**',route=>{
    const url=route.request().url()
    if(offline&&(!failed.size||failed.has(url))){
      failed.add(url)
      return route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'}})
    }
    return route.fulfill({contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'},path:'tests/fixtures/flat-terrain.png'})
  })
  await page.goto('./routes/')
  for(const [label,name] of [['起点','成都'],['终点','拉萨']]){
    await page.getByRole('textbox',{name:label,exact:true}).fill(name)
    await page.getByRole('button',{name:new RegExp('^'+name+' ')}).first().click()
  }
  await expect(page.getByText(/图中空白表示高程缺失/)).toBeVisible()
  await page.getByRole('button',{name:'添加途经点'}).click()
  failed.clear()
  const waypoint=page.getByRole('textbox',{name:'途经点 1'})
  await waypoint.fill('101.963, 30.052')
  await waypoint.press('Enter')
  await expect(page.getByText(/图中空白表示高程缺失/)).toBeVisible()
  await expect(page.locator('.planner-pin')).toHaveCount(3)
  const link=page.url()
  offline=false
  await page.getByRole('button',{name:'重新读取',exact:true}).click()
  await page.locator('.planner-details summary').click()
  await expect(page.locator('.planner-details')).toContainText('累计上升')
  await expect(waypoint).toHaveValue('101.9630, 30.0520')
  expect(page.url()).toBe(link)
})

test('the atlas restores the profile cursor after a WebGL interruption during inspection',async({page})=>{
  await stubInteractionTerrain(page)
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('./')
  await page.getByRole('button',{name:'画路线',exact:true}).click()
  const editor=page.getByRole('complementary',{name:'地图路线编辑器'})
  for(const [name,coordinate] of [['起点','104,31'],['终点','112,32']]){
    const input=editor.getByRole('textbox',{name,exact:true})
    await input.fill(coordinate)
    await input.press('Enter')
  }
  const slider=editor.getByRole('slider',{name:'沿地形剖面移动'})
  await expect(slider).toBeVisible()
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(2)
  await page.evaluate(()=>{
    const context=window.__terraAtlas!.map.getCanvas().getContext('webgl2')!
    const extension=context.getExtension('WEBGL_lose_context')!
    window.addEventListener('restore-route-map',()=>extension.restoreContext(),{once:true})
    extension.loseContext()
  })
  const atlas=page.locator('.app')
  await expect(atlas).toHaveAttribute('data-map-status',/地图绘制暂时中断/)
  await slider.press('End')
  await expect(slider).toHaveValue('1000')
  await page.evaluate(()=>window.dispatchEvent(new Event('restore-route-map')))
  await expect(atlas).toHaveAttribute('data-map-status','ready')
  await expect.poll(()=>page.evaluate(()=>{
    const source=window.__terraAtlas!.map.getSource('cursor') as import('maplibre-gl').GeoJSONSource
    const data=source?.serialize().data as GeoJSON.FeatureCollection<GeoJSON.Point>|undefined
    return data?.features[0]?.geometry.coordinates.map(value=>Math.round(value))
  })).toEqual([112,32])
  await expect(page.locator('.atlas-map .planner-pin')).toHaveCount(2)
  expect(errors).toEqual([])
})
