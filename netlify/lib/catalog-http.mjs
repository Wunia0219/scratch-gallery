import { ActivityError } from '../../src/lib/activitySchema.js'
import { jsonResponder } from './public-response.mjs'
export const catalogResponse = jsonResponder('catalog', 'query=role|page|cursor|q|className|device|view')
export function catalogFailure(error) {
  if (error instanceof ActivityError) return catalogResponse({ error: error.message }, error.status)
  console.error('Catalog service unavailable:', error?.code ?? error?.name)
  return catalogResponse({ error: '作品服務暫時無法取得，請稍後重試' }, 503)
}
