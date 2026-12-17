import { catalogMode, legacyCatalog, catalogServices, withStudentControls } from './catalog-runtime.mjs'
import { listPublishedWorks, readPublishedWork } from './work-service.mjs'
import { ActivityError } from '../../src/lib/activitySchema.js'
import { staticList } from '../../src/lib/staticCatalog.js'
export async function publicList(filters = {}) {
  const { q = '', className = '', device = 'all', cursor = '', page = 1 } = filters
  if (!Number.isSafeInteger(page) || page < 1 || page > 999999 || (page > 1 && (cursor || q || className || device !== 'all'))) throw new ActivityError('分頁條件不正確')
  if (catalogMode() === 'firebase') {
    const { store, manifest, environment } = await catalogServices()
    const result = await listPublishedWorks(store, manifest, environment, filters)
    return { ...result, items: result.items.map(withStudentControls) }
  }
  return staticList(legacyCatalog(), filters)
}
export async function publicDetail(id) {
  let game
  if (catalogMode() === 'firebase') {
    const { store, manifest, environment } = await catalogServices()
    game = await readPublishedWork(store, manifest, environment, id)
  } else game = legacyCatalog().find(work => work.id === id)
  if (!game) throw new ActivityError('作品不存在或已下架', 404)
  const list = await publicList({ role: game.creatorType, q: game.category })
  return { game: withStudentControls(game), related: list.items.filter(work => work.id !== id && work.category === game.category).slice(0, 3), revision: list.revision }
}
export async function publishedIds(leaderboard = false) {
  if (catalogMode() === 'legacy') return legacyCatalog().filter(game => !leaderboard || game.leaderboard?.type === 'word-alchemy-v1').map(game => game.id)
  const { store, manifest, environment } = await catalogServices()
  const ids = []
  for (const role of ['student', 'teacher']) {
    let cursor = ''
    do { const page = await listPublishedWorks(store, manifest, environment, { role, cursor }); ids.push(...page.items.filter(game => !leaderboard || game.leaderboard?.type === 'word-alchemy-v1').map(game => game.id)); cursor = page.cursor || '' } while (cursor)
  }
  return ids
}
export async function eligibleWork(id, leaderboard = false) {
  try {
    let game
    if (catalogMode() === 'legacy') game = legacyCatalog().find(work => work.id === id)
    else { const { store, manifest, environment } = await catalogServices(); game = await readPublishedWork(store, manifest, environment, id) }
    return Boolean(game && (!leaderboard || game.leaderboard?.type === 'word-alchemy-v1'))
  } catch (error) { if (error.status === 404) return false; throw error }
}
