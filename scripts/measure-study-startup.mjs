// Compare real, unmodified builds. Time the first enabled control in the
// content, excluding static links and the persistent navigation bar.
import assert from 'node:assert/strict'
import {parseArgs} from 'node:util'
import {chromium} from 'playwright'

const {values} = parseArgs({options:{
  url:{type:'string', default:'http://127.0.0.1:4176/'},
  before:{type:'string'},
  rounds:{type:'string',default:'5'},
}})
const rounds = Number(values.rounds)
assert(Number.isSafeInteger(rounds) && rounds>0, 'Use a positive integer for --rounds')
function preview(url) {
  const base = new URL(url)
  assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname) && base.protocol==='http:' &&
    !base.search && !base.hash && !base.username && !base.password, 'Use a local HTTP preview URL')
  if (!base.pathname.endsWith('/')) base.pathname+='/'
  return base
}
const builds=[['current',preview(values.url)]]
if(values.before)builds.unshift(['before',preview(values.before)])
const viewport={width:390,height:844}
const pages=['topics/','topics/china-provinces/','explore/rail/','explore/yangtze/','explore/satellite/','explore/qinling/']
const browser=await chromium.launch()
async function measure(base,path){
  const context=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'})
  try{
    const page=await context.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(()=>{
      const observer=new MutationObserver(()=>{
        if(!document.querySelector('.story-main button:enabled, .app .reading-toolbar button:enabled, input[aria-label="搜索主题和主题成员"]:enabled'))return
        performance.mark('study-controls')
        observer.disconnect()
      })
      observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']})
    })
    const response=await page.goto(new URL(path,base).href,{waitUntil:'domcontentloaded'})
    assert(response?.ok(),path)
    await page.waitForFunction(()=>performance.getEntriesByName('study-controls').length>0)
    assert.deepEqual(errors,[],path)
    assert.equal(await page.locator('.load-recovery,[role="alert"].story-wait').count(),0,path)
    return await page.evaluate(()=>Math.round(performance.getEntriesByName('study-controls')[0].startTime))
  }finally{await context.close()}
}

const results={}
try{
  for(const path of pages){
    const timings=Object.fromEntries(builds.map(([name])=>[name,[]]))
    for(let round=0;round<rounds;round++){
      for(const [name,base] of round%2?[...builds].reverse():builds){
        timings[name].push(await measure(base,path))
      }
    }
    results[path]={}
    for(const [name,samples] of Object.entries(timings)){
      const ordered=[...samples].sort((a,b)=>a-b)
      results[path][name]={medianMs:(ordered[Math.floor((rounds-1)/2)]+ordered[Math.floor(rounds/2)])/2,samples}
    }
  }
  console.log(JSON.stringify({chromium:browser.version(),viewport,rounds,builds:Object.fromEntries(builds),results},null,2))
}finally{await browser.close()}
