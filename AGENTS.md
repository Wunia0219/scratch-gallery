# Scratch Gallery Agent Guide

## 分支分工

- 先看 [分支與發布](docs/branches.md)。新遊戲、移除舊遊戲及相關服務先在 DEV 進行。僅 DEV 推送可自動更新測試站。測試資料庫與正式站隔離。
- 共用套件與遊戲異動分開提交。只升級正式站套件時，從正式分支選取已驗證的套件差異，不整支合併 DEV。可執行 `node scripts/branch-report.mjs` 比對目錄與套件。

## 專案與閱讀入口

- Vue 3 + Vite，Node.js 24，繁體中文／英文，無公開上傳。正式站使用 Cloudflare Worker，計數與排行存於 D1。Firebase 管理、作品與投票的啟用狀態依各設定文件和實際環境查證，見 `docs/FIREBASE-ADMIN-SETUP.md`。不可將本機完成當成雲端已啟用。
- 先讀 [README.md](README.md) 的架構與操作；安全、部署或套件變更另讀 [SECURITY.md](SECURITY.md)。作品維護見 `docs/`，不要將過期規劃當作現況。
- `src/main.js` 按網址拆分首頁、師生作品庫與作品頁；首頁不載入作品目錄，作品庫每批 9 件。不新增 Router／全域狀態套件。
- `games.json` 以永久 creatorId 關聯 `creators.json`，作者 role 衍生 creatorType。catalog.js 驗證、useGames.js 提供資料；standalone-games.json 為獨立示範。
- [架構與入口](README.md#架構與入口)：build-site.mjs 建模板與後台，site-policy.mjs 管 SEO／CSP。舊版 home 渲染首頁，Firebase catalog-pages 按公開投影產出作品庫、作品頁與 sitemap，legacy 靜態預渲染。正式 Worker 不部署 Netlify Functions。不手改產出或加入 SPA catch-all。
- 活動草稿不得進公開 API／HTML；所有管理寫入需驗證 owner、同源、資料及版本。Firebase 正式模式不得自動回復舊活動設定；預覽不得連正式專案。服務帳號金鑰不得放公開目錄、Git 或 VITE_ 變數。
- 投票另用獨立 Google 表單，來源與控制 HMAC 用途分離、完整重算、版本去重；只接彙總，不接身份／逐票資料。規則啟用後固定，結算保存版本，更正另建新版本。後台內建串接指南；Google 來源、觸發器與正式設定狀態見 `docs/FIREBASE-VOTING-SETUP.md`，不可把模擬票數當真票。

## 部署與維護

- 正式發布、驗收與回復見 [Cloudflare 指南](docs/cloudflare-deployment.md)。僅原倉庫 main push 通過檢查後由 GitHub Actions 發布。勿直接上傳 dist/ 或 .packages/。預覽與正式 D1 分離，回復 Worker 不會回復 D1，資料回復另須站主確認。
- 部署查 Actions 與 Worker 版本，計數／排行查 Worker 與 D1，網域查路由。討論成本、頻繁發布、大型素材或活動流量時，主動建議查當期用量、帳期與餘額。舊平台見 [Netlify 歷史維護指南](docs/netlify-maintenance.md)和[用量紀錄](docs/netlify-usage-log.md)。
- 即時用量、方案、部署與權限須重新查證；無法讀取帳務頁時明說限制，不把歷史截圖當目前餘額。只讀查詢不代表正式發布、付費升級或設定變更授權。

## 驗證

- 安裝依 lockfile 使用 `npm ci`。程式、作品、建置變更跑 `npm run verify`；純文件檢查內容與 `git diff --check`。
- 遊戲、播放器、安全政策或套件變更另跑 `npm run verify:local`，包含 Chrome 與連網弱點掃描；Chrome 路徑可由 CHROME_PATH 指定。
- verify:local 的 dist/ 是 noindex 測試版，不可直接部署。正式網域／標頭變更後跑 `npm run check:live -- <正式網址>`。
- CI／Dependabot 時程及故障處理以 SECURITY.md 為準。套件合併須確認 GitHub 必要檢查通過，發布後另核對實際部署與驗收結果，不略過失敗或執行 `npm audit fix --force`。

## 正式發布核准

- 使用者準備合併或發布時，主動檢查待部署／待上架作品；不可把本機／預覽通過當作正式發布就緒。依資料模式區分檔案部署與上架，正式環境設定執行 verify 後才推送或合併。
- 每次合併／推送 main 或觸發任何正式發布（含 Cloudflare 或舊平台）前，須取得站主當次明確核准。本機、非 main 分支、Deploy Preview 及先前授權均不適用。
- 新作品維持 `releasePending: true`。Firebase 模式依站主選定的兩段流程：先核准部署資源、驗證正式檔案並登錄，再由後台首次上架起算 NEW 15 天；`release:mark` 呼叫共用發布交易，不修改 JSON。legacy 模式才於核准且準備合併前標記 JSON。詳細流程見 `docs/FIREBASE-WORKS-SETUP.md`。

## 產品與安全

- 版本讀取 package.json，修改時同步 lockfile，畫面顯示 `ver X.Y.Z`。保留藍／黃／橘、寬鬆響應式、既有功能及官方品牌素材。
- 封面為遊玩入口，名稱連到介紹頁，不加重複遊玩鈕。控制項 ≥44×44 px，保留鍵盤、焦點、對比、reduced-motion；圖示用 SVG。
- 遊戲按需載入、關閉釋放 iframe；固定 `sandbox="allow-scripts allow-pointer-lock"`，不可加 allow-same-origin。保留素材白名單及網站／遊戲分離 CSP。
- public/ 全部公開，只匯入可信任作品，不放秘密或私人來源。保留作者署名，站主確認公開授權；noindex 不是存取控制。
- SITE_URL／Netlify URL 決定正式網址；正式 canonical、分享標籤、sitemap 及預覽 noindex 均須保留。

## 作品、素材與清理

- 先 register:creator，再 capture-previews 目視選 480×360 代表畫面，以 --thumbnail 匯入。老師身分用作者 role，無 --teacher 參數。
- 更新明確指定原 --id 與 --replace；新作品使用新 UUID。保留 turbo／autoplay 關閉及播放、暫停、停止、全螢幕控制，不手改打包結果。
- 網站圖片優先 WebP／AVIF；Scratch 內部 PNG／SVG／音效由來源與打包流程維護，不直接轉檔。預算與媒體命令見 README.md，新增素材跑 audit:assets。
- 用 optimize:games 清除未引用共用資源，不刪整個 _shared/。不預載所有遊戲／大型媒體；離開畫面或背景暫停影片，關閉釋放資源，保留雜湊快取。
- 使用者確認主要工作完成且驗證通過後，清理該次暫存、匯出 ZIP、未選封面、截圖、快取及可重建輸出，並簡報清理結果。
- 保留 SB3、題庫、選定成果、生成腳本、必要母片及仍供回復使用的備份。`.packages/` 混有來源與暫存，不可整批清空；匯入中斷／回復失敗的備份先核對再處理。
