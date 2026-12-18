import {expect,test} from '@playwright/test'
import {baseReady,selectedGeometry} from './map-readiness'

test('an older city name in navigation and trail is corrected by ID on reload',async({page})=>{
  const id='city-ne-1159149783'
  await page.goto('/#place='+id)
  await baseReady(page)
  await expect(page.locator('.knowledge-panel h2')).toHaveText('百色')
  await selectedGeometry(page)
  const position=await page.evaluate(()=>{
    const snapshot=structuredClone(history.state)
    const {selection}=snapshot.terraAtlasNavigation
    selection.card.name='白城'
    selection.card.aliases=['白城']
    snapshot.terraAtlasNavigation.trail=[structuredClone(selection)]
    history.replaceState(snapshot,'')
    return selection.card.coordinates
  })
  await page.reload()
  await baseReady(page)
  await selectedGeometry(page)
  await expect(page.locator('.knowledge-panel h2')).toHaveText('百色')
  const restored=await page.evaluate(()=>history.state.terraAtlasNavigation)
  for(const saved of [restored.selection,restored.trail[0]]){
    expect(saved.card.id).toBe(id)
    expect(saved.card.name).toBe('百色')
    expect(saved.card.coordinates).toEqual(position)
    expect(saved.card.aliases).not.toContain('白城')
  }
})
