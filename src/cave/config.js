export const caveGameId = '73231635-e26e-44c6-8a53-b40b84d3c6bb'
export const caveOrigin = 'https://scratch-gallery-pilot.nini900219.workers.dev'
export const localOrigin = 'http://127.0.0.1:8787'

export function visibleGame(env) {
  const preview = env.GALLERY_TARGET === 'cloudflare' && env.CONTEXT === 'deploy-preview' &&
    (env.SITE_URL === caveOrigin || (env.SITE_URL === '' && env.BROWSER_TEST_PORT === '8787'))
  return game => !game.releasePending || (preview && game.id === caveGameId)
}
