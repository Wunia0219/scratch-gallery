import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { caveGameId } from '../src/cave/config.js'
import { createWorker } from '../cloudflare/worker.mjs'
import { legacyCatalog } from '../server/lib/catalog-runtime.mjs'
import { initialSiteState } from '../server/lib/activity-service.mjs'
import { jsonResponder } from '../server/lib/public-response.mjs'
import { validateSource, validateTarget, release } from './deploy-cloudflare.mjs'
import { validateDevSource, validateDevTarget, publishDev, devOrigin } from './deploy-dev.mjs'
import { snapshotQuery, restoreTest } from './d1-backup.mjs'

test('DEV only accepts an exact branch push and rejects production or extra bindings', () => {
  const env = { GITHUB_REPOSITORY: 'Wunia0219/scratch-gallery', GITHUB_REF: 'refs/heads/DEV',
    GITHUB_EVENT_NAME: 'push', GITHUB_SHA: '1'.repeat(40) }
  const event = { ref: env.GITHUB_REF, deleted: false, after: env.GITHUB_SHA }
  validateDevSource(env, event)
  assert.throws(() => validateSource(env, event))
  for (const change of [{ GITHUB_REF: 'refs/heads/main' }, { GITHUB_REF: 'refs/heads/dev' },
    { GITHUB_REF: 'refs/tags/DEV' }, { GITHUB_REPOSITORY: 'fork/scratch-gallery' },
    { GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_EVENT_NAME: 'workflow_dispatch' }]) {
    assert.throws(() => validateDevSource({ ...env, ...change }, event))
  }
  for (const change of [{ deleted: true }, { after: '2'.repeat(40) }, { ref: 'refs/heads/main' }]) {
    assert.throws(() => validateDevSource(env, { ...event, ...change }))
  }
  const worker = 'scratch-gallery-pilot'
  const db = { binding: 'DB', database_name: worker, database_id: randomUUID() }
  const cfg = { name: worker, main: './entry.mjs', workers_dev: true, preview_urls: false,
    assets: { directory: './public', binding: 'ASSETS' }, d1_databases: [db] }
  for (const change of [{}, { name: 'scratch-gallery' }, { routes: ['giraffegallery.com/*'] },
    { d1_databases: [db, db] }, { d1_databases: [{ ...db, database_name: 'scratch-gallery' }] }]) {
    assert.throws(() => validateDevTarget({ ...cfg, ...change }, devOrigin))
  }
})

test('DEV never activates stale revisions or an upload to the production Worker', async () => {
  const id = randomUUID()
  const row = { type: 'version-upload', worker_name: 'scratch-gallery-pilot', version_id: id }
  const calls = [], deploy = version => calls.push(version)
  const head = () => 'new'
  await assert.rejects(publishDev('old', head, () => [row], deploy), /before upload/)
  const changes = ['new', 'newer']
  await assert.rejects(publishDev('new', () => changes.shift(), () => [row], deploy), /during upload/)
  for (const result of [[], [row, row], [{ ...row, worker_name: 'scratch-gallery' }]]) {
    await assert.rejects(publishDev('new', head, () => result, deploy), /ambiguous/)
  }
  assert.deepEqual(calls, [])
  await publishDev('new', head, () => [row], deploy)
  assert.deepEqual(calls, [id])
})

test('only main pushes from the original repository may release', () => {
  const env = { GITHUB_REPOSITORY: 'Wunia0219/scratch-gallery', GITHUB_REF: 'refs/heads/main',
    GITHUB_EVENT_NAME: 'push', GITHUB_SHA: 'a'.repeat(40) }
  const event = { deleted: false, after: env.GITHUB_SHA }
  validateSource(env, event)
  for (const change of [{ GITHUB_REF: 'refs/heads/other' }, { GITHUB_REF: 'refs/tags/main' },
    { GITHUB_REPOSITORY: 'fork/scratch-gallery' }, { GITHUB_SHA: 'b'.repeat(40) },
    ...['workflow_dispatch', 'pull_request', 'schedule'].map(GITHUB_EVENT_NAME => ({ GITHUB_EVENT_NAME }))]) {
    assert.throws(() => validateSource({ ...env, ...change }, event))
  }
  assert.throws(() => validateSource(env, { ...event, deleted: true }))
  assert.throws(() => validateTarget({ name: 'scratch-gallery-pilot', d1_databases: [] }))
})

test('stale runs and ambiguous uploads cannot switch live traffic', async () => {
  const calls = [], run = (...args) => calls.push(args)
  const id = randomUUID()
  const output = JSON.stringify({ type: 'version-upload', worker_name: 'scratch-gallery', version_id: id })
  await assert.rejects(release('old', () => 'new', run, () => output), /before upload/)
  assert.equal(calls.length, 0)
  const heads = ['old', 'new']
  await assert.rejects(release('old', () => heads.shift(), run, () => output), /during upload/)
  await assert.rejects(release('new', () => 'new', run, () => output + '\n' + output), /ambiguous/)
  assert.ok(calls.every(([command]) => command === 'upload'))
  await release('new', () => 'new', run, () => output)
  assert.deepEqual(calls.at(-1).slice(0, 2), ['deploy', id + '@100%'])
})

const db = new DatabaseSync(':memory:')
db.exec(readFileSync('cloudflare/schema.sql', 'utf8'))
const DB = {
  prepare(sql) {
    const stmt = db.prepare(sql)
    let params = []
    return {
      bind(...values) { params = values; return this },
      all() { return { results: stmt.all(...params) } },
      first() { return stmt.get(...params) },
      run() { return stmt.run(...params) },
    }
  },
  batch(queries) { return queries.map(query => query.all()) },
}
const catalog = legacyCatalog(), origin = 'https://scratch-gallery-pilot.test.workers.dev'
test('只有核准的 MP4 會切片，支援播放、拖曳、條件請求與邊界', async () => {
  const path = '/assets/test.MP4'
  const video = createWorker({ catalog, origin, videoSizes: { [path]: 10 } })
  const ASSETS = { async fetch(req) {
    assert.equal(req.headers.has('range'), false)
    const body = new ReadableStream({
      start(controller) {
        for (const chunk of ['012', '3456', '789']) controller.enqueue(new TextEncoder().encode(chunk))
        controller.close()
      },
    })
    return new Response(req.method === 'HEAD' ? null : body, { headers: { 'Content-Type': 'video/mp4', ETag: '"v1"' } })
  } }
  const get = (range, extra = {}, method = 'GET') => video.fetch(new Request(origin + path,
    { headers: { ...(range ? { range } : {}), ...extra }, method }), { ASSETS })
  for (const [range, bytes, expected] of [['0-1', '01', '0-1'], ['2-7', '234567', '2-7'],
    ['7-', '789', '7-9'], ['-2', '89', '8-9'], ['8-90', '89', '8-9'], ['-20', '0123456789', '0-9'],
    ['0-', '0123456789', '0-9']]) {
    const res = await get('bytes=' + range, { 'If-Range': '"v1"' })
    assert.equal(res.status, 206)
    assert.equal(res.headers.get('content-range'), 'bytes ' + expected + '/10')
    assert.equal(res.headers.get('content-length'), String(bytes.length))
    assert.equal(await res.text(), bytes)
  }
  for (const range of ['10-', '-0', '6-3']) {
    const res = await get('bytes=' + range)
    assert.equal(res.status, 416)
    assert.equal(res.headers.get('content-range'), 'bytes */10')
  }
  for (const range of ['', 'bytes=-', 'bytes=1-2,4-5', 'garbage']) {
    assert.equal(await (await get(range)).text(), '0123456789')
  }
  assert.equal((await get('bytes=0-1', { 'If-Range': '"stale"' })).status, 200)
  assert.equal((await get('bytes=0-1', {}, 'HEAD')).headers.get('accept-ranges'), 'bytes')
  const other = await video.fetch(new Request(origin + '/assets/other.mp4'), { ASSETS })
  assert.equal(other.headers.get('accept-ranges'), null)
})
test('岩窟只在 DEV 開放，獨立登入可續玩，舊進度和登出後的請求不能覆蓋存檔', async () => {
  const preview = legacyCatalog({ GALLERY_TARGET: 'cloudflare', CONTEXT: 'deploy-preview', SITE_URL: devOrigin })
  assert.equal(preview.find(w => w.id === caveGameId)?.creatorType, 'teacher')
  assert.ok(!legacyCatalog({ CONTEXT: 'production' }).some(w => w.id === caveGameId))
  const site = createWorker({ catalog: preview, origin: devOrigin, production: false })
  const request = (op, data, token, from = devOrigin) => new Request(devOrigin + '/api/cave/' + op, {
    method: 'POST', body: JSON.stringify(data), headers: {
      origin: from, 'content-type': 'application/json', authorization: 'Bearer ' + token,
    },
  })
  const post = (...args) => site.fetch(request(...args), { DB })
  const prod = createWorker({ catalog: preview, origin: 'https://giraffegallery.com', production: true })
  assert.equal((await prod.fetch(request('login', {}), { DB })).status, 404)
  assert.equal((await post('register', {}, '', 'null')).status, 403)
  db.exec(readFileSync('cloudflare/cave/schema.sql', 'utf8'))
  const credentials = { name: '測試旅人', password: randomUUID() }
  const a = await (await post('register', credentials)).json()
  assert.ok(a.token)
  assert.equal(a.data, null)
  assert.equal((await post('login', { ...credentials, password: randomUUID() })).status, 401)
  const b = await (await post('login', credentials)).json()
  assert.notEqual(a.token, b.token)
  const data = { version: 21, scores: [12, 3, 0, 0, 0], run: null }
  assert.equal((await post('save', { data: { ...data, run: {} }, revision: 0 }, a.token)).status, 400)
  assert.equal((await post('save', { data, revision: 0 }, a.token)).status, 200)
  assert.equal((await post('save', { data, revision: 0 }, b.token)).status, 409)
  const c = await (await post('login', credentials)).json()
  assert.equal(c.revision, 1)
  assert.deepEqual(c.data, data)
  assert.equal((await post('logout', {}, c.token)).status, 200)
  assert.equal((await post('save', { data, revision: 1 }, c.token)).status, 401)
})

const worker = createWorker({ catalog, origin, production: false, state: initialSiteState() })
const call = (path, data, from = origin) => worker.fetch(new Request(origin + '/api/' + path, data ? {
  method: 'POST', body: JSON.stringify(data), headers: { origin: from, 'content-type': 'application/json' },
} : {}), { DB })

test('已上架作品、搜尋、分頁、測試站不提供正式管理介面', async () => {
  const student = catalog.filter(w => w.creatorType === 'student')
  const page = await (await call('works?role=student')).json()
  assert.deepEqual(page.items.map(w => w.id), student.slice(0, 9).map(w => w.id))
  if (page.cursor) assert.equal((await (await call('works?cursor=' + page.cursor)).json()).items[0].id, student[9].id)
  assert.equal((await call('works?page=999999')).status, 404)
  assert.equal((await call('works?page=2&q=test')).status, 400)
  assert.equal((await call('works/unknown')).status, 404)
  assert.equal((await (await call('admin/config')).json()).configured, false)
  assert.equal((await call('admin/activity-save', {})).status, 405)
})
test('隔離測試站、拒絕跨站寫入、事件去重、讀取彙總', async () => {
  const data = { gameId: catalog[0].id, eventId: randomUUID() }
  assert.equal((await call('play-counts', data, 'https://giraffegallery.com')).status, 403)
  assert.equal((await call('play-counts', { ...data, gameId: randomUUID() })).status, 400)
  for (const id of [data.eventId, data.eventId, randomUUID()]) {
    const res = await call('play-counts', { ...data, eventId: id })
    assert.equal(res.status, 201)
  }
  const res = await call('play-counts')
  assert.equal((await res.json()).counts[data.gameId], 2)
  assert.equal(res.headers.get('cache-control'), 'no-store')
})
test('移除的作品與排行 API 不可讀寫', async () => {
  const removed = '24871579-c8c8-48e1-a6da-474433f1c16e'
  assert.equal((await call('works/' + removed)).status, 404)
  assert.equal((await call('play-counts', { gameId: removed, eventId: randomUUID() })).status, 400)
  for (const prefix of ['/api/', '/.netlify/functions/']) {
    const url = origin + prefix + 'word-alchemy-leaderboard'
    for (const method of ['GET', 'POST']) {
      assert.equal((await worker.fetch(new Request(url, { method }), { DB })).status, method === 'GET' ? 404 : 405)
    }
  }
})
test('敏感或錯誤回應不進 CDN，公開查詢才可短暫快取', () => {
  const reply = jsonResponder('catalog', 'query=role|page|cursor')
  for (const response of [reply({}), reply({}, 503, true)]) {
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.ok(!response.headers.has('Netlify-CDN-Cache-Control'))
  }
  assert.match(reply({}, 200, true).headers.get('Netlify-Vary'), /page/)
})

test('30 個模擬裝置同時查詢與重送，遊玩數不重複，快照能離線還原', async () => {
  const gameId = catalog[0].id
  const count = async () => (await (await call('play-counts')).json()).counts[gameId]
  const before = await count()
  await Promise.all(Array.from({ length: 30 }, async () => {
    const event = { gameId, eventId: randomUUID() }
    const replies = await Promise.all([call('works?role=student'), call('play-counts', event), call('play-counts', event)])
    assert.deepEqual(replies.map(r => r.status), [200, 201, 201])
  }))
  assert.equal(await count(), before + 30)
  // The separate production snapshot format still includes the legacy scores table.
  db.exec(readFileSync('scripts/lib/production-backup-v1.sql', 'utf8'))
  const rows = db.prepare(snapshotQuery).all()
  const counts = restoreTest(rows)
  assert.equal(counts.plays, db.prepare('SELECT count(*) AS n FROM plays').get().n)
  assert.equal(counts.scores, db.prepare('SELECT count(*) AS n FROM scores').get().n)
  assert.throws(() => restoreTest(rows.slice(1)))
  assert.throws(() => restoreTest(rows.slice(0, -1)))
  assert.throws(() => restoreTest([...rows, rows[1]]))
  assert.throws(() => restoreTest(rows.map(r => r.kind === 'totals' ? { ...r, payload: '["unknown",0]' } : r)))
})
