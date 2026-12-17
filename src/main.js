import { createApp } from 'vue'
import '../styles.css'
import { createSiteState, siteStateKey } from './composables/useSiteState.js'
import { catalogStateKey } from './composables/useGames.js'
import { halloweenShowcase } from './lib/halloweenShowcase.js'
import { galleryRoute } from './lib/galleryPages.js'

const path = window.location.pathname.replace(/index\.html$/, '')
const gallery = galleryRoute(path)
let component
let props = {}

if (import.meta.env.VITE_CF_STATIC !== 'true' && path === '/admin/') {
  component = (await import('./AdminPage.vue')).default
} else if (gallery) {
  component = (await import('./GalleryPage.vue')).default
  props = gallery
} else if (path === halloweenShowcase.path) {
  component = (await import('./HalloweenShowcase.vue')).default
} else if (path.startsWith('/works/')) {
  component = (await import('./WorkRoute.vue')).default
  props = { id: path.split('/')[2] }
} else {
  component = (await import('./App.vue')).default
}

const bootstrap = document.getElementById('site-state')
const siteState = createSiteState(bootstrap ? JSON.parse(bootstrap.textContent) : undefined)
const catalogBootstrap = document.getElementById('catalog-state')
createApp(component, props).provide(siteStateKey, siteState).provide(catalogStateKey, catalogBootstrap ? JSON.parse(catalogBootstrap.textContent) : null).mount('#app')
if (path !== '/admin/' && import.meta.env.VITE_CF_STATIC !== 'true') {
  siteState.start(!bootstrap || siteState.state.value.availability === 'loading')
  window.addEventListener('pagehide', siteState.stop)
  window.addEventListener('pageshow', event => { if (event.persisted) siteState.start() })
}
