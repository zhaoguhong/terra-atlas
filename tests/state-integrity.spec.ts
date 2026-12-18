import {expect,test} from '@playwright/test'
import {articleReady,baseReady,renderFrames,selectedGeometry} from './map-readiness'
import {clickHeaderAction} from './header-actions'

test.use({reducedMotion:'reduce'})

test('links and saved views cannot pair a Yangtze card with Yellow River geometry',async({page})=>{
  const camera={center:[105,35],zoom:4}
  await page.addInitScript(view=>localStorage.setItem('terra-atlas-v1',JSON.stringify({savedViews:[view]})),{
    camera,name:'旧河流视图',id:'old',place:'yangtze',featureId:'river-yellow-river',subtype:'Dwa · 错误子类',
  })
  await page.goto('/#place=yangtze&feature=river-yellow-river&lng=105&lat=35&z=4')
  await baseReady(page)
  const check=async()=>{
    await expect(page.locator('.knowledge-panel h2')).toHaveText('长江')
    await selectedGeometry(page)
    await expect(page.locator('.climate-subtype')).toHaveCount(0)
    const ids=await page.evaluate(()=>Array.from(new Set(window.__terraAtlas!.map
      .queryRenderedFeatures({layers:['selection-line']}).map(feature=>feature.properties.id))))
    expect(ids).toEqual(['river-yangtze'])
  }
  await check()
  await page.getByRole('combobox',{name:'搜索地理对象'}).fill('黄河')
  await page.getByRole('option').first().click()
  await expect(page.locator('.knowledge-panel h2')).toHaveText('黄河')
  await selectedGeometry(page)
  await clickHeaderAction(page,'打开收藏')
  await page.getByRole('button',{name:'旧河流视图',exact:true}).click()
  await check()
})

test('a climate link cannot attach a rainforest subtype to a dry grid cell',async({page})=>{
  await page.goto('/#topic=map-climate&place=climate-a&feature=climate-Af&plng=116.4&plat=39.9&lng=116.4&lat=39.9&z=6')
  await baseReady(page)
  await expect(page.locator('.knowledge-panel h2')).toBeVisible()
  await expect.poll(()=>page.evaluate(()=>history.state?.terraAtlasNavigation?.selection?.card.coordinates)).toEqual([-62,-3])
  await expect(page.locator('.climate-subtype')).toHaveCount(0)
})

test('keyboard movement reveals results and Escape disarms Enter',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  const input=page.getByRole('combobox',{name:'搜索地理对象'})
  await input.fill('山')
  await expect(page.getByRole('option').nth(9)).toBeVisible()
  for(let i=0;i<9;i++)await input.press('ArrowDown')
  const active=page.locator('[role=option][aria-selected=true]')
  await expect(active).toBeInViewport({ratio:.99})
  await expect(input).toBeFocused()
  await input.press('Escape')
  await expect(input).toHaveAttribute('aria-expanded','false')
  await page.keyboard.press('Enter')
  await renderFrames(page)
  await expect(page.locator('.knowledge-panel')).toHaveCount(0)
  await expect(page.locator('.topic-reading-page')).toHaveCount(0)
})

test('chapter search preserves both positions across back, forward and reload',async({page})=>{
  await page.goto('/topics/landform-landscapes/#karst')
  await articleReady(page)
  const panel=page.locator('.reading-body')
  const top=await panel.evaluate(element=>element.scrollTop+=700)
  await expect.poll(()=>page.evaluate(()=>history.state.terraAtlasNavigation.readerProgress?.offset)).toBeGreaterThan(.01)
  await page.getByRole('combobox',{name:'搜索地理对象'}).fill('花岗岩')
  await page.getByRole('option').filter({hasText:/章节.*常见地貌/}).first().click()
  const at=async(id:string)=>{
    await expect(page).toHaveURL(new RegExp('/topics/landform-landscapes/#'+id+'$'))
    await expect(page.locator('.reading-chapter-select select')).toHaveValue(id)
    await expect.poll(()=>page.evaluate(()=>history.state.terraAtlasNavigation.readerProgress?.sectionId)).toBe(id)
  }
  await at('granite')
  await page.goBack()
  await at('karst')
  await expect.poll(()=>panel.evaluate(element=>element.scrollTop)).toBeCloseTo(top,0)
  await page.goForward()
  await at('granite')
  await page.reload()
  await at('granite')
})

test('imports preserve local notes and reject over-capacity and unsupported backups atomically',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  await clickHeaderAction(page,'打开收藏')
  const load=(preferences:unknown,version=2)=>page.getByLabel('导入探索记录文件').setInputFiles({
    name:'backup.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({format:'terra-atlas-records',version,preferences})),
  })
  const collections=Array.from({length:40},(_,i)=>({id:'c'+i,name:'河流 '+i,places:['yangtze']}))
  await load({notes:{yangtze:'本机笔记'},collections})
  await expect(page.locator('.collection-list details')).toHaveCount(40)
  await load({notes:{yangtze:'旧备份','yellow-river':'补充笔记'}})
  await expect(page.locator('.toast')).toContainText('已保留本机内容')
  await load({favorites:['x'],collections:[{id:'new',name:'超过容量的集合',places:[]}]})
  await expect(page.locator('.toast')).toContainText('超过 40')
  await load({favorites:['y']},999)
  await expect(page.locator('.toast')).toContainText('暂不支持此备份版本')
  await load({favorites:['z'],savedViews:[{id:'bad',name:'错误相机',camera:{center:[0,192],zoom:1}}]})
  await expect(page.locator('.toast')).toContainText('未导入任何记录')
  const file=page.waitForEvent('download')
  await page.getByRole('button',{name:'导出记录',exact:true}).click()
  const chunks:Buffer[]=[]
  for await(const chunk of (await (await file).createReadStream())!)chunks.push(chunk)
  const saved=JSON.parse(Buffer.concat(chunks).toString()).preferences
  expect(saved.notes).toEqual({yangtze:'本机笔记','yellow-river':'补充笔记'})
  expect(saved.collections).toEqual(collections)
  expect(saved.favorites).toEqual([])
})

test('a damaged snapshot survives first render and new edits',async({page})=>{
  const raw='{"favorites":["yangtze"]'
  await page.addInitScript(raw=>localStorage.setItem('terra-atlas-v1',raw),raw)
  await page.goto('/topics/landform-landscapes/')
  await articleReady(page)
  await page.getByRole('button',{name:'收藏专题',exact:true}).click()
  await expect(page.getByRole('button',{name:'取消收藏专题',exact:true})).toBeVisible()
  await expect(page.locator('.toast')).toContainText('本页的修改仍可导出备份')
  expect(await page.evaluate(()=>localStorage.getItem('terra-atlas-v1'))).toBe(raw)
})
