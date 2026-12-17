import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { publicList, publicDetail } from '../../server/lib/public-catalog.mjs'
import { galleryCsp } from '../../scripts/site-policy.mjs'
import { halloweenShowcase, halloweenWorkIds } from '../../src/lib/halloweenShowcase.js'
import { galleryMetadata, galleryPath, galleryRoute } from '../../src/lib/galleryPages.js'
import { readHalloweenShowcase } from '../../server/lib/halloween-showcase.mjs'
let runtime
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const json = value => JSON.stringify(value).replaceAll('<', '\\u003c')
async function loadRuntime() {
  runtime ??= Promise.all([import(pathToFileURL(resolve('.netlify/server/catalog.mjs')).href), readFile(resolve('.netlify/server/catalog-template.json'), 'utf8').then(JSON.parse)])
  return runtime
}
export function createCatalogPageHandler(load = loadRuntime) { return async request => {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' } })
  const url = new URL(request.url)
  const requested = url.pathname.replace(/\/index\.html$/, '/')
  const path = requested.endsWith('/') || requested === '/sitemap.xml' ? requested : requested + '/'
  const [{ renderCatalog }, template] = await load()
  const { origin, indexable } = template
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate', 'Netlify-CDN-Cache-Control': 'public, durable, max-age=15', 'Netlify-Cache-Tag': 'catalog', 'Content-Security-Policy': galleryCsp, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()', ...(!indexable ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}) }
  headers['Cloudflare-CDN-Cache-Control'] = 'no-store'
  const isShowcase = path === halloweenShowcase.path
  let status = 200, data, props, kind, title, description, body, thumbnail
  try {
    if (path === '/sitemap.xml') {
      const paths = ['/', '/students/', '/teachers/']
      if (indexable) {
        let hasShowcase = false
        for (const role of ['student', 'teacher']) {
          let cursor = '', number = 1
          do {
            const page = await publicList({ role, cursor })
            if (role === 'student' && page.items.some(work => halloweenWorkIds.includes(work.id))) hasShowcase = true
            if (number > 1) paths.push(galleryPath(role, number))
            paths.push(...page.items.map(work => work.detailUrl))
            cursor = page.cursor || ''
            number++
          } while (cursor)
        }
        if (hasShowcase) paths.push(halloweenShowcase.path)
      }
      body = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${indexable ? paths.map(route => `<url><loc>${escape(origin + route)}</loc></url>`).join('') : ''}</urlset>`
      headers['Content-Type'] = 'application/xml; charset=utf-8'
    } else {
      const gallery = galleryRoute(path)
      if (gallery) {
        kind = 'gallery'
        props = gallery
        data = await publicList({ role: gallery.creatorType, page: gallery.page })
        const metadata = galleryMetadata(gallery.creatorType, gallery.page)
        title = metadata.title
        description = metadata.description
      } else if (isShowcase) {
        kind = 'halloween-showcase'
        title = `${halloweenShowcase.title}｜東勢長頸鹿`
        description = halloweenShowcase.description
        data = await readHalloweenShowcase()
        thumbnail = data.items.find(work => work.thumbnail)?.thumbnail
      } else {
        const id = path.match(/^\/works\/([^/]+)\/$/)?.[1]
        if (!id) throw Object.assign(new Error('作品不存在'), { status: 404 })
        kind = 'work'; props = { id }; data = await publicDetail(id)
        title = `${data.game.title}｜${data.game.student}的 Scratch 作品｜東勢長頸鹿`
        description = `${data.game.description} 探索${data.game.student}的 Scratch 創作，點選封面即可線上遊玩。`
      }
      // Redirect only known pages. Netlify normalizes trailing slashes in redirect rules.
      if (path !== requested) return new Response(null, { status: 301, headers: { Location: path + url.search, 'Cache-Control': 'public, max-age=300' } })
    }
  } catch (error) {
    status = error.status === 404 ? 404 : 503
    title = status === 404 ? '找不到這個作品｜Scratch 創作館' : '作品暫時無法載入｜Scratch 創作館'
    description = status === 404 ? '作品可能已移動或下架。' : '請稍後重新載入。'
    kind = isShowcase ? 'halloween-showcase' : 'work'; props = { id: path.split('/')[2] || '' }; data = { status }
    headers['Cache-Control'] = 'no-store'; headers['Netlify-CDN-Cache-Control'] = 'no-store'; headers['X-Robots-Tag'] = 'noindex, nofollow'
    if (status === 404 && /^\/(students|teachers)\/page\//.test(path)) {
      const root = path.startsWith('/teachers/') ? '/teachers/' : '/students/'
      body = `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>找不到作品分頁｜Scratch 創作館</title><main><h1>找不到作品分頁</h1><a href="${root}">返回作品庫第一頁</a></main></html>`
    }
    if (path === '/sitemap.xml') { headers['Content-Type'] = 'application/xml; charset=utf-8'; body = '<error>作品服務暫時無法取得</error>' }
  }
  if (body === undefined) {
    let rendered = await renderCatalog(kind, props, data)
    for (const asset of Object.values(template.assets)) if (asset.src?.startsWith('src/')) rendered = rendered.replaceAll(`/${asset.src}`, `/${asset.file}`)
    const canonical = origin + path, image = origin + (thumbnail || data?.game?.thumbnail || '/brand/dongshi-giraffe-logo.webp')
    const pageIndexable = status === 200 && indexable && (!isShowcase || data.items.length > 0)
    if (!pageIndexable) headers['X-Robots-Tag'] = 'noindex, nofollow'
    const metadata = `<meta name="robots" content="${pageIndexable ? 'index, follow' : 'noindex, nofollow'}">${pageIndexable ? `<link rel="canonical" href="${escape(canonical)}">` : ''}<meta property="og:type" content="website"><meta property="og:locale" content="zh_TW"><meta property="og:site_name" content="東勢長頸鹿 Scratch 創作館"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${escape(canonical)}"><meta property="og:image" content="${escape(image)}"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escape(title)}"><meta name="twitter:description" content="${escape(description)}"><meta name="twitter:image" content="${escape(image)}">`
    body = template.html.replace(/<title>.*?<\/title>/s, () => `<title>${escape(title)}</title>`).replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${escape(description)}">`).replace('</head>', `${metadata}</head>`).replace('<div id="app"></div>', () => `<div id="app">${rendered}</div>`).replace('</body>', () => `<script type="application/json" id="catalog-state">${json(data)}</script></body>`)
  }
  return new Response(request.method === 'HEAD' ? null : body, { status, headers })
} }
export default createCatalogPageHandler()
export const config = {
  preferStatic: true,
  path: ['/students/', '/students/index.html', '/students/page/*', '/teachers/', '/teachers/index.html', '/teachers/page/*', '/works/*', '/sitemap.xml', '/events/halloween-showcase/', '/events/halloween-showcase/index.html'],
}
