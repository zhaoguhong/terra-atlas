// Compare local production previews. See docs/performance.md for the measurement boundary.
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import examples from '../src/data/route-examples.json' with { type: 'json' }

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:4176/' },
  before: { type: 'string' },
  rounds: { type: 'string', default: '3' },
} })
const rounds = Number(values.rounds)
assert(Number.isSafeInteger(rounds) && rounds > 0, 'Use a positive integer for --rounds')

function preview(url) {
  const base = new URL(url)
  assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) && base.protocol === 'http:' &&
    !base.username && !base.password && !base.search && !base.hash, 'Use a local HTTP preview URL')
  if (!base.pathname.endsWith('/')) base.pathname += '/'
  return base
}

const builds = [{ name: 'current', url: preview(values.url) }]
if (values.before) builds.unshift({ name: 'before', url: preview(values.before) })
const mobile = { width: 390, height: 844 }
const desktop = { width: 1440, height: 950 }
const scenarios = [
  ['mobile-home', mobile, ''],
  ['mobile-routes', mobile, 'routes/'],
  ['mobile-topics', mobile, 'topics/'],
  ['mobile-topics-draft', mobile, 'topics/', true],
  ['mobile-article-draft', mobile, 'topics/world-oceans/', true],
  ['mobile-map-draft', mobile, '', true],
  ['desktop-home', desktop, ''],
  ['desktop-routes', desktop, 'routes/'],
  ['desktop-topics', desktop, 'topics/'],
  ['desktop-article', desktop, 'topics/world-oceans/'],
  ['desktop-yangtze', desktop, '#place=yangtze'],
  ['desktop-compare', desktop, ''],
]

async function measure(browser, build, [label, viewport, path, draft = false]) {
  const context = await browser.newContext({
    viewport, deviceScaleFactor: 1, isMobile: viewport === mobile, hasTouch: viewport === mobile,
    locale: 'zh-CN', reducedMotion: 'reduce', serviceWorkers: 'block',
  })
  try {
    const page = await context.newPage()
    const errors = []
    const requests = []
    let terrainRequests = 0
    page.on('pageerror', error => errors.push(error.message))
    page.on('request', request => {
      const url = new URL(request.url())
      if (url.protocol === 'http:' && url.origin === build.url.origin) requests.push(url.pathname + url.search)
    })
    page.on('response', response => {
      const url = new URL(response.url())
      if (url.origin === build.url.origin && !response.ok()) errors.push(response.status() + ' ' + url.pathname)
    })
    // Count the attempt but never transfer external tiles or include them in the byte totals.
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === build.url.origin) return route.continue()
      if (url.pathname.includes('/terrarium/')) terrainRequests++
      return route.abort()
    })
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 40, downloadThroughput: 20e6 / 8, uploadThroughput: 10e6 / 8,
    })
    if (draft) await page.addInitScript(points => {
      sessionStorage.setItem('atlas-map-route', JSON.stringify(points))
    }, examples.qinling)
    const response = await page.goto(new URL(path, build.url).href, { waitUntil: 'domcontentloaded' })
    assert(response?.ok(), 'Could not open ' + label)
    await page.waitForFunction(path => {
      if (!path || path.startsWith('#')) {
        const atlas = window.__terraAtlas
        const map = atlas?.map
        if (!atlas?.data.land?.features.length || !atlas.data.countries?.features.length ||
          document.querySelector('.app')?.dataset.mapStatus !== 'ready') return false
        if (path === '#place=yangtze') {
          // The empty selection can be ready before the river, photo and climate lookup arrive.
          const panel = document.querySelector('.knowledge-panel')
          const photo = panel?.querySelector('.reading-figure img')
          return panel?.querySelector('h2')?.textContent === '长江' && panel.querySelector('.sources a') &&
            photo?.complete && photo.naturalWidth > 0 && panel.querySelector('.probe-climate') &&
            map?.getLayer('selection-line') && map.loaded() && !map.isMoving() &&
            map.queryRenderedFeatures({ layers: ['selection-line'] }).some(f => f.properties.id === 'river-yangtze')
        }
        return map?.getLayer('place-labels') && map.queryRenderedFeatures({ layers: ['place-labels'] }).some(f => f.properties.name)
      }
      if (path === 'routes/') return document.querySelector('.planner-map canvas') &&
        document.querySelector('.planner-credit') && !document.querySelector('.planner-map-status')
      if (path === 'topics/') return !!document.querySelector('.study-library .topic-library')
      return !!document.querySelector('.topic-reading-page[data-reading-topic] h1')
    }, path)
    if (!path && draft) await page.locator('.atlas-map .planner-pin').nth(examples.qinling.length - 1).waitFor()
    await page.waitForLoadState('networkidle')
    if (label === 'desktop-compare') {
      await page.getByRole('button', { name: '打开两地对比', exact: true }).click()
      await page.getByRole('button', { name: /长江与黄河/ }).click()
      const lengths = page.locator('.compare-overview tr').filter({ hasText: '干流长度' })
      for (const length of ['6,300', '5,464']) await lengths.locator('td').filter({ hasText: length }).waitFor()
      await page.waitForLoadState('networkidle')
    }
    // networkidle may already have fired before a late, lazily loaded image.
    // Match every observed URL against a completed Resource Timing entry.
    const measured = await page.waitForFunction(count => {
      const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
        .filter(entry => new URL(entry.name).origin === location.origin)
      if (entries.length < count || entries.some(entry => !entry.encodedBodySize)) return false
      return {
        files: entries.map(entry => {
          const url = new URL(entry.name)
          return url.pathname + url.search
        }),
        bytes: entries.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
        mapEngine: entries.some(entry => /\/assets\/map-[^/]+\.js$/.test(entry.name)),
        cardGroups: entries.flatMap(entry => entry.name.match(/\/assets\/places-([a-z]+)-[^/]+\.js$/)?.slice(1) || []),
      }
    }, requests.length)
    const { files, ...totals } = await measured.jsonValue()
    assert.deepEqual(files.sort(), requests.sort(), 'Incomplete resource accounting on ' + label)
    assert.deepEqual(errors, [], label + ' had page errors: ' + errors.join(', '))
    if (build.name === 'current') {
      assert.deepEqual(totals.cardGroups, label === 'desktop-yangtze' ? ['rivers'] : [], 'Unexpected card groups on ' + label)
    }
    return { ...totals, requests: requests.length, terrainRequests }
  } finally {
    await context.close()
  }
}

const browser = await chromium.launch()
try {
  const results = []
  for (let round = 1; round <= rounds; round++) {
    for (const scenario of scenarios) {
      for (const build of round % 2 ? builds : [...builds].reverse()) {
        const row = await measure(browser, build, scenario)
        results.push({ round, page: scenario[0], build: build.name, ...row })
      }
    }
  }
  console.log(JSON.stringify({ chromium: browser.version(), results }, null, 2))
  const unexpected = results.filter(row => row.build === 'current' &&
    (row.terrainRequests || (['mobile-topics', 'desktop-topics', 'mobile-topics-draft', 'mobile-article-draft', 'desktop-article'].includes(row.page) && row.mapEngine)))
  assert.deepEqual(unexpected, [], 'Unexpected background elevation or map engine requests')
} finally {
  await browser.close()
}
