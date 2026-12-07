import type {Page} from '@playwright/test'
import {resolve} from 'node:path'

// A flat, synthetic tile keeps editing and playback tests independent of geography.
export function stubInteractionTerrain(page:Page){
  return page.route('**/terrarium/**',route=>route.fulfill({
    contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'},
    path:resolve('tests/fixtures/flat-terrain.png'),
  }))
}
