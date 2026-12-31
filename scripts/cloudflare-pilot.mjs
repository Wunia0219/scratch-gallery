import { spawnSync } from 'node:child_process'
import { appendFile, cp, mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import { legacyCatalog } from '../server/lib/catalog-runtime.mjs'
import { initialSiteState } from '../server/lib/activity-service.mjs'
import { halloweenShowcaseData, halloweenTeaserData } from '../server/lib/halloween-showcase.mjs'
import { PRODUCTION_ORIGIN } from '../server/lib/play-events.mjs'
import { PAGE_SIZE } from '../src/lib/galleryPages.js'
import { buildHeaders } from './site-policy.mjs'

const production = process.argv.includes('--production')
const name = production ? 'scratch-gallery' : 'scratch-gallery-pilot'
const origin = production ? PRODUCTION_ORIGIN : process.env.PILOT_ORIGIN || 'http://127.0.0.1:8787'
if (!production && origin !== 'http://127.0.0.1:8787' && !/^https:\/\/scratch-gallery-pilot\.[a-z0-9-]+\.workers\.dev$/.test(origin)) throw Error('測試主機不正確')
const databaseId = process.env[production ? 'GALLERY_D1_ID' : 'PILOT_D1_ID']
if (databaseId && !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(databaseId)) throw Error('D1 識別碼不正確')
if (origin.startsWith('https:') && !databaseId) throw Error('需要指定獨立 D1 資料庫')
const env = { ...process.env, GALLERY_TARGET: 'cloudflare', CONTEXT: production ? 'production' : 'deploy-preview',
  SITE_URL: origin.startsWith('https:') ? origin : '', BROWSER_TEST_PORT: '8787', NETLIFY: '', DEPLOY_URL: '', DEPLOY_PRIME_URL: '',
  CATALOG_DATA_MODE: 'legacy', ACTIVITY_DATA_MODE: 'legacy', CATALOG_LOCAL_ASSETS: 'false', PUBLISH_RELEASED_ONLY: 'true' }
const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'verify:build'], { env, stdio: 'inherit' })
if (result.status !== 0) throw result.error || Error('網站驗證失敗')

await mkdir('.packages', { recursive: true })
const dir = await mkdtemp('.packages/' + name + '-')
const out = dir + '/public'
await mkdir(out)
for (const path of ['assets', 'brand', 'games', 'students', 'teachers', 'works', 'events', 'index.html', '404.html', 'robots.txt', 'sitemap.xml']) {
  await cp('dist/' + path, out + '/' + path, { recursive: true })
}
const paths = [], redirects = []
// Only the seven approved videos may incur Worker invocations. Vite hashes change on rebuild.
const videoSizes = {}
const videoFile = /^\/assets\/(?:halloween-(?:graveyard-dog|monster-tap|pumpkin-ghosts|ricky|win)|IMG_3294|showcase-preview)-[\w-]+\.mp4$/i
let files = 0, bytes = 0, largest = 0
for (const item of await readdir(out, { recursive: true, withFileTypes: true })) {
  if (item.isDirectory()) continue
  const file = (item.parentPath + '/' + item.name).replaceAll('\\', '/')
  if (!item.isFile() || /\.(sb3|map|pem|env|key|toml|sql|zip)$/i.test(file)) throw Error('非公開檔案 ' + file)
  const data = await readFile(file)
  const publicPath = file.slice(out.length)
  if (videoFile.test(publicPath)) videoSizes[publicPath] = data.length
  files++
  bytes += data.length
  largest = Math.max(largest, data.length)
  if (item.name !== 'index.html' || file.startsWith(out + '/games/')) continue
  const path = file.slice(out.length, -10)
  paths.push(path)
  if (!production && (!data.includes('noindex, nofollow') || data.includes('rel="canonical"'))) throw Error('預覽收錄設定錯誤 ' + path)
  if (path !== '/') redirects.push(path.slice(0, -1) + ' ' + path + ' 301')
  redirects.push(path + 'index.html ' + path + ' 301')
}
if (files + 2 > 100000 || largest > 25 * 1024 ** 2 || redirects.length > 2000) throw Error('超過 Cloudflare 靜態檔限制')
const runtimes = (await readdir(out + '/games/_shared')).filter(file => /^runtime-[a-f0-9]{16}\.js$/.test(file))
const headers = buildHeaders(origin, production, ['/students/*', '/teachers/*', '/works/*', '/events/*'], origin, runtimes)
  .split('\n\n').filter(rule => !rule.startsWith('/admin/') && !rule.includes('*index.html') && !/^\/[^/]+\.json\n/.test(rule)).join('\n\n')
await writeFile(out + '/_headers', headers)
await writeFile(out + '/_redirects', redirects.join('\n') + '\n')
const catalog = legacyCatalog(env)
if (paths.length !== catalog.length + 2 + ['student','teacher'].reduce((sum, role) =>
  sum + Math.max(1, Math.ceil(catalog.filter(w => w.creatorType === role).length / PAGE_SIZE)), 0)) throw Error('作品或分頁數不符')
const videoPaths = Object.keys(videoSizes).sort()
if (videoPaths.length > 7) throw Error('影片路由數量超過核准範圍')
const payload = { origin, production, videoSizes, catalog, state: initialSiteState(), showcase: halloweenShowcaseData(catalog), teaser: halloweenTeaserData(catalog) }
await writeFile(dir + '/entry.mjs', "import { createWorker } from '../../cloudflare/worker.mjs'\nexport default createWorker(" + JSON.stringify(payload) + ")\n")
const config = { name, main: './entry.mjs', compatibility_date: '2026-10-01', compatibility_flags: ['nodejs_compat'],
  workers_dev: !production && Boolean(databaseId), preview_urls: false,
  ...(production ? { routes: [{ pattern: 'giraffegallery.com/*', zone_name: 'giraffegallery.com' }] } : {}),
  assets: { directory: './public', binding: 'ASSETS', html_handling: 'force-trailing-slash', not_found_handling: '404-page',
    run_worker_first: ['/api/*', '/.netlify/functions/*', ...videoPaths] },
  // Password verification is CPU-bound on the test site.
  limits: { cpu_ms: production ? 50 : 500 },
  d1_databases: [{ binding: 'DB', database_name: name, database_id: databaseId || 'local-only' }] }
await writeFile(dir + '/wrangler.json', JSON.stringify(config, null, 2))
if (process.env.GITHUB_OUTPUT) {
  await appendFile(process.env.GITHUB_OUTPUT, 'config=' + dir + '/wrangler.json\n')
}
console.log({ pages: paths.length, works: catalog.length, files, bytes, largest, origin, videoPaths })
console.log('Cloudflare config: ' + dir + '/wrangler.json')
