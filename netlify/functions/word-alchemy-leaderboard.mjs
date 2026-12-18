import { getStore } from '@netlify/blobs'
import { eligibleWork } from '../../server/lib/public-catalog.mjs'
import { createLeaderboardHandler } from '../../server/lib/leaderboards.mjs'

export default createLeaderboardHandler(getStore, [], undefined, id => eligibleWork(id, true))
