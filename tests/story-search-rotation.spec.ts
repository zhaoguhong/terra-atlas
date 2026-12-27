import {test,expect,type Locator,type Page} from '@playwright/test'
import {articleReady,baseReady,renderFrames} from './map-readiness'

const search=(page:Page)=>page.getByRole('combobox',{name:'搜索地理对象'})
const options=(page:Page)=>page.locator('#place-search-results [role=option]')

async function expectChoice(page:Page,choice:Locator){
  await expect(search(page)).toBeFocused()
  await expect(choice).toHaveAttribute('aria-selected','true')
  await expect(search(page)).toHaveAttribute('aria-activedescendant',await choice.getAttribute('id')||'')
  await expect.poll(()=>choice.evaluate(node=>{
    const box=node.parentElement!,row=node.getBoundingClientRect()
    const top=row.top-box.getBoundingClientRect().top-box.clientTop
    return top>=-1&&top+Math.min(box.clientHeight,row.height)<=box.clientHeight+1
  })).toBe(true)
}

test('active search result stays readable on rotation, text enlargement and Back',async({page},info)=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/')
  await baseReady(page)
  const input=search(page)
  await input.fill('长江')
  const hit=options(page).filter({hasText:'沿汉江和长江追踪水路'})
  await expect(hit).toHaveCount(1)
  for(let i=0;i<12&&await hit.getAttribute('aria-selected')!=='true';i++)await input.press('ArrowDown')
  await expectChoice(page,hit)
  const narrow={width:320,height:668}
  const short=info.project.name==='desktop'?{width:1440,height:360}:{width:844,height:390}
  for(const size of [short,narrow,short]){
    if(size===narrow)await page.evaluate(()=>document.documentElement.style.setProperty('-webkit-text-size-adjust','200%','important'))
    await page.setViewportSize(size)
    await renderFrames(page)
    await expectChoice(page,hit)
  }
  await input.press('Enter')
  await articleReady(page,'china-rivers')
  await expect(page).toHaveURL(/china-rivers\/\?activity=1#china-water-journey-section-3$/)
  await page.goBack()
  await baseReady(page)
  await expect(input).toHaveValue('长江')
  await expectChoice(page,hit)
  expect(errors.filter(message=>/ResizeObserver/i.test(message))).toEqual([])
})

test('manual search scrolling survives reflow until the next arrow or query, ignoring IME keys',async({page})=>{
  await page.goto('/')
  await baseReady(page)
  const input=search(page)
  await input.fill('San')
  const list=page.locator('#place-search-results')
  await expect(options(page).nth(8)).toBeAttached()
  await input.press('ArrowDown')
  const chosen=options(page).nth(1)
  await expectChoice(page,chosen)
  const first=options(page).first()
  // An earlier label can wrap while both the selected row and popup stay the same size.
  await first.evaluate(node=>{node.style.minHeight='530px'})
  await expectChoice(page,chosen)
  await first.evaluate(node=>{node.style.minHeight=''})
  await expectChoice(page,chosen)
  await list.dispatchEvent('wheel',{deltaY:900})
  await list.evaluate(node=>{node.scrollTop=node.scrollHeight})
  await page.setViewportSize({width:660,height:320})
  await renderFrames(page)
  for(const key of ['ArrowDown','Enter','Escape'])await input.dispatchEvent('keydown',{key,isComposing:true})
  await input.evaluate(node=>{
    const confirm=new KeyboardEvent('keydown',{key:'Enter',bubbles:true})
    Object.defineProperty(confirm,'keyCode',{value:229})
    node.dispatchEvent(confirm)
  })
  await expect(chosen).toHaveAttribute('aria-selected','true')
  await expect.poll(()=>list.evaluate(node=>node.scrollTop)).toBeGreaterThan(180)
  await input.press('ArrowUp')
  await expectChoice(page,first)
  await list.dispatchEvent('pointerdown',{pointerType:'touch'})
  await list.evaluate(node=>{node.scrollTop=node.scrollHeight})
  await input.fill('Springfield')
  await expect(options(page).filter({hasText:'斯普林菲尔德'})).toHaveCount(5)
  await expectChoice(page,first)
})
