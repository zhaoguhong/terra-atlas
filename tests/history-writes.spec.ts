import {expect,test,type Locator} from '@playwright/test'
import {baseReady,sourceLoaded} from './map-readiness'

test.use({reducedMotion:'reduce'})

// Use separate input events, just as a drag or a held key does. Checking
// only the final value would miss an unhandled history API exception.
async function continuousInput(input:Locator,last:string) {
  const result=await input.evaluate(async (element:HTMLInputElement,value)=>{
    const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!
    const native=history.replaceState
    let writes=0
    history.replaceState=function(...args){writes++;return native.apply(this,args)}
    const start=performance.now()
    try{
      for(let i=0;i<120&&element.isConnected;i++){
        const next=element.type==='range'?String((15+i%15*5)/100):'河'+i
        set.call(element,i===119?value:next)
        element.dispatchEvent(new Event('input',{bubbles:true}))
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
      }
      return {connected:element.isConnected,writes,seconds:(performance.now()-start)/1000}
    }finally{history.replaceState=native}
  },last)
  expect(result.connected).toBe(true)
  expect(result.writes).toBeLessThanOrEqual(6*(1+Math.ceil(result.seconds)))
  await expect(input).toHaveValue(last)
}

test('rapid catalogue changes survive an immediate reload and browser traversal',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/')
  await baseReady(page)
  await page.getByRole('link',{name:'学主题',exact:true}).click()
  const input=page.getByRole('searchbox',{name:'搜索主题和主题成员'})
  await continuousInput(input,'河流')
  await page.reload()
  await expect(input).toHaveValue('河流')
  await page.goBack()
  await expect(page.locator('.app')).toHaveAttribute('data-study-screen','map')
  await page.goForward()
  await expect(input).toHaveValue('河流')
  expect(errors).toEqual([])
})

test('a long opacity drag does not break the map and keeps its final value',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/#topic=map-climate&layers=climate,borders,terrain')
  await baseReady(page)
  await sourceLoaded(page,'climate')
  await continuousInput(page.locator('#climate-opacity'),'0.65')
  await page.reload()
  await baseReady(page)
  await sourceLoaded(page,'climate')
  await expect.poll(()=>page.evaluate(()=>window.__terraAtlas!.map.getPaintProperty('climate-fill','fill-opacity'))).toBe(.65)
  expect(errors).toEqual([])
})

test('a browser refusing a snapshot cannot erase a later page or an unfinished filter',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/')
  await baseReady(page)
  await page.getByRole('link',{name:'学主题',exact:true}).click()
  const input=page.getByRole('searchbox',{name:'搜索主题和主题成员'})
  await expect(input).toBeVisible()
  await page.evaluate(()=>{
    const native=history.replaceState
    history.replaceState=function(...args){
      if(args[0]?.terraAtlasNavigation?.topicQuery==='喀斯特'&& !document.body.dataset.refused){
        document.body.dataset.refused='true'
        throw new DOMException('Too many writes','SecurityError')
      }
      return native.apply(this,args)
    }
  })
  await input.fill('喀斯特')
  await expect(page.locator('body')).toHaveAttribute('data-refused','true')
  await page.goBack()
  await expect(page.locator('.app')).toHaveAttribute('data-study-screen','map')
  await page.goForward()
  await expect(input).toHaveValue('喀斯特')
  await expect.poll(()=>page.evaluate(()=>history.state?.terraAtlasNavigation?.topicQuery)).toBe('喀斯特')
  expect(errors).toEqual([])
})

test('navigation during a history write limit retries the last address and filter together',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/')
  await baseReady(page)
  const count=await page.evaluate(()=>{
    for(const method of ['pushState','replaceState'] as const){
      const native=history[method]
      history[method]=function(...args){
        if(document.body.dataset.blockWrites){
          document.body.dataset.refused='true'
          throw new DOMException('Too many writes','SecurityError')
        }
        return native.apply(this,args)
      }
    }
    document.body.dataset.blockWrites='true'
    return history.length
  })
  const library=page.getByRole('link',{name:'学主题',exact:true})
  const input=page.getByRole('searchbox',{name:'搜索主题和主题成员'})
  await library.click()
  for(let i=0;i<12;i++)await input.fill('河'+i)
  await input.fill('河流')
  await expect(page.locator('body')).toHaveAttribute('data-refused','true')
  await page.evaluate(()=>{delete document.body.dataset.blockWrites})
  await expect.poll(()=>page.evaluate(()=>[
    location.pathname,history.state?.terraAtlasUrl===location.href,
    history.state?.terraAtlasNavigation?.topicQuery,history.length,
  ])).toEqual(['/topics/',true,'河流',count])
  await page.reload()
  await expect(input).toHaveValue('河流')
  expect(errors).toEqual([])
})
