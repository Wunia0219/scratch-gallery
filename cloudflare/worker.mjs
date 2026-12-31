import { createPlayCountHandler } from '../server/lib/play-count-handler.mjs'
import { createLeaderboardHandler, LEADERBOARD_TYPE } from '../server/lib/leaderboards.mjs'
import { PRODUCTION_ORIGIN } from '../server/lib/play-events.mjs'
import { ActivityError } from '../src/lib/activitySchema.js'
import { staticList } from '../src/lib/staticCatalog.js'
import { halloweenShowcase } from '../src/lib/halloweenShowcase.js'
import { galleryStore } from './storage.mjs'
import cave from './cave/worker.mjs'
import { caveGameId, caveOrigin, localOrigin } from '../src/cave/config.js'
import { serveVideo } from './video.mjs'

const json = (value, status = 200) => Response.json(value, { status, headers: {
  'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff',
} })

export function createWorker({ catalog, state, showcase, teaser, origin, production, videoSizes = {} }) {
  const ids = catalog.map(work => work.id)
  const ranked = catalog.filter(work => work.leaderboard?.type === LEADERBOARD_TYPE).map(work => work.id)
  return {
    async fetch(request, env) {
      const url = new URL(request.url), path = url.pathname
      if (Object.hasOwn(videoSizes, path) && ['GET', 'HEAD'].includes(request.method)) {
        return serveVideo(request, env.ASSETS, videoSizes[path])
      }
      if (path.startsWith('/api/cave/')) {
        if (production || ![caveOrigin, localOrigin].includes(origin) || !ids.includes(caveGameId)) {
          return json({ error: '找不到服務。' }, 404)
        }
        return cave.fetch(request, { CAVE_DB: env.DB, CAVE_ORIGIN: origin })
      }
      const api = path.replace(/^\/\.netlify\/functions\//, '/api/')
      if (api === '/api/play-counts' || api === '/api/word-alchemy-leaderboard') {
        if (request.method === 'POST') {
          if (url.origin !== origin || request.headers.get('Origin') !== origin ||
            production !== (origin === PRODUCTION_ORIGIN)) return json({ error: '來源不符' }, 403)
        }
        const getStore = () => galleryStore(env.DB)
        const handler = api === '/api/play-counts' ? createPlayCountHandler(getStore, ids, undefined, origin)
          : createLeaderboardHandler(getStore, ranked, undefined, undefined, origin)
        const response = await handler(request)
        response.headers.set('X-Robots-Tag', 'noindex, nofollow')
        return response
      }
      if (request.method !== 'GET') return json({ error: '不支援此操作' }, 405)
      if (path === '/api/site-config') return json({ ...state, serverTime: new Date().toISOString() })
      if (path === '/api/activities') return json({ activities: [state.featuredActivity].filter(Boolean) })
      if (path === '/api/admin/config') return json({ configured: false })
      if (path.startsWith('/api/voting/')) return json({ voting: null })
      if (path === halloweenShowcase.api) return json(url.searchParams.get('view') === 'teaser' ? teaser : showcase)
      if (path === '/api/works') {
        try {
          const params = url.searchParams
          return json(staticList(catalog, { role: params.get('role') || 'student', q: params.get('q') || '',
            className: params.get('className') || '', device: params.get('device') || 'all',
            cursor: params.get('cursor') || '', page: Number(params.get('page') ?? 1) }))
        } catch (error) {
          if (error instanceof ActivityError) return json({ error: error.message }, error.status)
          return json({ error: '暫時無法取得作品' }, 503)
        }
      }
      if (path.startsWith('/api/works/')) {
        const game = catalog.find(work => path === '/api/works/' + work.id)
        if (game) return json({ game, related: catalog.filter(work => work.id !== game.id &&
          work.creatorType === game.creatorType && work.category === game.category).slice(0, 3), revision: 1 })
      }
      if (path.startsWith('/api/') || path.startsWith('/.netlify/')) return json({ error: '找不到服務' }, 404)
      return env.ASSETS.fetch(request)
    },
  }
}
