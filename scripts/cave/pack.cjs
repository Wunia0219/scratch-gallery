const { readFileSync } = require('node:fs')
const { join } = require('node:path')

// Bundle only the two reviewed extensions. A sandboxed frame must never
// download executable code or receive the identity used for cloud saves.
function prepareCave(packager) {
  const read = name => readFileSync(join(__dirname, name), 'utf8')
  const urls = ['https://extensions.turbowarp.org/Xeltalliv/simple3D.js', 'https://extensions.turbowarp.org/pointerlock.js']
  const extensions = packager.project.analysis.extensions
  if (extensions.length !== urls.length || !urls.every(url => extensions.includes(url))) throw Error('岩窟擴充功能不符')
  const sources = urls.map(url => [url, read('extensions/' + url.split('/').pop())])
  // Save slots are keyed by the original variable and list IDs.
  packager.project.analysis.extensions = []
  packager.options.bakeExtensions = false
  packager.options.packagedRuntime = false
  const bridge = ['../../src/cave/fields.mjs', '../../src/cave/save.mjs', 'frame.mjs', 'touch.js']
    .map(name => read(name).replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n')
  packager.options.custom.js = `
;(() => {
  ${bridge}
  const sources = new Map(${JSON.stringify(sources).replace(/</g, '\\u003c')})
  const security = vm.extensionManager.securityManager
  security.canLoadExtensionFromProject = async url => sources.has(url)
  security.getSandboxMode = async url => sources.has(url) ? 'unsandboxed' : 'worker'
  security.rewriteExtensionURL = async url => URL.createObjectURL(new Blob([sources.get(url)], { type: 'text/javascript' }))
  let port, payload, loaded = false
  const connect = () => {
    if (loaded && payload) bindGame(vm, port, payload)
  }
  window.addEventListener('message', function receive(e) {
    if (e.source !== parent || e.origin !== location.origin || e.data !== 'cave-v22' || !e.ports[0]) return
    window.removeEventListener('message', receive)
    port = e.ports[0]
    port.onmessage = event => { payload = event.data; connect() }
  })
  const load = scaffolding.loadProject.bind(scaffolding)
  scaffolding.loadProject = async data => {
    await load(data)
    attachCaveTouch(vm)
    loaded = true
    connect()
  }
})()
`
}

module.exports = { prepareCave }
