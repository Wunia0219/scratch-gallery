import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { createCatalogPageHandler } from '../netlify/functions/catalog-pages.mjs'
import api from '../netlify/functions/works.mjs'
import { legacyCatalog } from '../server/lib/catalog-runtime.mjs'
import { renderCatalog } from '../.netlify/server/catalog.mjs'
import { halloweenShowcase } from '../src/lib/halloweenShowcase.js'
import { halloweenShowcaseData } from '../server/lib/halloween-showcase.mjs'
import { galleryPath, PAGE_SIZE } from '../src/lib/galleryPages.js'
const previous = { CATALOG_DATA_MODE: process.env.CATALOG_DATA_MODE, SITE_URL: process.env.SITE_URL, CONTEXT: process.env.CONTEXT }
const template = JSON.parse(await readFile('.netlify/server/catalog-template.json', 'utf8'))
const handler = createCatalogPageHandler(async () => [{ renderCatalog }, { ...template, origin: 'https://giraffegallery.com', indexable: true }])
try {
  process.env.CATALOG_DATA_MODE = 'legacy'; process.env.SITE_URL = 'https://giraffegallery.com'; delete process.env.CONTEXT
  const game = legacyCatalog()[0]
  const response = await handler(new Request(`https://giraffegallery.com${game.detailUrl}`)), html = await response.text()
  assert.equal(response.status, 200); assert.match(html, /id="catalog-state"/)
  assert.ok(html.includes(game.title)); assert.ok(html.includes(`rel="canonical" href="https://giraffegallery.com${game.detailUrl}"`))
  assert.doesNotMatch(html, /(?:src|href)="\/src\//)
  const list = await api(new Request('https://giraffegallery.com/api/works?role=student'))
  assert.equal((await list.json()).items.length, Math.min(9, legacyCatalog().filter(game => game.creatorType === 'student').length))
  const unknown = await handler(new Request('https://giraffegallery.com/works/123e4567-e89b-42d3-a456-426614174fff/'))
  assert.equal(unknown.status, 404); assert.equal(unknown.headers.get('cache-control'), 'no-store'); assert.doesNotMatch(await unknown.text(), /萬聖節魔法|id="site-state"/)
  assert.equal((await handler(new Request('https://giraffegallery.com/works/invalid/extra/'))).status, 404)
  const sitemap = await (await handler(new Request('https://giraffegallery.com/sitemap.xml'))).text()
  const showcase = halloweenShowcaseData(legacyCatalog())
  const showcasePage = await handler(new Request('https://giraffegallery.com' + halloweenShowcase.path))
  assert.equal(showcasePage.status, 200)
  const showcaseHtml = await showcasePage.text()
  assert.ok(showcaseHtml.includes(halloweenShowcase.title))
  assert.equal(showcaseHtml.includes('rel="canonical"'), showcase.items.length > 0)
  const origin = 'https://giraffegallery.com'
  const request = (path, method = 'GET') => handler(new Request(origin + path, { method }))
  const paths = new Set(['/', ...legacyCatalog().map(work => work.detailUrl)])
  if (showcase.items.length) paths.add(halloweenShowcase.path)
  for (const role of ['student', 'teacher']) {
    const works = legacyCatalog().filter(work => work.creatorType === role)
    const count = Math.max(1, Math.ceil(works.length / PAGE_SIZE))
    for (let page = 1; page <= count; page++) {
      const path = galleryPath(role, page)
      paths.add(path)
      const response = await request(path)
      assert.equal(response.status, 200)
      const html = await response.text()
      assert.ok(html.includes(`rel="canonical" href="${origin}${path}"`))
      const links = [...html.matchAll(/href="(\/works\/[^"]+)"/g)].map(match => match[1])
      const expected = works.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
      assert.deepEqual(links, expected.map(work => work.detailUrl))
      if (page > 1) assert.ok(html.includes(`href="${galleryPath(role, page - 1)}"`))
      assert.equal(html.includes(`href="${galleryPath(role, page + 1)}"`), page < count)
      const json = await (await api(new Request(`${origin}/api/works?role=${role}&page=${page}`))).json()
      assert.deepEqual(json.items.map(work => work.detailUrl), links)
    }
    assert.equal((await request(galleryPath(role, count + 1))).status, 404)
  }
  assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]).sort(), [...paths].map(p => origin + p).sort())
  for (const path of [...paths].filter(path => path !== '/')) {
    const redirect = await request(path.slice(0, -1) + '?from=test', 'HEAD')
    assert.equal(redirect.status, 301, path)
    assert.equal(redirect.headers.get('location'), path + '?from=test')
  }
  for (const path of ['/students/page/1/', '/students/page/0', '/students/page/01/', '/teachers/page/999999', '/works/invalid', '/works/123e4567-e89b-42d3-a456-426614174fff']) {
    const missing = await request(path)
    assert.equal(missing.status, 404, path)
    assert.equal(missing.headers.get('location'), null)
    assert.match(missing.headers.get('x-robots-tag'), /noindex/)
  }
  for (const query of ['page=-1', 'page=1.5', 'page=2&q=test', 'page=2&cursor=9']) {
    assert.equal((await api(new Request(origin + '/api/works?' + query))).status, 400)
  }
  assert.doesNotMatch(sitemap, /\/games\//)
  const escaped = await renderCatalog('work', { id: game.id }, { game: { ...game, title: '</script><script>alert(1)</script>' }, related: [] })
  assert.match(escaped, /&lt;\/script&gt;/); assert.doesNotMatch(escaped, /<script>alert/)
  process.env.CATALOG_DATA_MODE = 'invalid'
  const failed = await handler(new Request('https://giraffegallery.com/students/'))
  assert.equal(failed.status, 503); assert.equal(failed.headers.get('cache-control'), 'no-store'); assert.match(await failed.text(), /作品暫時無法載入/)
  const config = await readFile('scripts/fixtures/netlify-bundles.toml', 'utf8')
  assert.match(config, /\[functions\.catalog-pages\][\s\S]*?\.netlify\/catalog\/\*\*/)
  assert.equal((await readdir('.netlify/server')).includes('games'), false)
  console.log('PASS catalog server HTML, metadata, sitemap, 9-item API, escaped content, real 404/503 and runtime files.')
} finally { for (const [key, value] of Object.entries(previous)) value === undefined ? delete process.env[key] : process.env[key] = value }
