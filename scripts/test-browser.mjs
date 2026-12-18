import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { featuredActivity, getActivityPhase } from '../src/contentUpdates.js'
import { initialSiteState } from '../server/lib/activity-service.mjs'
import { testLeaderboardBrowser } from './test-leaderboard-browser.mjs'
import { testResponsive } from './test-responsive.mjs'
import { halloweenShowcase, halloweenTeaserIds } from '../src/lib/halloweenShowcase.js'
import { legacyCatalog } from '../server/lib/catalog-runtime.mjs'
import worksHandler from '../netlify/functions/works.mjs'
process.env.CATALOG_DATA_MODE = 'legacy'
const root = path.resolve('dist')
const rules = (await readFile('dist/_headers', 'utf8')).trim().split(/\n\s*\n/).map(block => {
  const [pattern, ...lines] = block.split('\n')
  return { pattern, headers: lines.map(line => { const i = line.indexOf(':'); return [line.slice(0, i).trim(), line.slice(i + 1).trim()] }) }
})
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' }
// Browser tests never connect to the owner's cloud database.
const publicStateFixture = { ...initialSiteState(), mode: 'firebase' }
const server = createServer(async (req, res) => {
  try {
    if (req.url === '/api/admin/config') { res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end('{"configured":false}'); return }
    if (req.url === '/api/site-config') { res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(publicStateFixture)); return }
    if (req.url.startsWith('/api/voting/')) { res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end('{"voting":null}'); return }
    if (req.url.startsWith('/api/works')) {
      const response = await worksHandler(new Request(new URL(req.url, 'http://127.0.0.1')))
      res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(await response.text()); return
    }
    const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
    let file = path.resolve(root, '.' + urlPath)
    if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end(); return }
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html')
    const body = await readFile(file)
    for (const rule of rules) {
      if (rule.pattern.endsWith('*') ? urlPath.startsWith(rule.pattern.slice(0, -1)) : urlPath === rule.pattern) {
        for (const [key, value] of rule.headers) res.setHeader(key, value)
      }
    }
    res.setHeader('Content-Type', types[path.extname(file).toLowerCase()] || 'application/octet-stream')
    res.end(body)
  } catch { res.writeHead(404).end('Not found') }
})
const testPort = Number(process.env.BROWSER_TEST_PORT || 4173)
const testOrigin = `http://127.0.0.1:${testPort}`

async function launchGame(frame, game) {
  // A green-flag script can finish in one VM step. Subscribe before clicking so
  // even a delayed Playwright check sees that non-monitor scripts actually ran.
  const state = await frame.evaluateHandle(() => {
    const runtime = window.scaffolding.vm.runtime
    const progress = { flag: false, ran: false, idle: false }
    runtime.once('PROJECT_START', () => {
      progress.flag = true
      runtime.once('PROJECT_RUN_START', () => {
        progress.ran = true
        runtime.once('PROJECT_RUN_STOP', () => { progress.idle = true })
      })
    })
    return progress
  })
  try {
    await frame.locator('#launch').click()
    // This fixture returns to idle until the player clicks or presses Space.
    // Deliberately observe it after the script has ended to cover the CI race.
    const fireworks = game.id === '943e725d-327a-4565-a349-e81751c5a6aa'
    if (fireworks) await frame.waitForFunction(s => s.idle, state)
    await frame.waitForFunction(s => s.ran, state)
    assert.equal(await frame.locator('#launch').isHidden(), true, 'launch overlay must close')
    if (fireworks) {
      const visible = expected => frame.waitForFunction(value =>
        window.vm.runtime.getSpriteTargetByName('firework').visible === value, expected)
      await visible(false)
      await frame.locator('canvas').click()
      await visible(true)
      await frame.locator('.green-flag-button').click()
      await visible(false)
      await frame.locator('canvas').press('Space')
      await visible(true)
    }
  } catch (error) {
    console.error('Game startup or interaction failed', game.id, await state.jsonValue().catch(() => 'frame detached'))
    throw error
  } finally {
    await state.dispose()
  }
}

await new Promise((resolve, reject) => { server.once('error', reject); server.listen(testPort, '127.0.0.1', resolve) })
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (process.env.CI ? chromium.executablePath() : process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'), headless: true })
  const page = await browser.newPage()
  const games = legacyCatalog()
  await testResponsive(browser, testOrigin, games)
  const pendingGames = JSON.parse(await readFile('public/games.json', 'utf8')).filter(game => game.releasePending)
  const students = games.filter(game => game.creatorType === 'student')
  const teacherCount = games.length - students.length
  const initialStudentCards = Math.min(students.length, 9)
  const initialTeacherCards = Math.min(teacherCount, 9)
  const newestStudentGame = students[0]
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(`${testOrigin}/admin/`)
  await page.getByText('後台已準備好，等待完成 Firebase 連接設定。完成後即可使用 Google 帳號登入。').waitFor()
  assert.equal(await page.getByRole('button', { name: '確認發布' }).count(), 0, 'unauthenticated visitors must not receive an editor')
  assert.equal(await page.getByRole('heading', { name: '活動管理', exact: true }).count(), 1)
  await page.setViewportSize({ width: 375, height: 812 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'admin should fit a phone viewport')
  await page.setViewportSize({ width: 1280, height: 720 })
  const mediaRequests = []
  page.on('request', request => { if (/\.(?:MP4|mp4)(?:$|\?)/.test(request.url())) mediaRequests.push(request.url()) })
  await page.goto(`${testOrigin}/`)
  const hasShowcase = students.some(game => halloweenTeaserIds.includes(game.id))
  const firstAnnouncement = hasShowcase ? '萬聖節活動的作品' : featuredActivity.isPublished ? '萬聖節魔法 Scratch 創作挑戰' : '敬請期待'
  await page.getByRole('heading', { name: firstAnnouncement, exact: true }).waitFor()
  await page.locator('.hero-video-frame video').evaluate(video => video.play())
  assert.equal(mediaRequests.some(url => url.includes('IMG_3294')), false, 'homepage must not fetch full video')
  assert.equal(mediaRequests.some(url => url.includes('showcase-preview')), true, 'homepage should fetch small preview')
  await page.getByRole('button', { name: '全螢幕播放並開啟聲音' }).click()
  await page.locator('.video-dialog video').evaluate(video => video.play())
  assert.equal(mediaRequests.some(url => url.includes('IMG_3294')), true, 'full video loads on demand')
  assert.equal(await page.locator('.hero-video-frame video').evaluate(video => video.paused), true, 'background preview pauses in dialog')
  await page.getByRole('button', { name: '關閉影片', exact: true }).click()
  await page.locator('.video-dialog').waitFor({ state: 'detached' })
  assert.equal(await page.locator('.game-card').count(), 0)
  assert.equal(await page.locator('a[href="/students/"]').count() > 0, true)
  assert.equal(await page.locator('a[href="/teachers/"]').count() > 0, true)
  assert.equal(await page.locator('.hero-actions a[href="#announcements"]').count(), 1, 'homepage should include an event shortcut')
  const activityPhase = getActivityPhase()
  assert.equal(await page.locator('.activity-reminder').count(), Number(activityPhase !== 'unpublished' && activityPhase !== 'closed'), 'activity reminder should match the current activity phase')
  assert.equal(await page.locator('.nav-drawer-nav a[href="#announcements"] .nav-drawer-update').count(), Number(featuredActivity.isPublished), 'published activity should show a navigation update')
  assert.equal(await page.locator('.header-start > .nav-drawer-trigger + .brand').count(), 1, 'icon menu button should sit to the left of the brand')
  assert.equal(await page.locator('.nav-drawer-trigger-copy').count(), 0, 'desktop menu trigger should remain icon-only')
  await page.locator('.nav-drawer-trigger').click()
  assert.equal(await page.locator('.nav-drawer-layer').evaluate(element => element.classList.contains('is-open')), true, 'navigation drawer should open')
  assert.equal(await page.locator('.nav-drawer-nav a[href="/teachers/"] .nav-drawer-update').getByText('有新內容').count(), 1, 'new teacher work should show a navigation update')
  assert.equal(await page.locator('.nav-drawer-close').evaluate(element => element === document.activeElement), true, 'drawer close button should receive focus')
  assert.equal(await page.locator('body').evaluate(element => element.classList.contains('nav-drawer-open')), true, 'page scroll should lock while drawer is open')
  await page.locator('.nav-drawer-nav a[href="#announcements"]').click()
  await page.waitForTimeout(500)
  assert.equal(new URL(page.url()).hash, '#announcements', 'event navigation should update the URL hash')
  assert.equal(await page.locator('#announcements').evaluate(element => {
    const top = element.getBoundingClientRect().top
    return top >= 0 && top < 160
  }), true, 'event navigation should scroll to the announcement section')
  if (featuredActivity.isPublished) {
    if (hasShowcase) {
      assert.equal(await page.getByRole('link', { name: '看同學的作品' }).getAttribute('href'), halloweenShowcase.path)
      await page.getByRole('button', { name: /查看第.*萬聖節魔法 Scratch 創作挑戰/ }).click()
      await page.getByRole('heading', { name: '萬聖節魔法 Scratch 創作挑戰' }).waitFor()
    }
    assert.equal(await page.getByRole('heading', { name: '萬聖節魔法 Scratch 創作挑戰' }).isVisible(), true)
    assert.deepEqual(await page.locator('.announcement-prizes-list strong').allTextContents(), ['500 元獎學金', '300 元獎學金', '200 元獎學金'])
    assert.equal(await page.getByRole('button', { name: '播放萬聖節活動說明' }).count(), 1)
  } else {
    assert.equal(await page.getByText('敬請期待', { exact: true }).isVisible(), true)
    assert.equal(await page.getByRole('button', { name: '播放萬聖節活動說明' }).count(), 0)
  }
  await page.locator('.nav-drawer-trigger').click()
  await page.locator('.nav-drawer-nav a[href="#learning"]').click()
  await page.waitForTimeout(500)
  assert.equal(new URL(page.url()).hash, '#learning', 'learning navigation should update the URL hash')
  assert.equal(await page.locator('#learning').evaluate(element => {
    const top = element.getBoundingClientRect().top
    return top >= 0 && top < 160
  }), true, 'learning navigation should scroll to the learning section')
  await page.goto(`${testOrigin}/students/`)
  assert.equal(await page.locator('.nav-drawer-nav a[aria-current="page"][href="/students/"]').count(), 1)
  assert.equal(await page.locator('.game-card').count(), initialStudentCards)
  assert.equal(await page.locator('.game-card .game-cover-image').first().getAttribute('src'), newestStudentGame.thumbnail, 'newest student work should appear first')
  if (students.length > 9) {
    const more = page.locator('.load-more a[rel="next"]')
    assert.equal(await more.getAttribute('href'), '/students/page/2/')
    await more.click()
    await page.locator('.game-card').nth(9).waitFor()
    assert.equal(await page.locator('.game-card').count(), Math.min(18, students.length))
    assert.equal(page.url(), testOrigin + '/students/')
  }
  await page.locator('.nav-drawer-trigger').click()
  await Promise.all([
    page.waitForURL(`${testOrigin}/#announcements`),
    page.locator('.nav-drawer-nav a[href="/#announcements"]').click(),
  ])
  await page.getByRole('heading', { name: firstAnnouncement, exact: true }).waitFor({ state: 'visible' })
  await page.waitForTimeout(700)
  const crossPageAnnouncementTop = await page.locator('#announcements').evaluate(element => element.getBoundingClientRect().top)
  assert.equal(crossPageAnnouncementTop >= 0 && crossPageAnnouncementTop < 160, true, `cross-page event navigation should land on the announcement section (top: ${crossPageAnnouncementTop})`)
  await page.goto(`${testOrigin}/students/`)
  await page.getByRole('button', { name: 'English', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: 'All classes', exact: true }).count(), 1)
  for (const className of new Set(students.map(game => game.className))) assert.equal(await page.getByRole('button', { name: className, exact: true }).count(), 1)
  await page.locator('#gallery-search').fill('不存在的作品')
  await page.locator('.empty-state').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.game-card').count(), 0)
  await page.locator('#gallery-search').fill('')
  if (students.length > 9) {
    const lastPage = Math.ceil(students.length / 9)
    await page.goto(`${testOrigin}/students/page/${lastPage}/`)
    const search = page.locator('#gallery-search')
    const previous = page.locator('a[rel="prev"]')
    const next = page.locator('a[rel="next"]')
    await previous.waitFor()
    assert.equal(await next.count(), 0)
    await search.fill('不存在的作品')
    await page.locator('.empty-state').waitFor()
    assert.equal(await previous.count(), 0)
    await search.fill('')
    await page.locator('.game-card').first().waitFor()
    assert.equal(await next.count(), 0)
    assert.equal(await page.locator('.game-card .game-cover-image').first().getAttribute('src'), students[(lastPage - 1) * 9].thumbnail)
  }
  await page.goto(`${testOrigin}/teachers/`)
  assert.equal(await page.locator('.nav-drawer-nav a[aria-current="page"][href="/teachers/"]').count(), 1)
  assert.equal(await page.locator('.game-card').count(), teacherCount ? initialTeacherCards : 0)
  assert.equal(await page.locator('.filter-group').count(), 1)
  assert.equal(await page.getByText('Class', { exact: true }).count(), 0)
  await page.goto(`${testOrigin}/`)
  await page.locator('.nav-drawer-trigger').click()
  assert.equal(await page.locator('.nav-drawer-nav a[href="/teachers/"] .nav-drawer-update').count(), 0, 'visiting teacher gallery should mark its update as seen')
  await page.locator('.nav-drawer-close').click()
  await page.getByRole('button', { name: '中文', exact: true }).click()
  for (const game of games) {
    await page.goto(`${testOrigin}/works/${game.id}/`)
    await page.locator('.work-cover .play-count').waitFor({ state: 'visible' })
    assert.equal(await page.locator('.work-cover .play-count span').textContent(), '0', 'a loaded game without plays should show zero')
    await page.locator('.work-cover .game-cover').click()
    const closeButton = page.getByRole('button', { name: '關閉遊戲播放器' })
    await closeButton.waitFor({ state: 'visible' })
    assert.equal(await page.locator('.game-dialog .dialog-bar button').count(), 1, 'only the close button belongs in the dialog bar')
    const closeButtonBox = await closeButton.boundingBox()
    assert.ok(closeButtonBox.width >= 44 && closeButtonBox.height >= 44, 'close control should be touch friendly')
    const iframe = page.frameLocator('dialog iframe')
    try { await iframe.locator('#launch').waitFor({ state: 'visible', timeout: 30000 }) }
    catch (error) {
      console.error('Game launch failed', game.id, page.frames().map(frame => frame.url()), errors.slice(-3))
      throw error
    }
    await iframe.locator('.fullscreen-button').waitFor({ state: 'visible' })
    assert.equal(await iframe.locator('html').getAttribute('lang'), 'zh-Hant')
    assert.equal(await iframe.locator('#launch').getAttribute('title'), '點擊開始')
    const frame = page.frames().find(f => f.url().includes(game.id + '/index.html'))
    assert.ok(frame, 'game frame loaded')
    assert.equal(await frame.evaluate(() => { try { return Boolean(parent.document.body) } catch { return false } }), false, 'game must not read parent document')
    assert.equal(await frame.evaluate(() => { try { localStorage.setItem('isolation-test', '1'); return true } catch { return false } }), false, 'game must not access gallery storage')
    await launchGame(frame, game)
    await closeButton.click()
    assert.equal(await page.locator('iframe').count(), 0)
    assert.equal(await page.locator('.work-cover .play-count span').textContent(), '1', 'localhost play count should increment')
    if (game === games[0]) {
      await page.locator('.work-cover .game-cover').click()
      assert.equal(await page.locator('.work-cover .play-count span').textContent(), '1', '30-minute cooldown should prevent a duplicate count')
      await page.getByRole('button', { name: '關閉遊戲播放器' }).click()
    }
    console.log(`PASS sandbox + gameplay + close: ${game.id}`)
  }
  await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.locator('.work-cover .game-cover').click()
  const englishPlayer = page.frameLocator('dialog iframe')
  await englishPlayer.locator('#launch').waitFor({ state: 'visible', timeout: 30000 })
  assert.equal(await englishPlayer.locator('html').getAttribute('lang'), 'en')
  assert.equal(await englishPlayer.locator('#launch').getAttribute('title'), 'Click to start')
  assert.equal(await englishPlayer.locator('.pause-button').getAttribute('title'), 'Pause')
  await page.getByRole('button', { name: 'Close game player' }).click()
  await page.getByRole('button', { name: '中文', exact: true }).click()
  await testLeaderboardBrowser(browser, testOrigin, games.find(game => game.leaderboard)?.id)
  for (const game of pendingGames) {
    const detail = await page.goto(`${testOrigin}/works/${game.id}/`)
    assert.equal(detail.status(), 404, 'pending work must not have a public detail page')
    await page.goto(`${testOrigin}${game.playUrl}?lang=zh-Hant`)
    const launch = page.locator('#launch')
    await launch.waitFor({ state: 'visible', timeout: 30000 })
    await launchGame(page, game)
    console.log(`PASS pending work: private detail + runnable package: ${game.id}`)
  }
  const reduced = await browser.newContext({ reducedMotion: 'reduce' })
  await reduced.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage denied') } }) })
  const reducedPage = await reduced.newPage()
  const reducedErrors = []
  reducedPage.on('pageerror', error => reducedErrors.push(error.message))
  const reducedVideos = []
  reducedPage.on('request', request => { if (/\.(MP4|mp4)$/.test(request.url())) reducedVideos.push(request.url()) })
  await reducedPage.goto(`${testOrigin}/`)
  await reducedPage.locator('.hero-video-frame video').waitFor()
  assert.equal(await reducedPage.locator('.hero-video-frame video').getAttribute('src'), null)
  assert.equal(reducedVideos.length, 0, 'reduced motion should not download either video by default')
  await reducedPage.getByRole('button', { name: 'English', exact: true }).click()
  assert.equal(await reducedPage.locator('html').getAttribute('lang'), 'en')
  assert.deepEqual(reducedErrors, [], 'denied storage must not break language or reminders')
  await reducedPage.screenshot({ path: '.packages/home-desktop.webp', type: 'webp' })
  await reducedPage.setViewportSize({ width: 375, height: 812 })
  await reducedPage.screenshot({ path: '.packages/home-mobile.webp', type: 'webp', fullPage: true })
  await reduced.close()
  const noJs = await browser.newContext({ javaScriptEnabled: false })
  const readable = await noJs.newPage()
  await readable.goto(`${testOrigin}/`)
  assert.equal(await readable.locator('.game-card').count(), 0)
  await readable.goto(`${testOrigin}/students/`)
  assert.equal(await readable.locator('.game-card').count(), initialStudentCards)
  for (let offset = 9; offset < students.length; offset += 9) {
    await readable.locator('a[rel="next"]').click()
    assert.equal(readable.url(), `${testOrigin}/students/page/${offset / 9 + 1}/`)
    assert.equal(await readable.locator('.game-card').count(), Math.min(9, students.length - offset))
    assert.equal(await readable.locator('.game-card .game-cover-image').first().getAttribute('src'), students[offset].thumbnail)
  }
  assert.equal(await readable.locator('a[rel="next"]').count(), 0)
  await readable.goto(`${testOrigin}/teachers/`)
  assert.equal(await readable.locator('.game-card').count(), teacherCount ? initialTeacherCards : 0)
  await readable.goto(`${testOrigin}/works/${games[0].id}/`)
  assert.equal(await readable.locator('h1').textContent(), games[0].title)
  await noJs.close()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(`${testOrigin}/works/${games[1].id}/`)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.locator('.work-cover .game-cover').click()
  const mobilePlayer = page.frameLocator('dialog iframe')
  await mobilePlayer.locator('#launch').click()
  const mobileFullscreenButton = mobilePlayer.locator('.fullscreen-button')
  await mobilePlayer.locator('body').evaluate(body => {
    body.requestFullscreen = () => Promise.reject(new TypeError('Fullscreen blocked by the host'))
  })
  await mobileFullscreenButton.click()
  const expandedDialog = page.locator('.game-dialog.player-expanded')
  await expandedDialog.waitFor({ state: 'visible' })
  const expandedDialogBox = await expandedDialog.boundingBox()
  assert.ok(expandedDialogBox.width >= 374 && expandedDialogBox.height >= 811, 'expanded mobile player should fill the visual viewport')
  await mobilePlayer.getByRole('button', { name: '離開全螢幕', exact: true }).click()
  await expandedDialog.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: '關閉遊戲播放器' }).click()
  await page.locator('.nav-drawer-trigger').click()
  assert.equal(await page.locator('.nav-drawer-nav a').count(), 4)
  assert.equal(await page.locator('.nav-drawer').isVisible(), true)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.nav-drawer-layer').evaluate(element => element.classList.contains('is-open')), false, 'Escape should close the drawer')
  assert.equal(await page.locator('.nav-drawer-trigger').evaluate(element => element === document.activeElement), true, 'closing should restore focus to the menu button')
  await page.locator('.nav-drawer-trigger').click()
  if (process.env.SCREENSHOT_PATH) {
    await page.waitForTimeout(400)
    await page.screenshot({ path: process.env.SCREENSHOT_PATH, fullPage: true })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 812, height: 375 })
  await page.goto(`${testOrigin}/`)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'landscape layout should not overflow')
  assert.deepEqual(errors, [], 'uncaught browser errors')
  console.log(`PASS no-JS SEO content, mobile width, all ${games.length + pendingGames.length} game runtimes.`)
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)) }
