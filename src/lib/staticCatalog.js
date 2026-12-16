import { ActivityError } from './activitySchema.js'
import { PAGE_SIZE } from './galleryPages.js'

export function staticList(catalog, { role = 'student', q = '', className = '', device = 'all', cursor = '', page = 1 } = {}) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 999999 || (page > 1 && (cursor || q || className || device !== 'all'))) throw new ActivityError('分頁條件不正確')
  if (!['student', 'teacher'].includes(role) || q.length > 120 || className.length > 100 || !['all', 'desktop', 'mobile'].includes(device) || (cursor && !/^\d{1,6}$/.test(cursor))) throw new ActivityError('搜尋條件不正確')
  const needle = q.trim().toLocaleLowerCase('zh-Hant')
  const matches = catalog.filter(work => work.creatorType === role && (!className || work.className === className) && (device === 'all' || work.devices.includes(device)) && (!needle || [work.title, work.description, work.category, work.student, work.className, ...work.tags].join(' ').toLocaleLowerCase('zh-Hant').includes(needle)))
  const offset = cursor ? Number(cursor) : (page - 1) * PAGE_SIZE
  if (page > 1 && offset >= matches.length) throw new ActivityError('作品分頁不存在', 404)
  const end = offset + PAGE_SIZE
  return { items: matches.slice(offset, end), cursor: end < matches.length ? String(end) : null, total: matches.length, classes: ['全部', ...new Set(catalog.filter(game => game.creatorType === 'student').map(game => game.className))], revision: 1, mode: 'legacy' }
}
