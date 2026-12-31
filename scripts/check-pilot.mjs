import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { legacyCatalog } from '../server/lib/catalog-runtime.mjs'
const config = process.argv[2]
const { origin } = new URL(process.env.PILOT_ORIGIN)
if (!/^https:\/\/scratch-gallery-pilot\.[a-z0-9-]+\.workers\.dev$/.test(origin)) throw Error('僅供 Cloudflare 測試站')
const out = dirname(config).replaceAll('\\', '/') + '/public'
const get = (path, options) => fetch(origin + path, { signal: AbortSignal.timeout(20000), ...options })
if (process.env.GITHUB_REF === 'refs/heads/DEV' && process.env.GITHUB_SHA) {
  const revision = await get('/dev-revision.json?sha=' + process.env.GITHUB_SHA, { cache: 'no-store' })
  assert.equal(revision.status, 200)
  assert.deepEqual(await revision.json(), { branch: 'DEV', sha: process.env.GITHUB_SHA })
}
const catalog = legacyCatalog({ GALLERY_TARGET: 'cloudflare', CONTEXT: 'deploy-preview', SITE_URL: origin })
const paths = []
const videos = JSON.parse(await readFile(config, 'utf8')).assets.run_worker_first.filter(p => /\.mp4$/i.test(p))
assert.ok(videos.length > 0 && videos.length <= 7)
for (const path of videos) {
  const data = await readFile(out + path)
  for (const [range, start, end] of [['0-1', 0, 1], ['500-627', 500, 627], ['-32', data.length - 32, data.length - 1],
    ['0-', 0, data.length - 1]]) {
    const res = await get(path, { headers: { Range: 'bytes=' + range } })
    assert.equal(res.status, 206, path)
    assert.equal(res.headers.get('accept-ranges'), 'bytes')
    assert.equal(res.headers.get('content-range'), 'bytes ' + start + '-' + end + '/' + data.length)
    assert.equal(Number(res.headers.get('content-length')), end - start + 1)
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(data.subarray(start, end + 1)), path)
  }
}
console.log('PASS', videos.length, 'MP4 assets with byte-accurate range responses')
for (const file of await readdir(out, { recursive: true })) {
  const path = file.replaceAll('\\', '/')
  if (!path.startsWith('games/') && path.endsWith('index.html')) paths.push('/' + path.slice(0, -10))
}
assert.ok(paths.includes('/students/') && paths.includes('/teachers/'))
for (const path of paths) {
  const res = await get(path)
  assert.equal(res.status, 200, path)
  assert.match(res.headers.get('x-robots-tag') || '', /noindex/)
  assert.match(res.headers.get('content-security-policy') || '', /frame-ancestors 'none'/)
  const html = await res.text()
  assert.match(html, /noindex, nofollow/)
  assert.doesNotMatch(html, /rel="canonical"|netlify\.app/)
  assert.equal(html.includes((await readFile(out + path + 'index.html', 'utf8')).match(/<title>.+?<\/title>/)[0]), true)
}
for (const work of catalog) {
  const game = await get(work.playUrl, { method: 'HEAD' })
  assert.equal(game.status, 200, work.id)
  assert.match(game.headers.get('content-security-policy') || '', /sandbox allow-scripts allow-pointer-lock/)
  assert.ok(game.headers.get('content-security-policy').includes(origin))
  assert.equal(game.headers.get('access-control-allow-origin'), '*')
  assert.match(game.headers.get('content-type'), /text\/html/)
}
const retired = '24871579-c8c8-48e1-a6da-474433f1c16e'
assert.ok(!catalog.some(work => work.id === retired))
for (const path of ['/works/' + retired + '/', '/games/' + retired + '/index.html',
  '/api/works/' + retired, '/api/word-alchemy-leaderboard', '/.netlify/functions/word-alchemy-leaderboard',
  '/works/missing/', '/admin/', '/games.json', '/game-assets.json', '/.env']) {
  assert.equal((await get(path)).status, 404, path)
}
assert.doesNotMatch(await (await get('/sitemap.xml')).text(), /<loc>/)
assert.equal((await get('/students', { redirect: 'manual' })).status, 301)
const page = await (await get('/api/works?role=student')).json()
assert.equal(page.items.length, Math.min(page.total, 9))
assert.equal((await get('/api/works?page=999999')).status, 404)
assert.equal((await get('/api/play-counts', { method: 'POST', headers: { origin: 'https://giraffegallery.com' } })).status, 403)
// Confirm the protected route exists without creating a player or persisting a save.
const probe = await get('/api/cave/save', {
  method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}',
})
assert.equal(probe.status, 401)
assert.equal(probe.headers.get('cache-control'), 'no-store')
const counts = await (await get('/api/play-counts')).json()
assert.equal(Object.keys(counts.counts).length, catalog.length)
console.log('PASS', paths.length, 'pages,', catalog.length, 'games, isolated D1, API, CSP/CORS, noindex, redirects and 404')
