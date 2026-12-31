<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { day, valid, value } from './save.mjs'

defineProps({ cover: String })
const emit = defineEmits(['play', 'reset'])
const panel = ref('choice'), busy = ref(false), name = ref(''), password = ref('')
const account = shallowRef(null), status = ref(''), error = ref(''), mode = ref(0)
const run = computed(() => account.value?.data?.run)
const field = key => value(run.value, key)
const expired = computed(() => run.value && field('每日模式') && field('日期序號') !== day())
let port, resume, pending, writing, flushed, lastSaved, disposed = false

async function api(action, body, token) {
  try {
    const res = await fetch('/api/cave/' + action, {
      method: 'POST', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: JSON.stringify(body),
    })
    const result = await res.json()
    if (!res.ok) throw new RangeError(result.error)
    return result
  } catch (e) {
    throw Error(e instanceof RangeError ? e.message : '暫時無法連線，請稍後再試。')
  }
}

function show(next) {
  panel.value = next
  error.value = password.value = ''
}

async function login() {
  if (busy.value) return
  busy.value = true
  try {
    const user = await api(panel.value, { name: name.value, password: password.value })
    if (disposed || (user.data && !valid(user.data))) {
      api('logout', {}, user.token).catch(() => {})
      throw Error('暫時無法讀取這份存檔，原來的進度已保留。')
    }
    lastSaved = JSON.stringify(user.data)
    account.value = user
    show('profile')
  } catch (e) { error.value = e.message }
  finally { busy.value = false; password.value = '' }
}

function play(load) {
  if (!load && run.value && !expired.value && !window.confirm('開始新的一局會取代上次的探險進度，確定要繼續嗎？')) return
  resume = load
  show('playing')
  status.value = account.value ? '點播放鍵開始探險' : '訪客遊玩 · 離開後不保留進度'
  emit('play')
}

// Keep the newest checkpoint while one request is in flight. Only a
// successful compare-and-swap may advance this tab's revision.
function write() {
  if (writing || !pending || !account.value) return writing
  const user = account.value
  writing = (async () => {
    while (pending && !disposed) {
      const data = pending
      pending = null
      const key = JSON.stringify(data)
      if (key === lastSaved) {
        if (!error.value) status.value = '已存到雲端'
        continue
      }
      status.value = '儲存中…'
      error.value = ''
      try {
        const result = await api('save', { data, revision: user.revision }, user.token)
        user.revision = result.revision
        lastSaved = key
        status.value = '已存到雲端 · ' + new Date(result.updated).toLocaleTimeString('zh-TW')
      } catch (e) {
        pending ??= data
        error.value = e.message
        break
      }
    }
  })().finally(() => { writing = null })
  return writing
}

function connect(frame) {
  port?.close()
  const channel = new MessageChannel()
  port = channel.port1
  port.onmessage = ({ data: { type, data } }) => {
    if (port !== channel.port1) return
    if (type === 'ready') {
      if (account.value) status.value = resume ? '已讀取存檔，按 P 或點「繼續冒險」' : '已開啟雲端自動存檔'
      frame.focus()
    }
    if (type === 'mode') mode.value = data
    if (type === 'invalid') error.value = '無法儲存目前的進度。'
    if (type === 'save' && account.value && valid(data)) { pending = data; write() }
    if (type === 'flushed' && data === 'manual') { write(); frame.focus() }
    if (type === 'flushed' && data === 'exit') flushed?.()
  }
  frame.contentWindow.postMessage('cave-v22', '*', [channel.port2])
  port.postMessage({ account: !!account.value, data: account.value?.data ?? null, resume })
}

function reset() {
  port?.close()
  if (account.value) api('logout', {}, account.value.token).catch(() => {})
  account.value = port = pending = lastSaved = null
  name.value = ''
  mode.value = 0
  show('choice')
  emit('reset')
}

async function leave() {
  if (busy.value) return false
  if (!account.value && mode.value === 1 && !window.confirm('離開後訪客進度會消失，確定要離開嗎？')) return false
  busy.value = true
  try {
    if (account.value && port && mode.value === 1) {
      await new Promise(resolve => {
        const timer = setTimeout(() => { error.value = '遊戲沒有回應，進度可能尚未儲存。'; resolve() }, 4000)
        flushed = () => { clearTimeout(timer); resolve() }
        port.postMessage('exit')
      })
      flushed = null
    }
    await write()
    if (account.value && mode.value === 6) error.value = '請先選好奇遇獎勵才能存檔。'
    if (account.value && error.value && !window.confirm(error.value + ' 要放棄未儲存的進度並離開嗎？')) return false
    reset()
    return true
  } finally { busy.value = false }
}
function warn(e) {
  if (pending || writing || (account.value && error.value)) { e.preventDefault(); e.returnValue = true }
}
onMounted(() => {
  window.addEventListener('beforeunload', warn)
  window.addEventListener('online', write)
})
onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('beforeunload', warn)
  window.removeEventListener('online', write)
  if (port || account.value) reset()
})
defineExpose({ connect, leave })
</script>

<template>
  <div v-if="panel === 'playing'" class="cave toolbar">
    <strong v-if="account">{{ account.name }}</strong>
    <span role="status" :class="{ alert: error }">{{ error || status }}</span>
    <button v-if="account && mode === 1" :disabled="busy" @click="port.postMessage('manual')">存檔</button>
    <button class="secondary" :disabled="busy" @click="leave">{{ account ? '登出' : '返回' }}</button>
  </div>
  <div v-else class="cave lobby">
    <img :src="cover" alt="" width="480" height="360">
    <div class="options">
      <small>DEV 測試站　／　V22</small>
      <template v-if="panel === 'choice'">
        <h3>準備好進入岩窟了嗎？</h3>
        <p>登入後，換一台裝置也能接著玩。</p>
        <button @click="show('login')">帳號登入</button>
        <button class="secondary" @click="play(false)">訪客遊玩</button>
        <p>訪客離開後，探險進度就會消失。</p>
      </template>
      <template v-else-if="panel === 'profile'">
        <h3>歡迎，{{ account.name }}</h3>
        <p v-if="expired">上次的每日挑戰已結束，來看看今天的任務吧！</p>
        <template v-else-if="run">
          <p>{{ field('每日模式') ? '每日挑戰' : '一般冒險' }} · 地圖 {{ field('地圖編號') }} · 生命 {{ field('血量') }} · 遺物 {{ field('遺物數') }}/3</p>
          <p>上次存檔　{{ new Date(account.updated).toLocaleString('zh-TW') }}</p>
          <button @click="play(true)">繼續探險</button>
        </template>
        <p v-else>還沒有進行中的探險。</p>
        <p>冒險最高分 {{ account.data?.scores[0] || 0 }}　今日最高分 {{ account.data?.scores[2] === day() ? account.data.scores[3] : 0 }}</p>
        <button :class="{ secondary: run && !expired }" @click="play(false)">{{ run && !expired ? '另開新局' : '進入岩窟' }}</button>
        <button class="link" @click="leave">登出</button>
      </template>
      <form v-else @submit.prevent="login">
        <h3>{{ panel === 'login' ? '帳號登入' : '創建帳號' }}</h3>
        <p>請用暱稱和測試專用密碼。這裡無法找回密碼。</p>
        <label>帳號<input v-model.trim="name" required autocomplete="username" autocapitalize="none" placeholder="3 至 20 個中英文字、數字或底線"></label>
        <label>密碼<input v-model="password" required type="password" minlength="8" :autocomplete="panel === 'login' ? 'current-password' : 'new-password'" placeholder="8 至 128 個字"></label>
        <p v-if="error" class="alert" role="alert">{{ error }}</p>
        <button :disabled="busy">{{ busy ? '連線中…' : panel === 'login' ? '登入' : '創建帳號' }}</button>
        <div class="links">
          <button type="button" class="link" :disabled="busy" @click="show('choice')">返回</button>
          <button type="button" class="link" :disabled="busy" @click="show(panel === 'login' ? 'register' : 'login')">{{ panel === 'login' ? '創建帳號' : '已有帳號？登入' }}</button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.cave { background: #101d2b; color: #fff5db; }
.lobby { display:grid; grid-template-columns: 1.1fr 1fr; align-items:center; }
.lobby img { width:100%; height:auto; }
.options, form { display:grid; gap:12px; min-width:0; }
.options { padding:clamp(20px,4vw,46px); }
h3,p { margin:0; overflow-wrap:anywhere; }
h3 { font-size:clamp(20px,2.6vw,28px); }
p { font-size:.93rem; color:#ccdbe7; line-height:1.6; }
small, .link { color:#69ecd5; font-weight:700; }
button,input { font:inherit; padding:10px 14px; border:1px solid transparent; border-radius:10px; min-height:44px; }
input { width:100%; margin-top:5px; color:#142032; background:white; }
button { background:#ffd375; cursor:pointer; color:#221b10; font-weight:bold; }
button:hover { filter:brightness(1.12); }
button:disabled { opacity:.65; }
.secondary { background:#20354b; border-color:#7892a5; color:white; }
.link { background:transparent; text-decoration:underline; }
.links,.toolbar { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; }
.toolbar { padding:8px 16px; font-size:.92rem; }
.toolbar span { flex:1; min-width:125px; }
.alert { color:#ffb8a4; }
@media(max-width:700px) {
  .lobby { grid-template-columns:1fr; }
  .lobby img { display:none; }
}
</style>
