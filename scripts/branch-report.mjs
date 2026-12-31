// Read Git objects without switching worktrees or deploying either site.
import { execFileSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('../', import.meta.url))
const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
const read = (ref, file) => JSON.parse(git('show', ref + ':' + file))
const catalog = ref => new Map(read(ref, 'public/games.json').map(game => [game.id, game]))
const main = 'refs/remotes/origin/main'
const dev = 'refs/heads/DEV'
const official = catalog(main)
const preview = catalog(dev)
const names = games => games.map(game => game.title).join('、') || '無'
const extra = (a, b) => [...a.values()].filter(game => !b.has(game.id))
const changed = [...preview.values()].filter(game => official.has(game.id) && !isDeepStrictEqual(game, official.get(game.id)))
console.log('依本機 Git 紀錄比較，未讀取雲端資料庫。')
for (const ref of [main, dev]) console.log(ref, git('rev-parse', '--short', ref))
console.log('正式分支獨有', names(extra(official, preview)))
console.log('測試分支獨有', names(extra(preview, official)))
console.log('同一作品的目錄資料有變動', names(changed))
console.log('待發布標記', names([...preview.values()].filter(game => game.releasePending)))
for (const scope of ['package.json', '.github/wrangler/package.json']) {
  const packages = ref => {
    const { dependencies, devDependencies, overrides } = read(ref, scope)
    return { ...dependencies, ...devDependencies, ...overrides }
  }
  const before = packages(main), after = packages(dev)
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (!isDeepStrictEqual(before[key], after[key])) console.log(scope, key, before[key] ?? '無', '→', after[key] ?? '無')
  }
}
for (const branch of ['main', 'DEV']) {
  const counts = git('rev-list', '--left-right', '--count', 'refs/remotes/origin/' + branch + '...refs/heads/' + branch).split(/\s+/)
  console.log(branch, '遠端獨有提交', counts[0], '本機獨有提交', counts[1])
}
