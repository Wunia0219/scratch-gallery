import { getStore } from '@netlify/blobs'
import { publishedIds, eligibleWork } from '../../server/lib/public-catalog.mjs'
import { createPlayCountHandler } from '../../server/lib/play-count-handler.mjs'

export default createPlayCountHandler(getStore, publishedIds, eligibleWork)
