import {expect,test} from '@playwright/test'
import {articleReady,baseReady} from './map-readiness'
import {clickHeaderAction} from './header-actions'

test('two open readers can save and remove topics without overwriting another tab',async({page,context})=>{
  const other=await context.newPage()
  const topics=['landform-landscapes','world-oceans']
  await Promise.all([page,other].map(async(tab,i)=>{
    await tab.goto('./topics/'+topics[i]+'/')
    await articleReady(tab,topics[i])
  }))
  await Promise.all([page,other].map(tab=>tab.getByRole('button',{name:'收藏专题',exact:true}).click()))
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('terra-atlas-v1')||'{}').savedTopics?.sort()||[])
  await expect.poll(saved).toEqual(topics)
  const third=await context.newPage()
  await third.goto('./topics/landform-landscapes/')
  const bookmark=third.locator('.reading-toolbar [aria-pressed]')
  await expect(bookmark).toHaveAttribute('aria-pressed','true')
  await bookmark.click()
  await expect(page.locator('.reading-toolbar [aria-pressed]')).toHaveAttribute('aria-pressed','false')
  await third.close()
  await other.reload()
  await articleReady(other,'world-oceans')
  await other.close()
  await expect.poll(saved).toEqual(['world-oceans'])
  await clickHeaderAction(page,'打开收藏')
  const downloaded=page.waitForEvent('download')
  await page.getByRole('button',{name:'导出记录',exact:true}).click()
  const stream=await (await downloaded).createReadStream()
  const chunks:Buffer[]=[]
  for await(const chunk of stream!)chunks.push(chunk)
  const records=JSON.parse(Buffer.concat(chunks).toString()).preferences
  expect(records.savedTopics).toEqual(['world-oceans'])
  for(const id of topics)expect(records.readingProgress[id].sectionId).toBeTruthy()
})

test('four readers converge across repeated edits using the HTTP-compatible IndexedDB lock',async({page,context})=>{
  test.setTimeout(120000)
  await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}))
  const ids=['landform-landscapes','world-oceans','china-rivers','world-continents']
  const tabs=[page,...await Promise.all(ids.slice(1).map(()=>context.newPage()))]
  await Promise.all(tabs.map(async(tab,i)=>{await tab.goto('./topics/'+ids[i]+'/');await articleReady(tab,ids[i])}))
  const view=()=>page.evaluate(()=>({
    ids:JSON.parse(localStorage.getItem('terra-atlas-v1')||'{}').savedTopics?.sort(),
    pending:Object.keys(localStorage).filter(key=>key.startsWith('terra-atlas-pending-v1/')).length,
  }))
  for(let turn=0;turn<5;turn++){
    await Promise.all(tabs.map(tab=>tab.locator('.reading-toolbar [aria-pressed]').click()))
    await expect.poll(view).toEqual({ids:turn%2?[]:[...ids].sort(),pending:0})
  }
  const legacy=await context.newPage()
  await legacy.goto('./data/climate-legend.json')
  await Promise.all(tabs.map(tab=>tab.close()))
  await legacy.evaluate(()=>{
    const prefs=JSON.parse(localStorage.getItem('terra-atlas-v1')!)
    prefs.savedTopics=prefs.savedTopics.filter((id:string)=>id!=='landform-landscapes')
    localStorage.setItem('terra-atlas-v1',JSON.stringify(prefs))
  })
  await legacy.goto('./topics/landform-landscapes/')
  await articleReady(legacy,'landform-landscapes')
  await expect(legacy.locator('.reading-toolbar [aria-pressed]')).toHaveAttribute('aria-pressed','false')
})

test('a delayed storage update cannot replace a newer bookmark and clearing storage starts fresh',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}))
  const view=()=>page.evaluate(()=>({
    topics:JSON.parse(localStorage.getItem('terra-atlas-v1')||'{}').savedTopics?.sort(),
    pending:Object.keys(localStorage).some(key=>key.startsWith('terra-atlas-pending-v1/')),
    checkpoint:localStorage.getItem('terra-atlas-checkpoint-v1'),
  }))
  await page.goto('./topics/world-oceans/')
  await articleReady(page,'world-oceans')
  await expect.poll(view).toEqual({topics:[],pending:false,checkpoint:expect.stringMatching(/^[0-9a-f]{32}$/)})
  const earlier=await page.evaluate(()=>({
    snapshot:localStorage.getItem('terra-atlas-v1'),
    checkpoint:localStorage.getItem('terra-atlas-checkpoint-v1'),
  }))
  await page.getByRole('button',{name:'收藏专题',exact:true}).click()
  await expect.poll(view).toEqual({topics:['world-oceans'],pending:false,checkpoint:expect.not.stringMatching(earlier.checkpoint!)})

  await page.goto('./topics/china-rivers/')
  await articleReady(page,'china-rivers')
  // Simulate the old localStorage image remaining visible for two lock grants.
  // The actual IndexedDB transaction and the new tab's journal are unaffected.
  await page.evaluate(earlier=>{
    const read=Storage.prototype.getItem
    let delayed=2
    Storage.prototype.getItem=function(key){
      if(this===localStorage&&delayed){
        if(key==='terra-atlas-v1')return earlier.snapshot
        if(key==='terra-atlas-checkpoint-v1'){delayed--;return earlier.checkpoint}
      }
      return read.call(this,key)
    }
    document.querySelector<HTMLButtonElement>('.reading-toolbar [aria-pressed]')!.click()
  },earlier)
  const snapshot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('terra-atlas-v1')||'{}').savedTopics?.sort())
  await expect.poll(snapshot).toEqual(['china-rivers','world-oceans'])
  await page.evaluate(()=>localStorage.clear())
  await page.reload()
  await articleReady(page,'china-rivers')
  await page.getByRole('button',{name:'收藏专题',exact:true}).click()
  await expect.poll(view).toEqual({topics:['china-rivers'],pending:false,checkpoint:expect.stringMatching(/^[0-9a-f]{32}$/)})
})

test('finishing the first map load does not move export out from under a pressed pointer',async({page})=>{
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/data/countries.geojson{,.gz}',async route=>{await gate;await route.continue()})
  const button=page.getByRole('button',{name:'导出记录',exact:true})
  let before!:number
  try{
    await page.goto('./topics/landform-landscapes/')
    await articleReady(page,'landform-landscapes')
    await clickHeaderAction(page,'打开收藏')
    await button.click({trial:true})
    await expect(page.locator('.app')).toHaveAttribute('data-map-status','loading')
    const box=(await button.boundingBox())!
    before=box.y
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await page.mouse.down()
  }finally{release()}
  await baseReady(page)
  expect(Math.abs((await button.boundingBox())!.y-before)).toBeLessThanOrEqual(1)
  const file=page.waitForEvent('download')
  await page.mouse.up()
  expect((await file).suggestedFilename()).toMatch(/\.json$/)
})

test('quota-limited imports and prior edits can be exported together',async({page})=>{
  await page.goto('./topics/landform-landscapes/')
  await articleReady(page,'landform-landscapes')
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem
    Storage.prototype.setItem=function(key,value){
      if(this===localStorage&&key.startsWith('terra-atlas-pending-v1/'))throw new DOMException('test quota','QuotaExceededError')
      return original.call(this,key,value)
    }
  })
  await page.getByRole('button',{name:'收藏专题',exact:true}).click()
  await expect(page.getByText('浏览器无法保存记录，本页的修改仍可导出备份。',{exact:true})).toBeVisible()
  await clickHeaderAction(page,'打开收藏')
  const incoming={favorites:['yangtze','yellow-river'],savedTopics:['world-oceans'],collections:[{id:'rivers',name:'河流观察',places:['yangtze']}]}
  await page.getByLabel('导入探索记录文件').setInputFiles({name:'known-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'terra-atlas-records',preferences:incoming}))})
  await expect(page.locator('.collection-list')).toContainText('河流观察')
  const file=page.waitForEvent('download')
  await page.getByRole('button',{name:'导出记录',exact:true}).click()
  const stream=await (await file).createReadStream(),parts:Buffer[]=[]
  for await(const chunk of stream!)parts.push(chunk)
  const exported=JSON.parse(Buffer.concat(parts).toString()).preferences
  expect(exported.favorites).toEqual(incoming.favorites)
  expect(exported.collections).toEqual(incoming.collections)
  expect(exported.savedTopics.sort()).toEqual(['landform-landscapes','world-oceans'])
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('terra-atlas-v1')||'{}').favorites)).toEqual([])
})

test('a reader can close before its mirror is written and reopen with its saved topic',async({page,context})=>{
  const lockTab=await context.newPage()
  await lockTab.goto('./data/climate-legend.json')
  await lockTab.evaluate(()=>new Promise<void>(ready=>{
    void navigator.locks.request('terra-atlas-v1',()=>new Promise<void>(release=>{
      window.addEventListener('release-test-lock',()=>release(),{once:true})
      ready()
    }))
  }))
  await page.goto('./topics/world-oceans/')
  await articleReady(page,'world-oceans')
  await page.getByRole('button',{name:'收藏专题',exact:true}).click()
  await expect(page.locator('.reading-toolbar [aria-pressed]')).toHaveAttribute('aria-pressed','true')
  expect(await lockTab.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('terra-atlas-pending-v1/')))).toBe(true)
  await page.close()
  const reopen=await context.newPage()
  await reopen.goto('./topics/world-oceans/')
  await articleReady(reopen,'world-oceans')
  await expect(reopen.locator('.reading-toolbar [aria-pressed]')).toHaveAttribute('aria-pressed','true')
  await lockTab.evaluate(()=>window.dispatchEvent(new Event('release-test-lock')))
  await expect.poll(()=>lockTab.evaluate(()=>({
    saved:JSON.parse(localStorage.getItem('terra-atlas-v1')||'{}').savedTopics,
    pending:Object.keys(localStorage).filter(key=>key.startsWith('terra-atlas-pending-v1/')).length,
  }))).toEqual({saved:['world-oceans'],pending:0})
})

test('opening the topic library migrates the legacy snapshot without a map interaction',async({page})=>{
  await page.goto('./data/climate-legend.json')
  await page.evaluate(()=>localStorage.setItem('terra-atlas-v1',JSON.stringify({savedTopics:['landform-karst','landform-wind']})))
  await page.goto('./topics/')
  await expect(page.locator('.study-library')).toBeVisible()
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('terra-atlas-v1')!).savedTopics)).toEqual(['landform-landscapes'])
})
