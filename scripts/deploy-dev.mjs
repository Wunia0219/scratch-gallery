import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const repository = 'Wunia0219/scratch-gallery'
const worker = 'scratch-gallery-pilot'
export const devOrigin = 'https://scratch-gallery-pilot.nini900219.workers.dev'
const branch = 'refs/heads/DEV'
const devDatabase = '7982073d9ad108ac6f7c94978287ff01df28ad02fad6ce3be96d6823b19b5f95'

export function validateDevSource(env, event) {
  if (env.GITHUB_REPOSITORY !== repository || env.GITHUB_EVENT_NAME !== 'push' ||
      env.GITHUB_REF !== branch || event.ref !== branch || event.deleted !== false ||
      !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA) || env.GITHUB_SHA !== event.after) {
    throw Error('Expected a DEV push from the original repository')
  }
}

export function validateDevTarget(config, origin) {
  const [db] = config.d1_databases || []
  const keys = ['name', 'main', 'compatibility_date', 'compatibility_flags', 'workers_dev',
    'preview_urls', 'assets', 'limits', 'd1_databases']
  if (origin !== devOrigin || config.name !== worker || config.workers_dev !== true ||
      config.preview_urls !== false || config.main !== './entry.mjs' ||
      Object.keys(config).some(key => !keys.includes(key)) ||
      config.assets?.directory !== './public' || config.assets.binding !== 'ASSETS' ||
      config.d1_databases?.length !== 1 || db.binding !== 'DB' || db.database_name !== worker ||
      Object.keys(db).some(key => !['binding', 'database_name', 'database_id'].includes(key)) ||
      createHash('sha256').update(db.database_id).digest('hex') !== devDatabase) {
    throw Error('Unexpected DEV site, route, Worker, assets or D1 binding')
  }
}

export async function publishDev(sha, head, upload, deploy) {
  if (await head() !== sha) throw Error('DEV changed before upload')
  const uploads = (await upload()).filter(row => row.type === 'version-upload')
  const id = uploads[0]?.version_id
  if (uploads.length !== 1 || uploads[0].worker_name !== worker ||
      !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) {
    throw Error('Missing or ambiguous DEV version')
  }
  if (await head() !== sha) throw Error('DEV changed during upload')
  await deploy(id)
}

if (import.meta.main) {
  const env = process.env
  validateDevSource(env, JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')))
  // Do not rely on the shared runner's anonymous GitHub API quota.
  const { GITHUB_TOKEN: githubToken, ...uploadEnv } = env
  if (!githubToken) throw Error('Missing read-only GitHub token')
  if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) {
    throw Error('Configure the pilot Worker credentials in cloudflare-dev')
  }
  if (!/^\.packages\/scratch-gallery-pilot-[a-zA-Z0-9]{6}\/wrangler\.json$/.test(env.GALLERY_CONFIG)) {
    throw Error('Unexpected DEV build path')
  }
  validateDevTarget(JSON.parse(readFileSync(env.GALLERY_CONFIG, 'utf8')), env.PILOT_ORIGIN)
  const out = dirname(env.GALLERY_CONFIG)
  const entry = readFileSync(join(out, 'entry.mjs'), 'utf8')
  if (!entry.includes('createWorker({"origin":"' + devOrigin + '","production":false,')) {
    throw Error('Expected an isolated preview Worker')
  }
  const sha = env.GITHUB_SHA
  writeFileSync(join(out, 'public/dev-revision.json'), JSON.stringify({ branch: 'DEV', sha }))
  const output = resolve(env.RUNNER_TEMP, 'dev-upload-' + env.GITHUB_RUN_ID + '-' + env.GITHUB_RUN_ATTEMPT + '.jsonl')
  const head = async () => {
    const response = await fetch('https://api.github.com/repos/' + repository + '/git/ref/heads/DEV', {
      headers: { 'Cache-Control': 'no-cache', Authorization: 'Bearer ' + githubToken,
        Accept: 'application/vnd.github+json', 'User-Agent': 'scratch-gallery-dev' },
      redirect: 'error', signal: AbortSignal.timeout(15000)
    })
    if (!response.ok) throw Error('Cannot confirm DEV head (' + response.status + ')')
    return (await response.json()).object.sha
  }
  const run = (...args) => execFileSync(process.execPath, [
    '.github/wrangler/node_modules/wrangler/bin/wrangler.js', 'versions', ...args,
    '--message', 'GitHub DEV ' + sha, '--config', env.GALLERY_CONFIG
  ], { stdio: 'inherit', env: { ...uploadEnv, WRANGLER_OUTPUT_FILE_PATH: output } })
  await publishDev(sha, head, () => {
    run('upload')
    return readFileSync(output, 'utf8').trim().split('\n').map(line => JSON.parse(line))
  }, id => run('deploy', id + '@100%', '--yes'))
}
