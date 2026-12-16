import { readFile, readdir, writeFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { PLAY_EVENT_STORE, isValidPlayEvent } from '../netlify/lib/play-events.mjs'
import { LEADERBOARD_STORE, leaderboardKey, validateLeaderboardEvent, rankLeaderboard } from '../netlify/lib/leaderboards.mjs'
import { insertPlay, saveScore, scoreValues } from '../cloudflare/storage.mjs'

// Local rehearsal only. Neither the original events nor this SQL belong in a public build.
const dir = process.argv[2]?.replaceAll('\\', '/')
if (!/^\.packages\/gallery-backup-[0-9a-f]{32}$/.test(dir)) throw Error('請指定 .packages 下的原始備份')
const db = new DatabaseSync(':memory:')
db.exec(await readFile('cloudflare/schema.sql', 'utf8'))
const statements = [], counts = new Map(), scores = new Map()
const sqlValue = value => typeof value === 'number' ? String(value) : "'" + value.replaceAll("'", "''") + "'"
function add(query, values) {
  let i = 0
  statements.push(query.replaceAll('?', () => sqlValue(values[i++])) + ';')
}
for (const store of [PLAY_EVENT_STORE, LEADERBOARD_STORE]) {
  const names = (await readdir(dir + '/' + store)).sort()
  for (const name of names) {
    const key = name.replace('_', '/')
    const [gameId, eventId] = key.split('/')
    const raw = await readFile(dir + '/' + store + '/' + name, 'utf8')
    if (store === PLAY_EVENT_STORE) {
      assert.ok(isValidPlayEvent({ gameId, eventId }) && key === gameId + '/' + eventId)
      assert.ok(new Date(raw).toISOString() === raw)
      add(insertPlay, [gameId, eventId, raw])
      counts.set(gameId, (counts.get(gameId) ?? 0) + 1)
    } else {
      const data = JSON.parse(raw)
      const event = validateLeaderboardEvent(data, new Set([gameId]))
      assert.ok(event && leaderboardKey(gameId, event.player) === key)
      assert.ok(new Date(data.achievedAt).toISOString() === data.achievedAt)
      add(saveScore, scoreValues(key, { ...event, achievedAt: data.achievedAt }))
      if (!scores.has(gameId)) scores.set(gameId, [])
      scores.get(gameId).push(data)
    }
  }
}
const sql = statements.join('\n') + '\n'
db.exec(sql)
db.exec(sql)
const plays = db.prepare('SELECT count(*) AS n FROM plays').get().n
const entries = db.prepare('SELECT count(*) AS n FROM scores').get().n
assert.equal(plays + entries, statements.length)
for (const [game, count] of counts) assert.equal(db.prepare('SELECT count FROM totals WHERE game=?').get(game).count, count)
for (const [game, records] of scores) {
  const results = db.prepare('SELECT player, floor, score, achieved_at AS achievedAt FROM scores WHERE game=? ORDER BY floor DESC, score DESC, achieved_at, key LIMIT 5').all(game)
  assert.ok(JSON.stringify(rankLeaderboard(results)) === JSON.stringify(rankLeaderboard(records)))
}
await writeFile(dir + '/import.sql', sql)
const sha256 = createHash('sha256').update(sql).digest('hex')
await writeFile(dir + '/summary.json', JSON.stringify({ plays, entries, sha256, counts: Object.fromEntries(counts) }))
console.log({ plays, entries, games: counts.size, leaderboards: scores.size, replayVerified: true, sha256 })
