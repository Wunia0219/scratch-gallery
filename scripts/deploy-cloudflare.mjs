import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const repository = 'Wunia0219/scratch-gallery'
const worker = 'scratch-gallery'

export function validateSource(env, event) {
  if (env.GITHUB_REPOSITORY !== repository || env.GITHUB_EVENT_NAME !== 'push' ||
      env.GITHUB_REF !== 'refs/heads/main' || event.deleted !== false ||
      !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA) || env.GITHUB_SHA !== event.after) {
    throw Error('Only a main branch push can release this Worker')
  }
}

export function validateTarget(config) {
  const [db] = config.d1_databases
  // Pin the production binding independently of the environment secret.
  if (config.name !== worker || config.workers_dev !== false || config.preview_urls !== false ||
      config.assets.directory !== './public' || config.assets.binding !== 'ASSETS' ||
      config.d1_databases.length !== 1 || db.binding !== 'DB' || db.database_name !== worker ||
      createHash('sha256').update(db.database_id).digest('hex') !==
        '3732b3c6115b2e0c86bc712b64335bdf8466d7264e23ccb78d63932883533fe1') {
    throw Error('Unexpected production Worker, assets or D1 binding')
  }
}

export async function release(sha, mainHead, run, readOutput) {
  if (await mainHead() !== sha) throw Error('main changed before upload')
  const message = 'GitHub main ' + sha
  run('upload', '--message', message)
  const uploads = readOutput().trim().split('\n').map(line => JSON.parse(line))
    .filter(entry => entry.type === 'version-upload')
  const id = uploads[0]?.version_id
  if (uploads.length !== 1 || uploads[0].worker_name !== worker ||
      !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) {
    throw Error('Missing or ambiguous uploaded Worker version')
  }
  if (await mainHead() !== sha) throw Error('main changed during upload')
  run('deploy', id + '@100%', '--yes', '--message', message)
}

if (import.meta.main) {
  const env = process.env
  validateSource(env, JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')))
  if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID ||
      !/^\.packages\/scratch-gallery-[a-zA-Z0-9]{6}\/wrangler\.json$/.test(env.GALLERY_CONFIG)) {
    throw Error('Missing credentials or unexpected build path')
  }
  validateTarget(JSON.parse(readFileSync(env.GALLERY_CONFIG, 'utf8')))
  const output = resolve(env.RUNNER_TEMP, 'upload-' + env.GITHUB_RUN_ID + '-' + env.GITHUB_RUN_ATTEMPT + '.jsonl')
  const mainHead = async () => {
    const response = await fetch('https://api.github.com/repos/' + repository + '/git/ref/heads/main', {
      headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(15000)
    })
    if (!response.ok) throw Error('Unable to verify main (' + response.status + ')')
    return (await response.json()).object.sha
  }
  const run = (...args) => execFileSync(process.execPath, [
    '.github/wrangler/node_modules/wrangler/bin/wrangler.js', 'versions', ...args, '--config', env.GALLERY_CONFIG
  ], { stdio: 'inherit', env: { ...env, WRANGLER_OUTPUT_FILE_PATH: output } })
  await release(env.GITHUB_SHA, mainHead, run, () => readFileSync(output, 'utf8'))
}
