import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { validateTarget } from './deploy-cloudflare.mjs'

const schema = readFileSync(new URL('./lib/production-backup-v1.sql', import.meta.url), 'utf8')
const hash = data => createHash('sha256').update(data).digest('hex')
// Keep all three tables and the independent row counts in one read transaction.
export const snapshotQuery = `SELECT 'counts' AS kind, json_array(
  (SELECT count(*) FROM plays), (SELECT count(*) FROM scores), (SELECT count(*) FROM totals)) AS payload
  UNION ALL SELECT 'plays', json_array(game,event,played_at) FROM plays
  UNION ALL SELECT 'scores', json_array(key,game,event,player,floor,score,achieved_at) FROM scores
  UNION ALL SELECT 'totals', json_array(game,count) FROM totals`

export function restoreTest(rows) {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(schema)
    const inserts = {
      plays: db.prepare('INSERT INTO plays(game,event,played_at) VALUES (?,?,?)'),
      scores: db.prepare('INSERT INTO scores(key,game,event,player,floor,score,achieved_at) VALUES (?,?,?,?,?,?,?)'),
    }
    // The count_play trigger rebuilds totals. Never replay stored totals on top.
    let counts
    const totals = new Map()
    for (const { kind, payload } of rows) {
      const data = JSON.parse(payload)
      if (!Array.isArray(data)) throw Error('Invalid row')
      if (kind === 'counts' && !counts) counts = data
      else if (kind === 'totals' && !totals.has(data[0])) totals.set(...data)
      else if (Object.hasOwn(inserts, kind)) inserts[kind].run(...data)
      else throw Error('Unexpected or duplicate entry')
    }
    const rebuilt = db.prepare('SELECT game,count FROM totals').all()
    const actual = ['plays','scores','totals'].map(table => db.prepare('SELECT count(*) AS n FROM ' + table).get().n)
    if (JSON.stringify(actual) !== JSON.stringify(counts) || totals.size !== rebuilt.length ||
        rebuilt.some(row => totals.get(row.game) !== row.count) ||
        db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('Restore mismatch')
    return { plays: actual[0], scores: actual[1], games: actual[2] }
  } finally { db.close() }
}

export function checkFile(folder) {
  const bytes = readFileSync(resolve(folder, 'snapshot.json'))
  if (hash(bytes) !== readFileSync(resolve(folder, 'sha256.txt'), 'utf8').trim()) throw Error('Checksum mismatch')
  const backup = JSON.parse(bytes)
  if (backup.format !== 1 || backup.schemaHash !== hash(schema) ||
      backup.schemaHash !== hash(readFileSync(resolve(folder, 'schema.sql')))) {
    throw Error('Use the matching schema revision')
  }
  return restoreTest(backup.rows)
}

function backup(config) {
  validateTarget(JSON.parse(readFileSync(config, 'utf8')))
  const output = execFileSync(process.execPath, ['.github/wrangler/node_modules/wrangler/bin/wrangler.js',
    'd1','execute','scratch-gallery','--remote','--config',config,'--json','--command',snapshotQuery], {
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
    maxBuffer: 64 * 1024 * 1024, timeout: 120000, encoding: 'utf8', windowsHide: true,
  })
  const result = JSON.parse(output)
  if (result.length !== 1 || !result[0].success) throw Error('D1 read failed')
  const rows = result[0].results
  restoreTest(rows)
  const created = new Date().toISOString()
  const bytes = JSON.stringify({ format: 1, created, schemaHash: hash(schema), rows })
  mkdirSync('.packages/d1-backups', { recursive: true, mode: 0o700 })
  const folder = mkdtempSync('.packages/d1-backups/' + created.replaceAll(':', '-') + '-')
  const opts = { flag: 'wx', mode: 0o600 }
  writeFileSync(resolve(folder, 'snapshot.json'), bytes, opts)
  writeFileSync(resolve(folder, 'schema.sql'), schema, opts)
  writeFileSync(resolve(folder, 'sha256.txt'), hash(bytes), opts)
  console.log(folder, checkFile(folder))
}

if (import.meta.main) {
  try {
    if (process.argv[2] === '--verify' && process.argv[3]) console.log(checkFile(process.argv[3]))
    else if (process.argv.length === 2 && process.env.GALLERY_CONFIG) backup(process.env.GALLERY_CONFIG)
    else throw Error('Set GALLERY_CONFIG or pass --verify <folder>')
  } catch {
    // Never print Wrangler output, which can include player data.
    console.error('D1 備份或還原驗證失敗。請檢查登入、正式設定、檔案雜湊及資料表版本。')
    process.exitCode = 1
  }
}
