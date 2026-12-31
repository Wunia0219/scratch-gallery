# 12 月 15 日（二）Gallery 遷移待辦

## 12/18 15:52 最終狀態

- [x] PR #17、#19 已合併。main 保護適用管理員，必須透過 PR 並由 GitHub Actions 驗證。#19 合併提交 `0e3e3f0` 的首次測試在最後一款《放煙火》等待執行緒時逾時，原提交本機複測與 [GitHub 第二次執行](https://github.com/Wunia0219/scratch-gallery/actions/runs/50250152193) 均通過，未略過檢查。15:48 新版 Worker 已接收 100% 流量。
- [x] 解除三筆 Netlify 指向，核對 34 頁、28 款遊戲及 7 支影片，依授權移除 Netlify 專案。原專案查詢回覆 404。舊站已無法切回。下方 Netlify 回復計畫已停用。
- [x] 刪除前兩個 Blobs 儲存區與本機副本完全相符。刪除後 D1 206 筆遊玩、7 筆排行，原 205 筆遊玩無缺漏。兩組 API、301、HTTPS、遊戲隔離、影片分段、DNSSEC 和 Google 驗證均通過。D1 離線快照驗證成功，依站主決定未設本機排程。
- [x] 12/18 16:05 《放煙火》測試調查完成。六件同名作品共量測 30 次，綠旗短腳本在 35 到 50 毫秒內執行完。對 `943e725d` 延遲 120 毫秒取樣，舊檢查等了 30 秒仍失敗，但點舞台能正常啟動煙火。原始 CI 沒有記錄首次取樣時間。改為點擊前訂閱啟動與實際執行事件，延遲實驗連續通過 10 次，移除實驗延遲後本機及 [PR #20 的 CI](https://github.com/Wunia0219/scratch-gallery/actions/runs/50253226863) 都通過。正式合併狀態見 [PR #20](https://github.com/Wunia0219/scratch-gallery/pull/20)。
- [ ] 後續觀察 Safari 實機、教室網路尖峰與 Search Console 收錄。以下為歷史紀錄。

時間均為台灣時間。**18:18 是最早可以更換名稱伺服器的時間。** 正式流量何時轉入 Cloudflare，取決於 DNS、憑證和資料核對結果。若條件未齊，今天的完成點就是保留可用的 Netlify 正式站並記錄待辦。

## 最重要的四項

| 優先事項 | 通過條件 | 未通過時 |
| --- | --- | --- |
| ① DNS 解析正常 | 舊 DS 已撤除滿 24 小時，多台父區伺服器與公共解析器均無舊 DS 或驗證失敗 | 保留 Spaceship 原 NS，記錄差異並重查 |
| ② 成績與遊玩次數完整 | 兩邊逐件計數與所有玩家最佳成績一致，已保存切換前快照 | 暫停流量切換，找出差異再重播 |
| ③ HTTPS 與回復路徑可用 | Cloudflare 網域已啟用、憑證涵蓋根網域及 www、原站與舊記錄可回復 | 維持 DNS only，繼續由 Netlify 供站 |
| ④ 正式站可以使用 | 網頁、遊戲、計數、排行、搜尋與重新導向通過，無誤擋或測試站內容 | 暫停後續變更，依下方步驟回復 |

## 18:18 前可以先做

- [x] 確認 Spaceship、Cloudflare、Netlify 可登入。核對[遷移與回復文件](CLOUDFLARE.md)、原區備份、正式 Worker 版本與正式 D1 綁定。保留 Netlify 網站、Blobs 與舊 DNS 記錄。
- [x] 比對原站及兩台 Cloudflare NS 的根網域、www 與 Google 驗證 TXT，重查有無新增服務。原站根網域使用展平的 CNAME，不能只依賴前一天掃描到的兩筆 IP。
- [x] 重查 Netlify 團隊當期 credits、帳期及剩餘量，記錄 Cloudflare 動態請求、CPU、D1 與用量費基準。確認 US$1／US$10 郵件提醒仍在，提醒不會停止計費。額外付費先討論。
- [x] 用[測試站](https://scratch-gallery-pilot.nini900219.workers.dev/)檢查 9 件分頁、篩選、手機版、遊戲啟動與關閉、排行。若可取得 Safari 實機，補驗影片播放與拖曳，否則列為未驗證。
- [x] 確認公開作品、待上架作品及活動沒有變更。12/14 基準為 27 件學生、1 件老師、無待上架。確認正式版可收錄，預覽有 noindex，兩站不共用 D1。
- [x] 核對 GitHub Actions 本機工作流程與未提交變更。查清 push 會觸發哪些部署，避免 Netlify 重複發布。沒有當次核准就不推送或合併 main、不發布 Netlify。若有程式變更，重新執行專案驗證。
- [x] 保留 Firebase 現有設定，作品、活動維持檔案版。將 Firebase 登入、管理後台與投票同步移植列為後續獨立工作，切換當天不改資料來源。

## 18:18 後依序處理

1. [x] 核對 12/14 18:17:09 的撤除紀錄。向多台 .com 權威伺服器重查 DS，並測試 Google、Cloudflare、Quad9 能否正常解析根網域及 www。原站 HTTPS 首頁須回傳 200，www 須保留路徑和參數轉址。見 [DNSSEC 切換順序](https://developers.cloudflare.com/dns/dnssec/)。
2. [x] 重新備份 Netlify Blobs，按[資料驗證步驟](CLOUDFLARE.md#驗證與發佈)對照正式 D1。12/14 的 205 筆遊玩、7 筆排行是起始值。核對相同鍵下有沒有新高分，不能只看總筆數。
3. [x] 通過上述檢查後，將 Spaceship 的 NS 換為 Cloudflare 當下確認的 `arturo.ns.cloudflare.com` 與 `treasure.ns.cloudflare.com`。記錄多台父區伺服器確認新委派的時間，保留 DNS only 與原站。
4. [x] 等 Cloudflare 網域及涵蓋根網域和 www 的 [Universal SSL 憑證](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/enable-universal-ssl/)均為 Active。若等待期間有新資料，再同步並讀回比對。
5. [x] 綁定正式 Worker `scratch-gallery`，核對根網域和 www 的 DNS、HTTPS 與 301 轉址。確認靜態資源及 API 由 Cloudflare 承接，新站不回源 Netlify。保留舊分頁的計數及排行相容路徑。
6. [ ] 確認 Free Managed Ruleset。檢查異常寫入方法，依實際尖峰設定計數及排行的速率限制。驗證班級共用 IP、Google 爬蟲和正常遊玩不被誤擋。不要為了用滿規則額度而新增規則。

## 切換後驗收

- [x] 執行 `npm run check:live -- https://giraffegallery.com`。另測 www、301 路徑與參數、真實 404、第二及第三頁、搜尋、封面、影片與遊戲沙箱。使用內建瀏覽器檢查正式頁面，不往正式排行灌入假分數。
- [x] 檢查正式 sitemap 預期由 32 變 34 個網址（作品未變時）、canonical、robots、分享標籤。沿用原 Search Console 資源，確認 TXT 驗證、提交或重讀 sitemap，檢查新分頁與先前未收錄作品。另記 Google 實際收錄結果。
- [x] 監看 4xx／5xx、Worker 錯誤、D1 寫入、WAF 事件與兩邊用量。回報實際服務來源、已驗證事項、異常與待追蹤時間。
- [ ] 若發生廣泛連線錯誤、遊戲無法啟動或資料不一致，停止後續變更。優先回復已驗證版本。若需退回 Netlify，先保存並核對 D1 新增資料，再依[回復流程](CLOUDFLARE.md#接續與回復步驟)還原網站解析與 HTTPS。

## 延後處理

- [x] 父區確認新 NS 滿 48 小時後，比對舊站增量、啟用 Cloudflare DNSSEC，在 Spaceship 登錄新 DS，並驗證簽章與網站。
- [ ] 穩定後精簡重複部署、舊相依套件和暫存。保留必要回復備份，先確認 Worker 仍引用的共用程式。待站主確認後才清理測試資源。

| 實際紀錄 | 台灣時間與結果 |
| --- | --- |
| 父區確認新 NS | 12/15 20:44:38，a、b、c.gtld-servers.net 一致回覆 arturo 與 treasure，TTL 172800 秒 |
| 憑證生效與正式流量切換 | 12/16 13:06 查見 Universal SSL Active，13:13 已確認主網域及 www 經 Cloudflare |
| 最後一次增量核對與驗收 | 12/17 21:29，D1 206 筆遊玩、7 筆排行，舊站仍為 205／7。唯一新增是 12/16 的實測遊玩 |
| 可恢復 DNSSEC 的最早時間及驗證結果 | 12/17 20:44:38 等待期結束。21:27 已確認三台父區新 DS，21:30 完成簽章、公共解析與網站複核 |

## 12/15 晚間切換前核對

- 三個管理介面均可登入。Spaceship 的設定面板仍選原名稱伺服器，未送出變更。Cloudflare 待委派，兩筆 A、www 和 Google TXT 均為 DNS only。核對結果、備份識別與 48 小時計時依據見[切換紀錄](CLOUDFLARE.md#切換紀錄台灣時間)。
- 19:57 原站首頁回傳 200，www 的 /students/?check=1 以 301 保留路徑與參數。正式站 check:live 通過，內建瀏覽器確認首頁 ver 1.5.0。正式 sitemap 仍為 32 筆，Search Console 最新報表日期 12/11，31 筆已建立索引，1 筆已找到待索引。待切流後再查 34 筆與重新提交。
- 約 20:00 [Netlify 團隊](netlify-usage-log.md)剩 19.4／300 credits。Cloudflare 帳戶 12 月用量費 US$0，Workers 請求約 71,410，CPU 約 79,130 毫秒。D1 讀約 6,650 列、寫 817 列，儲存用量顯示 0 GB-months。US$1 與 US$10 提醒均在，未加購。
- 兩站作品 ID 均與本機相符，學生 27 件、老師 1 件，無待上架，1 個活動及公開設定一致。Firebase 保留原設定，兩站皆 legacy。原站按 cursor 取下一批，測試站另支援分頁。正式 Worker 的 DB 綁定已查證，與測試 D1 分開。
- 測試站腳本通過 34 頁、28 件遊戲入口、API、noindex、CSP、CORS、轉址及 404。內建瀏覽器驗證 9 → 18 → 27 件、手機寬度搜尋「跑酷遊戲」只剩 1 件、啟動遊戲及關閉後 iframe 歸零。舊站排行原路徑回傳前 5 名，測試站新舊路徑均讀到隔離的 1 筆測試排行。未測 Safari 實機影片和拖曳。
- 正式 Netlify 部署狀態 ready，提交 6754a94，連結 main，建置未停用。工作區含未提交調整。已核閱本機 Actions，main push、PR 和手動快速檢查均無部署步驟，另有排程安全檢查。推送 main 可能觸發 Netlify 正式建置。本次無推送、部署或服務刪除。

## 12/15 正式委派

- 站主確認接續後，20:42 重查三台父區無 DS，Google、Cloudflare、Quad9 解析正常，原區、兩台新 NS 與 Google TXT 一致。20:43:09 比對 Netlify Blobs 的鍵及 ETag，205 筆遊玩、7 筆排行均與 20:01 核對過的備份相符，無須重匯。
- Spaceship 已確認更新。20:44:38 三台父區回覆新委派。1.1.1.1 已更新，Google 與 Quad9 當時仍有舊 NS 快取。三者均解析至原站，HTTPS 200、www 路徑與參數 301、check:live 通過。正式站仍由 Netlify 供應。
- 20:45 已要求 Cloudflare 立即驗證，控制台回覆檢查中，當時尚無邊緣憑證。免費方案自訂規則使用 0／5、速率限制 0／1。切流前須確認網域與憑證 Active、重新核對原站增量，切流後再驗收。
- 20:46:19 Google、Cloudflare、Quad9 本次查詢均已取得新 NS。兩台舊 NS 也仍能回覆相同的原站 A 與 www CNAME。控制台仍等待啟用，尚無憑證。已恢復每 30 分鐘接續檢查。代理前核對 HTTPS 轉址策略，當時 Always Use HTTPS 關閉、TLS 最低版本為預設 1.0，TLS 1.3 已啟用。未調整安全設定。

## 12/16 憑證與切流前確認

- 13:05:45 比對 Netlify 兩個儲存區的全部鍵及 ETag，與前晚備份一致。13:06:17 確認匯入檔雜湊並逐項核對正式 D1 的 205 筆遊玩、28 個總數及 7 筆最佳成績，差異為零，未重匯。正式 Worker 仍為 63a795dc 開頭版本，綁定正式 DB，尚無自訂網域或路由。
- 三家公共 DNS 均回覆新委派及 Google TXT。原站 HTTPS 200、www 保留路徑及參數 301、sitemap 32 筆、check:live 通過。兩筆根網域 A 和 www CNAME 皆為 DNS only。
- 13:06 查見 Cloudflare 網域已啟用。Universal SSL 顯示 Active，有效至 2027-03-15，涵蓋 giraffegallery.com 和 *.giraffegallery.com，備援憑證亦已簽發。Free 網域的受管規則顯示 Always active，自訂規則 0／5、速率限制 0／1。DNS only 期間流量尚未經過此防護。
- 13:07 查見 12 月帳戶用量費 US$0，Workers 請求 71.41k、CPU 79.13k 毫秒，D1 讀 7.34k 列、寫 829 列，兩封預算提醒仍在。Netlify 團隊餘額 18.5／300 credits。
- 等站主確認後，先重查增量，再將根網域接入正式 Worker，設定 www 代理和保留路徑與參數的 301，核對 HTTPS 及免費防火牆。保留原站、備份與 Google TXT。DNSSEC 仍按父區確認時間另行處理。

## 12/16 切換與驗收

- 13:10 站主核准後重查 Netlify 所有鍵和 ETag，與前晚快照相同。D1 逐筆核對 205 筆遊玩、28 個總數和 7 筆最佳成績都相符，未重匯。正式環境沒有待上架作品。
- 13:13 主網域已使用 Worker 路由 `giraffegallery.com/*`，兩筆 A 與 www CNAME 已開啟代理，未移除原 DNS 記錄。HTTP 主網域及 HTTP／HTTPS 的 www 都一次 301 到 HTTPS 主網域並保留路徑與參數。13:16 三家公共 DNS 均回覆 Cloudflare 位址，Google TXT 仍在。切換後 13:13:40 至 13:23:30 Netlify Observability 站點記錄為零筆，原站保留。
- 內建瀏覽器實測第二、三頁各 9 件、跨頁搜尋、播放器啟動與關閉。沙箱權限為 allow-scripts 和 allow-pointer-lock，關閉後 iframe 歸零。跑酷遊戲實測新增 1 次，D1 遊玩變為 206，所有原始事件不變、各作品總數正確，未送出排行。新舊 API 回傳一致且 no-store，舊站未新增寫入。
- 免費受管規則保持啟用。新舊 API 使用 1／5 條自訂規則，僅攔截 GET、HEAD、OPTIONS、POST 以外的方法。已驗證正常遊玩與 Google 即時抓取。速率限制 0／1，尚待班級共用 IP 真實尖峰樣本，避免誤擋。
- 13:17 Search Console 已接受重新提交。線上 sitemap 的 34 個網址與建置結果相符，canonical、分享標籤、robots、404 及正式站檢查通過。Google 清單上次讀取仍為 12/14 的 32 筆。12/11 索引報表為 31 筆已收錄。網址檢查顯示第二、三頁和原未收錄作品 9c8bad8b 尚未收錄，原作品即時測試為可編入索引。
- 13:22 經站主同意僅讓 7 支 MP4 計入 Worker。每支都測試起點、中段、尾端、開放結尾與 HEAD，位元組一致。超出範圍回傳 416。內建瀏覽器確認播放、可拖曳區間與暫停。Safari 實機未驗。正式 34 頁、28 件遊戲與封面、7 支影片及新舊 API 驗收通過。
- 約 13:24 網域過去 24 小時顯示 4 次 4xx、0 次 5xx。驗收包含刻意請求 404 和 416。Worker 共 63 次執行，錯誤率與 5xx 均為 0%，其中一次 416。當時 CPU P99 顯示 137 ms，後續追蹤整檔串流優化後用量。免費規則未見誤擋。帳務頁當時用量費為 US$0，帳務反映有延遲。
- 13:26 完整影片的 Range 請求改用原生串流，未提高 CPU 限制。正式環境 npm run verify、隔離測試站全部通過後發布，正式版本 `f60a8f09-6691-484e-a7cf-5fd9f4378362`，前版 `9fd74496-fc2f-434f-b0b0-9441e19654c0`。正式站 check:live、七支影片整檔和區間、內建瀏覽器播放暫停、DNS、D1 及 Blobs 複驗通過。重查 Netlify 13:13:40–13:26:00 共 1 筆，為舊 scratch-gallery.netlify.app 直連 301，未見主網域及 www 的請求。未推送 main 或觸發 Netlify 正式發布。
- 排程改為每日台灣時間 20:50 接續監測。12/17 晚間確認舊快取到期後再處理 DNSSEC。另追蹤影片 CPU、費用、Google 索引及班級尖峰。保留備份與兩站回復資源。

## 12/16 晚間至 12/17 13:16 複查

- 12/16 20:48 開始檢查，跨日接續後於 12/17 13:15 再核對。三台 .com 父區均無 DS，兩台 Cloudflare 權威 NS、Google、Cloudflare、Quad9 均回覆新 NS、代理位址與 Google 驗證 TXT。HTTP、www 均 301 保留路徑與參數。尚未滿 48 小時，未啟用 DNSSEC，未登錄 DS。
- 正式版本 f60a8f09 仍佔 100%。check:live、七支 MP4 分段、搜尋、第二與第三頁均通過。第一輪遊戲檢查曾逾時，後續兩輪 28 個遊戲入口的 HEAD、沙箱和 CORS 均一次通過。內建瀏覽器確認學生列表依序 9、18、27 件，搜尋跑酷遊戲為 1 件。本次未啟動正式計數或提交分數。
- 舊站 205 筆遊玩及 7 筆排行的鍵和 ETag 與 12/15 快照完全相符。D1 逐筆包含原始遊玩及時間，另有 12/16 13:14:56 實測一筆。28 個總數與全部 7 筆成績核對無差異，新舊 API 計數及前五名相符，無需重播。沒有足以判定班級共用 IP 尖峰的新遊玩樣本。
- 12/16 13:13:40 至 12/17 13:15，Netlify 共 6 筆請求。舊子網域 2 筆 301，主網域 4 筆涉及首頁、sitemap 及海報 HTTP 與 HTTPS，最後一筆為 12/17 05:53。無 API 或 www。12/17 13:16 實查三個 HTTPS 路徑皆 Cloudflare 200，有 CF-Ray、無 Netlify 請求識別碼。尚無法斷定少量舊站請求來源，待舊委派快取到期後分時段複查。Netlify 保留 6754a94，ready，已停止建置。PR #17 仍為草稿，未合併或發布。
- Cloudflare 網域近 24 小時約 5.34k 次請求，約 3.24k 次 4xx，5xx 為 0%。4xx 熱門路徑多為本站沒有的設定、備份及 WordPress 檔案，另有 31 次根路徑。安全分析約 97 次緩解，事件首批 25 筆為受管規則封鎖。分別篩選 /api/ 和 /.netlify/functions/，均無符合的防火牆事件。無法逐筆歸因，未改規則或開額外日誌。
- Worker 近 24 小時 195 次執行含舊版，CPU P99 72 ms。近 12 小時僅 f60a8f09，30 次執行，CPU P99 6.3 ms，27 次 404、2 次 200、1 次 206，兩時段錯誤率及 5xx 均為 0%。樣本小，不能用於推估全班同時播放的負載。
- Search Console 顯示 12/16 已成功讀取 sitemap，探索 34 頁，與線上相符。索引報表更新至 12/14，已建立索引 31 頁，未建立 52 頁為全資源數字。兩份報表日期及範圍不同，未重送。
- 12 月 Cloudflare 帳戶用量費顯示 US$0，Workers 請求約 77.54k，CPU 約 87.7k ms，D1 讀約 9.66k 列、寫 839 列。帳務有延遲。Netlify 新額度顯示剩 299.9／300，帳期欄位尚未同步，詳見用量紀錄。

## 12/17 20:53 起，48 小時等待期後複核

- 父區 a、b、c 的 NS 委派均為 arturo 與 treasure，TTL 172800，DS 查詢均為權威 NOERROR、零答案及 SOA。Google、Cloudflare、Quad9 均已使用相同的新 NS，查無舊 DS。兩台權威伺服器與三個解析器的根網域、www 代理位址及驗證 TXT 均正常。兩台權威 NS 尚無 DNSKEY，Cloudflare 顯示 Enable DNSSEC。
- 逐鍵及 ETag 比對舊站 205 筆遊玩與 7 筆排行，皆與 12/15 備份相符。D1 206 筆遊玩包含原始事件及時間，新增僅 12/16 13:14:56 實測。28 件作品總數、7 筆最佳成績與新舊 API 前五名相符，無須重匯。Netlify 13:15 至 20:54 只見 14:06 舊子網域 301 一筆，無主網域、www 或 API。備援 6754a94 仍 ready，建置已停。
- 正式版 f60a8f09 佔 100%。check:live、七支影片分段、28 個遊戲 HEAD 與隔離標頭、第二及第三頁、作品 API、HTTP 及 www 301、34 個 sitemap 網址均通過。Search Console 仍顯示 12/16 讀取 34 頁成功，索引報表截至 12/14 為 31 頁已收錄。
- 近 24 小時 Worker 64 次，CPU P99 6.3 ms，錯誤與 5xx 均為 0%。網域請求約 4.18k，緩解 65 次。防火牆首批 25 筆有 23 筆受管規則及 2 筆瀏覽器完整性檢查。新舊 API 路徑各自查無防火牆事件，沒有班級尖峰樣本，未調整限制。12 月帳戶用量費 US$0，Workers 約 84.48k 次、CPU 約 98.62k ms，D1 讀約 9.66k 列、寫 839 列。
- Spaceship 轉至登入頁，須先登入及取得當次網路安全設定確認。尚未啟用簽署、提交 DS 或部署。接續時重新確認父區及權威資料，核對新 DS 與兩台權威 DNSKEY 一致才提交，最後確認父區 DS、RRSIG、驗證解析及 HTTPS。
- 12/17 21:09–21:11 站主已登入 Spaceship，網域顯示 Online、DS 0 筆。三台父區委派一致，無 DS，兩台 Cloudflare 權威尚無 DNSKEY，三個公共解析器正常。Blobs、D1、計數及排行複核無差異。待站主確認 DNSSEC 變更，未改 NS、DS 或部署。

## 12/17 21:24–21:30 DNSSEC 驗收完成

- 站主核准後，重新確認三台 .com 父區的新委派及無舊 DS。已在 Cloudflare 啟用 DNSSEC。從 arturo 與 treasure 各自取得 DNSKEY，計算的 SHA-256 摘要均與控制台一致。使用公鑰驗證 DNSKEY 與根網域 A 的 RRSIG 均通過，才在 Spaceship 新增一筆 DS，金鑰標籤 2371、演算法 13、摘要類型 2。
- 父區 a、b、c 均發布相同 DS，TTL 86400 秒。Cloudflare 顯示保護生效。初期 Cloudflare 解析器短暫回覆 SERVFAIL，Quad9 曾逾時。約 21:28，Google、Cloudflare、Quad9 的根網域、www、DS、DNSKEY 全部回覆 NOERROR 且 AD 為真。21:29 Quad9 根網域曾再逾時一次，後續三家與 Quad9 備用解析器的根網域、www 全部驗證通過。
- 重新驗證 HTTPS、301 保留路徑參數、真實 404、canonical、34 個 sitemap 網址、七支影片分段、28 個遊戲入口及隔離標頭。內建瀏覽器確認 www 轉址及學生作品 9 至 18 件。Blobs 鍵及 ETag 無異動，D1 原始事件、28 個總數、7 筆排行及新舊 API 一致，不需補匯。
- 正式 Worker f60a8f09 保持 100%。Netlify 6754a94 仍 ready，已停建，20:54 至 21:29 未見新增請求。保留備份、Blobs、Firebase 與測試站。未發布、未購買服務。已移除本次遷移排程。PR #17 的合併與首次自動部署另待核准。班級尖峰與 Safari 實機仍待實際樣本，未新增 IP 限流。
