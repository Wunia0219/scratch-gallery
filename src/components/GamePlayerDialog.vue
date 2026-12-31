<script setup>
import { caveGameId } from '../cave/config.js'
import { defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useLanguage } from '../i18n'

const { t, language } = useLanguage()
const props = defineProps({
  game: { type: Object, default: null },
})

const emit = defineEmits(['close'])
const dialog = ref(null)
const playerFrame = ref(null)
const playerExpanded = ref(false)
const initialPlayerLanguage = ref(language.value)
const CaveAccount = defineAsyncComponent(() => import('../cave/CaveAccount.vue'))
const cave = ref(null)
const cavePlaying = ref(false)
let closing = false
watch(
  () => props.game,
  async (game) => {
    cavePlaying.value = false
    initialPlayerLanguage.value = language.value
    playerExpanded.value = false
    await nextTick()
    if (game && dialog.value && !dialog.value.open) { closing = false; dialog.value.showModal() }
  },
  { immediate: true },
)
watch(language, syncPlayerLanguage)

function syncPlayerLanguage() {
  // The sandboxed frame has an opaque origin. The message carries only the locale.
  playerFrame.value?.contentWindow?.postMessage({
    channel: 'scratch-gallery-player-language',
    language: language.value,
  }, '*')
}

function onFrameLoaded() {
  syncPlayerLanguage()
  cave.value?.connect(playerFrame.value)
}

async function close() {
  if (cave.value && !await cave.value.leave()) return
  if (dialog.value?.open) dialog.value.close()
  notifyClose()
}

function notifyClose() {
  if (closing) return
  closing = true
  emit('close')
}

function closeFromBackdrop(event) {
  if (event.target === dialog.value) close()
}

function cancel(event) {
  event.preventDefault()
  if (playerExpanded.value) {
    setPlayerExpanded(false)
    return
  }
  close()
}

const fullscreenChannel = 'scratch-gallery-player-fullscreen'

function setPlayerExpanded(expanded) {
  playerExpanded.value = expanded
  playerFrame.value?.contentWindow?.postMessage({ channel: fullscreenChannel, expanded }, '*')
}

function handleGameMessage(event) {
  const data = event.data
  if (!props.game || event.source !== playerFrame.value?.contentWindow) return
  if (data?.channel === fullscreenChannel && typeof data.expanded === 'boolean') {
    setPlayerExpanded(data.expanded)
    return
  }
}

onMounted(() => {
  window.addEventListener('message', handleGameMessage)
})

onBeforeUnmount(() => {
  window.removeEventListener('message', handleGameMessage)
  if (dialog.value?.open) dialog.value.close()
})
</script>

<template>
  <dialog
    ref="dialog"
    class="game-dialog"
    :class="{ 'player-expanded': playerExpanded, 'cave-playing': cavePlaying }"
    :aria-labelledby="game ? 'dialog-title' : undefined"
    @click="closeFromBackdrop"
    @cancel="cancel"
    @close="notifyClose"
  >
    <template v-if="game">
      <div class="dialog-bar">
        <div>
          <p class="eyebrow">{{ t('nowPlaying') }}</p>
          <h2 id="dialog-title">{{ game.title }}</h2>
        </div>
        <button class="icon-button" type="button" :aria-label="t('playerClose')" @click="close">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <CaveAccount v-if="game.id === caveGameId" ref="cave" :cover="game.thumbnail"
        @play="cavePlaying = true" @reset="cavePlaying = false; playerExpanded = false" />
      <div v-if="game.id !== caveGameId || cavePlaying" class="player-shell">
        <!-- allowfullscreen also covers the sandboxed frame's opaque origin. -->
        <iframe
          ref="playerFrame"
          :src="`${game.playUrl}?lang=${initialPlayerLanguage}`"
          :title="t('playerTitle', { title: game.title })"
          sandbox="allow-scripts allow-pointer-lock"
          referrerpolicy="no-referrer"
          allow="autoplay"
          allowfullscreen
          loading="lazy"
          @load="onFrameLoaded"
        />
      </div>
      <p v-if="game.id !== caveGameId" class="dialog-note">{{ t('closeGame') }}</p>
    </template>
  </dialog>
</template>
