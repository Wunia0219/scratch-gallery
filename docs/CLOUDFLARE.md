# Gallery 的 Cloudflare 遷移與回復

## 2026-12-18 退場完成

正式站由 Cloudflare Worker 與 D1 獨立服務。根網域僅保留代理 A `192.0.2.1`，www 的代理 CNAME 指向根網域，必須維持 Worker 路由和 www 轉址。DNSSEC 與 Google 驗證已核對。Netlify 專案已永久移除，下方舊站備援與切回步驟僅供歷史查考，請勿重新指向舊子網域。

正式發布僅接受通過檢查的 main 推送。含管理員在內都需透過 PR、同步最新 main 並由 GitHub Actions 的 verify 通過。PR #19 已部署至 Worker 版本 `2be2f606-6152-49d3-a187-8ab5ba9d16b0`。必要時可評估回復至前一個相容版本 `003bdf0b-9abe-45a7-ad09-718dfb105d01`。D1 資料另行復原，參閱[正式部署與回復](cloudflare-deployment.md)。未啟用每週本機備份。

## 目前範圍

2026-12-16 已接入正式 Worker，作品與活動 API 仍是 legacy。Cloudflare 版本以上架檔案建置，保留首頁、師生分頁、搜尋、作品、活動、遊戲、計數、排行榜、分享標籤與 sitemap。未啟用的 Firebase 後台、Google 表單彙總同步和動態投票沒有在 Worker 開放。既有 Firebase 服務與規則保留，日後啟用須另行移植後端、驗證身分撤銷、owner、同源、版本與 HMAC，測試失敗時不得回退到靜態活動。

- 已上架資源和預渲染頁走 Workers Static Assets。直接命中的[靜態請求](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)免費，每個檔案上限 25 MiB。原生靜態服務忽略 Range，故僅讓核准的七支 MP4 透過 `run_worker_first` 指定的精確路徑執行 `cloudflare/video.mjs`，用串流回傳單一位元組範圍。影片請求計入 Workers 請求及 CPU。範圍測試見 `scripts/check-pilot.mjs`，Safari 實機播放和拖曳仍待補驗。
- Worker 另處理動態請求及未命中路徑。新網站呼叫同源 /api/，舊分頁的 /.netlify/functions/ 計數和排行路徑由 Worker 在本地處理，不轉送到 Netlify。D1 使用事件主鍵和觸發器維護總數，依層數、分數、達成時間保留同名玩家最佳成績。原始資料與備份不放入靜態目錄。
- [Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/) 帳戶基本月費 US$5，含 1,000 萬次動態請求及 3,000 萬 CPU 毫秒。[D1](https://developers.cloudflare.com/d1/platform/pricing/) 每月含讀取 250 億列、寫入 5,000 萬列及 5 GB。所有服務合併計量，超量自動計費。帳戶目前有 US$1 與 US$10 的[用量費預算提醒](https://developers.cloudflare.com/billing/manage/budget-alerts/)，僅通知，不保證即時或中止。沒有加購 Pro、Stream、R2 或調整其他站的用量上限。

## 驗證與發佈

日常操作見[正式部署與回復](cloudflare-deployment.md)。Netlify 已停止自動建置，保留原部署和 Blobs。下列手動步驟供測試或遷移復原使用，日常發布不需重新匯入資料。

1. Node 24 使用 `npm ci`、`npm run verify:local`。CI 另驗證已上架建置、Cloudflare 預覽及 Firebase 模板。自動發布流程只接受原始倉庫 main push 且檢查成功。正式環境先核對待上架清單，設定正確 SITE_URL、CONTEXT、資料模式與 PUBLISH_RELEASED_ONLY，再執行 `npm run verify`。
2. `npm run cloudflare:pilot` 建立獨立的 .packages 子目錄，預設限本機 127.0.0.1:8787。測試上雲前設定 PILOT_ORIGIN 為對應的 scratch-gallery-pilot 子網域、PILOT_D1_ID 為同名測試資料庫。只部署產生的 wrangler.json 所列項目。預覽有 noindex，不含管理頁與正式資料。上線後用 `node scripts/check-pilot.mjs <產出的設定路徑>` 及內建瀏覽器驗證。不得將預覽送交搜尋引擎。
3. 正式版使用獨立 GALLERY_D1_ID 與 `npm run cloudflare:pilot -- --production`，禁止混用測試資料庫。正式 Worker 名稱 scratch-gallery，關閉 workers.dev 和預覽網址。首次建立資料表使用 cloudflare/schema.sql。確認目標帳戶、綁定和核准後，使用 Wrangler 的 --config 指定該次建置結果。發布前核對正式路由及七支影片的精確路徑，勿刪除線上綁定。不可把整個 .packages 或含管理檔案的 dist 上傳。
4. 以登入的 Netlify CLI 在 PowerShell 7 執行 scripts/backup-gallery.ps1。使用 `node scripts/prepare-d1.mjs .packages/gallery-backup-<識別碼>` 驗證來源、重播兩次及逐件比對，核對 summary.json 的 SHA-256 後匯入正式 D1。重新確認所有 plays、totals 與 scores，勿只比對公開前五名。保留原始檔及來源站。來源仍接受寫入，切換前及舊 DNS 快取到期後再備份、重播增量，避免遺漏。報告不得列出玩家資料。

## DNS、流量及回復

### 切換紀錄（台灣時間）

- 2026-12-17 21:30 已完成 DNSSEC 驗收。兩台權威伺服器的 DNSKEY 摘要、DNSKEY 與 A 的簽章均通過驗證。Spaceship 登錄 1 筆 DS，標籤 2371、演算法 13、摘要類型 2。三台 .com 父區均回覆相同 DS，TTL 86400 秒。Google、Cloudflare 與 Quad9 已驗證主網域及 www，Cloudflare 顯示保護生效。初期解析重試與資料複核見[驗收紀錄](2026-12-15-gallery-checklist.md)。日後若要移轉 NS 或停止簽署，須先妥善處理父區 DS 與快取，切勿在仍有有效 DS 時直接停簽。

- 2026-12-17 21:11 Spaceship 已登入，確認 DS 為 0 筆。重新查核父區、權威、公共解析及資料均通過。待站主確認簽署與 DS 登錄，排程仍暫停。

- 2026-12-17 20:53 起，舊 NS 等待期已滿，三台父區、兩台權威與三個公共解析器查核通過，無舊 DS。20:54 逐筆確認 D1 及舊站備份，無需匯入。網站、遊戲入口、影片及 API 正常。Spaceship 需重新登入，DNSSEC 等待當次操作確認，尚未變更。詳見[晚間複核](2026-12-15-gallery-checklist.md)。

- 2026-12-17 13:16 複查正式版 f60a8f09、兩台權威 NS、三個公共解析器及三台父區的無 DS 狀態。Netlify Blobs 鍵和 ETag 無異動，D1 多一筆已知實測，全部總數和最佳成績相符。12/16 切換後至 12/17 13:15 舊站仍記錄少量讀取，最後為 05:53，未見 API。Google 已讀取 34 個網址。詳見[跨日複查紀錄](2026-12-15-gallery-checklist.md)。12/17 20:44:38 後須重新確認父區委派、舊 DS、快取、網站及資料增量，才可接續 DNSSEC。未變更 DNS 或發布。

- 2026-12-16 13:13 已驗證正式主網域由 Worker 路由 `giraffegallery.com/*` 承接。兩筆根網域 A 及 www CNAME 已代理，Google TXT 保留。Cloudflare Custom Domain 操作會要求先刪除原有記錄，所以採用 [Workers Route](https://developers.cloudflare.com/workers/configuration/routing/routes/)，正式建置會明列這條路由。www 由單一 301 規則轉回主網域，保留路徑和參數。Always Use HTTPS 已啟用。免費受管規則已生效，使用一條自訂規則限制新舊 API 的方法為 GET、HEAD、OPTIONS、POST，應用程式再依端點判定可用方法。尚無班級尖峰樣本，暫不設 IP 速率上限。

- 2026-12-16 13:06 已確認網域啟用，Universal SSL 涵蓋根網域及 www，狀態 Active。Netlify Blobs 比對原快照及正式 D1 無差異。正式 Worker 尚無自訂網域，兩筆 A 及 www CNAME 保持 DNS only。待操作當下確認正式路由與防護變更，重查增量後接續。

- 2026-12-15 20:44:38 已確認 .com 父區 a、b、c 三台均改委派至 arturo.ns.cloudflare.com 和 treasure.ns.cloudflare.com，TTL 172800 秒，無 DS。Spaceship 仍為註冊商。保留 DNS only 及原 Netlify 網站，等待 Cloudflare 啟用與憑證。最早 12/17 20:44:38 後檢查舊委派快取，通過後才能恢復 DNSSEC。進度以[遷移清單](2026-12-15-gallery-checklist.md)為準。

- 2026-12-15 19:57:42 直接查詢 a、b、c.gtld-servers.net，DS 均為權威 NOERROR、SOA、無 DS，距前次撤除確認已超過 24 小時。三台 NS 轉介均為 launch1／launch2.spaceship.net，TTL 172800 秒。Google、Cloudflare、Quad9 均能解析根網域和 www，無舊 DS。兩組共四台權威伺服器的根網域 A、www CNAME、Google TXT 相符。Spaceship 仍為原三筆記錄，Cloudflare 指派 arturo 與 treasure，網域 pending、記錄 DNS only。尚未更換委派，48 小時計時尚未開始。
- 2026-12-15 20:01:47 重新讀取正式 Worker 版本 63a795dc-16c7-4292-a1d4-b9ad0912b7a0 與正式 D1 資料。當晚快照目錄尾碼 8aee60，SQL SHA-256 為 `748f19ac9863b5cf33caf4fa343a9652eca7aed8f0a1cb9dc241d09e118a7c6a`，與前日相同。已比對 205 筆事件與時間、28 個總數和 7 筆最佳成績，零差異，未重匯。舊 DNS 備份留在前日目錄。切流前仍須再比對增量。

- 2026-12-14 18:17:09 已確認 Spaceship 顯示 DNSSEC 停用，a、b、c 三台 .com 權威伺服器均回覆無 DS（NOERROR、權威回覆含 SOA）。原 NS 保留。接續更換 NS 的最早時間為 **2026-12-15 18:18**，屆時仍須重新查驗。兩台 Cloudflare 指定 NS 為 arturo.ns.cloudflare.com 與 treasure.ns.cloudflare.com，均已比對根網域、www 及 Google TXT。
- 2026-12-14 18:17 Google 公開 DNS 短暫出現根網域 SERVFAIL。18:19 重查 Google 與 Cloudflare 都回覆相同的兩筆 A、www 指向正確、無 DS，正式 HTTPS 首頁為 200。舊快取尚未全面到期。正式流量仍在 Netlify，Cloudflare 正式 Worker 尚未綁定網域。新 DNSSEC 等待期要從實際確認父區委派變更起算。

### 接續與回復步驟

- 2026-12-14 已核對 Spaceship 舊區。名稱伺服器為 launch1.spaceship.net、launch2.spaceship.net。共 3 筆記錄，TTL 各 30 分鐘，無 MX。根網域 CNAME 指向 apex-loadbalancer.netlify.com，www CNAME 指向 scratch-gallery.netlify.app，另有 Google 驗證 TXT。備份存放於原始事件備份目錄的 spaceship-original.json。回復時應使用支援根網域 CNAME 展平的服務。
- Cloudflare 掃描時根網域已展平為兩筆 A。已比對 www 和驗證 TXT 並將過渡期記錄設為 DNS only。委派前再比較當時解析結果，若有差異先補齊。等待 Cloudflare 憑證就緒才將實際流量切至 Worker。舊區和 Netlify 網站要保留。
- [依 Cloudflare 遷移指南](https://developers.cloudflare.com/dns/dnssec/)排程。2026-12-14 從 a.gtld-servers.net 及 b.gtld-servers.net 直接查得 .com 的 DS TTL 為 86400 秒、NS 委派 TTL 為 172800 秒。Google 遞迴解析器顯示的 21600 秒及原站區內 NS 的 1800 秒都不能當成父區有效期限。註冊商撤除 DS 後，記錄多台父區權威伺服器均確認無 DS 的時間，至少再等 24 小時，重查無 DS 與網站正常才改用 Cloudflare 指定的名稱伺服器。異常時暫停切換。核對 HTTPS、根網域 Worker 路由、www 轉向及查詢參數。確認父區新委派後等舊 NS 快取到期（至少 48 小時）再啟用 Cloudflare DNSSEC，於註冊商登錄新的 DS 並驗證。若父區 TTL 延長，採用較長值。
- Free 網域提供 [Free Managed Ruleset](https://developers.cloudflare.com/waf/)、[5 條自訂規則](https://developers.cloudflare.com/waf/custom-rules/)和 [1 條速率限制](https://developers.cloudflare.com/waf/rate-limiting-rules/)。在 Cloudflare 代理生效後確認受管防護，優先限制非預期的寫入方法，速率限制對準計數及排行寫入。先觀察班級共用 IP 的尖峰，避免全站挑戰或阻擋搜尋引擎。登入、寫入、投票與錯誤不可放進共享快取。
- 正式切換後執行 `npm run check:live -- https://giraffegallery.com`。確認首頁、作品、各分頁、301、404、canonical、遊戲 sandbox、API 及分享標籤。保留原 Search Console 網域資源和驗證 TXT，檢查 sitemap 從 32 到 34 個網址、新分頁收錄與舊作品。12 月 11 日報表為 31/32，未收錄的作品通過即時索引測試，實際收錄由 Google 決定。
- 異常先回復至已驗證的 Worker 版本。若須退回 Netlify，先保存 D1 新增事件與最佳成績、同步差異並復核，確認 Netlify 的正式網域憑證及網站可用。核對原先兩筆 A 和 www CNAME 仍對應 Netlify，將三筆網站記錄改回 DNS only，保留 Worker 路由服務舊代理快取，待快取到期才評估解除路由。確認 HTTPS 及 www 轉址。回復網站通常無需變更 NS。若回復 NS 必須重新安排 DNSSEC。保留 Netlify 復原能力，避免自動正式部署，舊子網域直連仍可能耗用 credits。
