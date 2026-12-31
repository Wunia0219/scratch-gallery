import { readFile, readdir, writeFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { PLAY_EVENT_STORE, isValidPlayEvent } from '../server/lib/play-events.mjs'
import { insertPlay } from '../cloudflare/storage.mjs'

// Local rehearsal only. Neither the original events nor this SQL belong in a public build.
const dir = process.argv[2]?.replaceAll('\\', '/')
if (!/^\.packages\/gallery-backup-[0-9a-f]{32}$/.test(dir)) throw Error('請指定 .packages 下的原始備份')
const db = new DatabaseSync(':memory:')
db.exec(await readFile('cloudflare/schema.sql', 'utf8'))
const statements = [], counts = new Map()
const sqlValue = value => typeof value === 'number' ? String(value) : "'" + value.replaceAll("'", "''") + "'"
function add(query, values) {
  let i = 0
  statements.push(query.replaceAll('?', () => sqlValue(values[i++])) + ';')
}
const names = (await readdir(dir + '/' + PLAY_EVENT_STORE)).sort()
for (const name of names) {
  const key = name.replace('_', '/')
  const [gameId, eventId] = key.split('/')
  const raw = await readFile(dir + '/' + PLAY_EVENT_STORE + '/' + name, 'utf8')
  assert.ok(isValidPlayEvent({ gameId, eventId }) && key === gameId + '/' + eventId)
  assert.ok(new Date(raw).toISOString() === raw)
  add(insertPlay, [gameId, eventId, raw])
  counts.set(gameId, (counts.get(gameId) ?? 0) + 1)
}
const sql = statements.join('\n') + '\n'
db.exec(sql)
db.exec(sql)
const plays = db.prepare('SELECT count(*) AS n FROM plays').get().n
assert.equal(plays, statements.length)
for (const [game, count] of counts) assert.equal(db.prepare('SELECT count FROM totals WHERE game=?').get(game).count, count)
await writeFile(dir + '/import.sql', sql)
const sha256 = createHash('sha256').update(sql).digest('hex')
await writeFile(dir + '/summary.json', JSON.stringify({ plays, sha256, counts: Object.fromEntries(counts) }))
console.log({ plays, games: counts.size, replayVerified: true, sha256 })
