import assert from 'node:assert/strict'
import routes from '../tests/fixtures/route-terrain/routes.json' with { type: 'json' }

// An unfinished route exercises two movable waypoints without starting elevation requests.
const draft = '/routes/#' + new URLSearchParams({ points: JSON.stringify([...routes.qinling, null]) })

export default [
  {
    path: '/',
    live: 'https://terraatlas.zhaoguhong.com/',
    async check({ page, visible, tap, mobile, height }) {
      await page.waitForFunction(() => !!document.querySelector('.app[data-map-status="ready"]'))
      const map = await visible('.maplibregl-canvas')
      const header = await visible('.header')
      assert(
        Math.abs(map.y - header.y - header.height) <= 1 &&
          Math.abs(map.y + map.height - height) <= 1,
        'Map must fill area below header',
      )
      await visible('[aria-label="搜索地理对象"]')
      if (mobile) {
        await tap('[aria-label="展开图例"]')
        await visible('[aria-label="收起图例"]')
        await tap('[aria-label="收起图例"]')
      }
      await tap('.atlas-route-launch')
      const start = '.atlas-route-panel .planner-points input'
      const field = await visible(start)
      await tap(start)
      await page.keyboard.insertText('汉水')
      const choice = '.atlas-route-panel .planner-results button'
      const suggestion = await visible(choice)
      const editing = await visible(start)
      assert(editing.width >= field.width - 2 && editing.width >= 120, 'Search results squeezed the route field')
      assert(suggestion.y >= editing.y + editing.height - 1, 'A suggestion overlaps the active field')
      await tap(choice)
      await page.waitForFunction((s) => document.querySelector(s)?.value === '汉江（汉中段）', start)
    },
  },
  {
    path: draft,
    live: 'https://terraatlas.zhaoguhong.com' + draft,
    async check({ page, visible, mobile }) {
      const field = await visible('.planner-waypoint-row input')
      const move = await visible('.planner-waypoint-order button:not(:disabled)')
      assert(field.width >= 120, 'Waypoint name is clipped')
      assert(move.width >= (mobile ? 44 : 32) && move.height >= (mobile ? 44 : 32), 'Waypoint controls are too small')
      if (mobile) await visible('.planner-mobile-nav button')
      await page.waitForFunction(() => {
        const canvas = document.querySelector('.planner-map .maplibregl-canvas')
        return canvas?.clientHeight >= 200 && !document.querySelector('.planner-map-status')
      })
    },
  },
]
