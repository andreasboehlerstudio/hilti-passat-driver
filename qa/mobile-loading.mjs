// Run after npm run build and node crazy/build.mjs. Test only the release files.
// node qa/mobile-loading.mjs [hilti|sales] [chromium|webkit] [portrait|landscape]
// Default: both games in WebKit portrait and Chromium short landscape.
import { chromium, webkit } from 'playwright'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

// WebKit's document.fonts.ready waits for the load event, including the
// very texture this test keeps pending until after the first screenshot.
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY='1'

const root = new URL('../', import.meta.url)
const args = process.argv.slice(2)
const games = ['hilti', 'sales']
const engines = { chromium, webkit }
const views = [
  { width:390, height:844, orientation:'portrait', engine:'webkit' },
  { width:568, height:320, orientation:'landscape', engine:'chromium' },
]
for (const arg of args) assert.ok(
  [...games, ...Object.keys(engines), 'portrait', 'landscape', '390', '568'].includes(arg),
  'Unknown test filter: ' + arg
)
const selected = names => args.some(arg => names.includes(arg)) ? names.filter(n => args.includes(n)) : names
const engineFilter = args.filter(arg => Object.hasOwn(engines, arg))
const viewFilter = args.filter(arg => views.some(v => [String(v.width),v.orientation].includes(arg)))
const mime = { html:'text/html', js:'text/javascript', css:'text/css', svg:'image/svg+xml',
  webp:'image/webp', woff2:'font/woff2', woff:'font/woff', bin:'application/octet-stream' }
let demo
async function asset(game, name) {
  if (game === 'hilti') return readFile(new URL('dist/' + name, root))
  demo ??= unzipSync(await readFile(new URL('../YouTube Playables/Sales-Rep-Rush-demo.zip', root)))
  assert.ok(Object.hasOwn(demo, name), 'Missing demo asset: ' + name)
  return Buffer.from(demo[name])
}

async function test(browser, game, { width, height }) {
  const tag = [game,browser.browserType().name(),width].join('-')
  const page = await browser.newPage({ viewport:{width,height}, hasTouch:true, isMobile:true })
  page.setDefaultTimeout(20000)
  const base = 'http://127.0.0.1:5392/' + game + '/'
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  let release, waiting = false
  const gate = new Promise(resolve => { release = resolve })
  await page.route('**/*', async route => {
    const url = route.request().url().split('?')[0]
    const name = url.slice(base.length)
    if (!url.startsWith(base) || !/^[\w./-]+$/.test(name) || name.includes('..')) {
      errors.push('Unexpected request: ' + url)
      return route.abort()
    }
    if (name === 'valley.webp') {
      waiting = true
      await gate
    }
    try {
      await route.fulfill({ contentType:mime[name.split('.').at(-1)], body:await asset(game,name) })
    } catch (e) {
      if (!page.isClosed()) {
        errors.push(e.message)
        await route.abort().catch(() => {})
      }
    }
  })
  const screenshot = label => page.screenshot({
    path:fileURLToPath(new URL('qa/tmp-loading-' + tag + '-' + label + '.png', root)),
  })
  const state = name => page.locator('body[data-screen="' + name + '"]').waitFor({state:'attached'})
  const tap = selector => page.locator(selector).tap()
  const dialog = page.locator('dialog#routeLoading[open]')
  const cancel = dialog.locator('#cancelLoad')
  const origin = game === 'hilti' ? 'maps' : 'menu'
  async function begin() {
    if (game === 'hilti') await page.locator('.stage:visible').filter({ hasText:'Paris' }).tap()
    else await tap('#start')
    await cancel.waitFor({state:'visible', timeout:5000})
    assert.ok(waiting, 'Test must hold the scene texture during loading')
    assert.match(await dialog.innerText(), /Paris/i)
    assert.ok(await cancel.isEnabled())
    const box = await cancel.boundingBox()
    assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 &&
      box.y + box.height <= height + 1, 'Cancel button must fit the viewport')
  }
  try {
    await page.goto(base + 'index.html', { waitUntil:'domcontentloaded' })
    if (game === 'hilti' && await page.locator('#intro').isVisible()) await tap('#intro')
    await state('menu')
    await tap(game === 'hilti' ? '#start' : '#chooseMap')
    await state('maps')
    await page.fill('#findCity','Paris')
    assert.equal(await page.locator('.stage:visible').count(), 1)
    if (game === 'sales') {
      await tap('.stage:visible')
      await state('menu')
      assert.equal(await page.locator('#menuDestination').textContent(), 'Paris')
      assert.match(await page.locator('#start').innerText(),/Paris/i)
      assert.equal(await page.locator('#chooseMap').getAttribute('data-choice'),'waiting')
      await screenshot('picked')
    }
    await begin()
    await dialog.locator('img').evaluate(img=>img.decode())
    await screenshot('waiting')
    await cancel.tap()
    await dialog.waitFor({state:'detached'})
    await state(origin)
    await begin()
    release()
    await state('play')
    assert.equal(await dialog.count(), 0)
    assert.equal(await page.locator('#destination').textContent(), 'Paris')
    await page.waitForFunction(() => /[1-9]/.test(document.querySelector('#points').textContent))
    await screenshot('drive')
    assert.deepEqual(errors, [])
    console.log('PASS', tag, 'touch, delayed scene, cancel, retry and score')
  } catch (error) {
    console.error(tag, errors, await page.locator('body').getAttribute('data-screen'))
    await screenshot('failure').catch(() => {})
    throw error
  } finally {
    release()
    await page.close()
  }
}

for (const view of views) {
  if (viewFilter.length && !viewFilter.some(v => v === view.orientation || v === String(view.width))) continue
  for (const name of engineFilter.length ? engineFilter : [view.engine]) {
    const browser = await engines[name].launch({
      executablePath:name === 'chromium' ? process.env.CHROMIUM_PATH : process.env.WEBKIT_PATH,
      args:name === 'chromium' ? ['--enable-unsafe-swiftshader'] : [],
    })
    try {
      for (const game of selected(games)) await test(browser, game, view)
    } finally { await browser.close() }
  }
}
