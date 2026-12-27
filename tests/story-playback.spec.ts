import {expect,test} from '@playwright/test'

for(const [id,stage,button,playing] of [
  ['yangtze','.water-stage','.water-play','暂停沿河播放'],
  ['seasons','.se-hero','.se-play','暂停'],
  ['latitude','.lt-stage','.lt-travel button[aria-pressed]','暂停旅行'],
  ['passage','.passage-voyage','.passage-play','暂停'],
]){
  test(id+' stops when the scene leaves the viewport and waits for the reader to resume',async({page})=>{
    await page.goto('/explore/'+id+'/')
    const scene=page.locator(stage)
    const play=page.locator(button)
    await play.click()
    await expect(play).toHaveAccessibleName(playing)
    await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}))
    await expect(scene).not.toBeInViewport()
    await expect(play).not.toHaveAccessibleName(playing)
    await play.scrollIntoViewIfNeeded()
    await expect(scene).toBeInViewport()
    await expect(play).not.toHaveAccessibleName(playing)
    const paused=page.url()
    await play.click()
    await expect(play).toHaveAccessibleName(playing)
    await expect.poll(()=>page.url(),{timeout:12000}).not.toBe(paused)
    await play.click()
    await expect(play).not.toHaveAccessibleName(playing)
  })
}
