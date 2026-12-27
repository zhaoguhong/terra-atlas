import {expect,test} from '@playwright/test'
import {baseReady} from './map-readiness'

test.use({reducedMotion:'reduce'})

for(const [path,button,title,close] of [
  ['/topics/earth-seasons/','逐月观察全球积雪','一年中的积雪','关闭积雪地图'],
  ['/topics/china-regions/','对照四川盆地的地形与人口','四川盆地 · 地形与人口','关闭地形与人口对照'],
  ['/#place=japan','比较本州岛的大小','地理轮廓大小对照','关闭轮廓对照'],
  ['/#place=yangtze','追踪汉江与长江','地图观察','关闭地图观察'],
]){
  test('opening '+button+' by keyboard focuses a named control on the first event',async({page})=>{
    await page.goto(path)
    if(path.startsWith('/#')){
      await baseReady(page)
      const handle=page.getByRole('button',{name:'调整阅读面板大小',exact:true})
      if(await handle.isVisible())await handle.press('End')
    }
    const trigger=page.locator('.app').getByRole('button',{name:button,exact:true}).last()
    await expect(trigger).toHaveAttribute('aria-haspopup','dialog')
    await trigger.focus()
    // Waiting for the final DOM would miss focus entering an empty dialog.
    const first=await page.evaluateHandle(()=>{
      const entry:{title?:string|null;control?:string|null}={}
      document.addEventListener('focusin',function capture(event){
        const node=event.target
        if(!(node instanceof HTMLElement))return
        const dialog=node.closest('dialog')
        if(!dialog)return
        document.removeEventListener('focusin',capture)
        entry.title=dialog.getAttribute('aria-label')||document.getElementById(dialog.getAttribute('aria-labelledby')||'')?.textContent
        entry.control=node.getAttribute('aria-label')
      })
      return entry
    })
    await page.keyboard.press('Enter')
    const dialog=page.getByRole('dialog',{name:title,exact:true})
    await expect(dialog.getByRole('button',{name:close})).toBeFocused()
    expect(await first.jsonValue()).toEqual({title,control:close})
    await first.dispose()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
  })
}
