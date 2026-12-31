# Gallery 部署與回復

## DEV 測試站

- 將修改推到大寫 `DEV` 後，查看[測試站部署記錄](https://github.com/Wunia0219/scratch-gallery/actions/workflows/cloudflare-dev.yml?query=branch%3ADEV)。驗證通過後會發布至[測試站](https://scratch-gallery-pilot.nini900219.workers.dev/)，再核對 `/dev-revision.json` 的提交、遊戲、頁面、影片與 API。若驗收失敗，先確認目前版本，再對仍為最新的提交重試，或在 DEV 上回復有問題的變更後重新推送。
- GitHub Environment `cloudflare-dev` 僅允許 Branch `DEV`，使用環境密鑰 `CLOUDFLARE_ACCOUNT_ID`、`PILOT_D1_ID` 和 `CLOUDFLARE_API_TOKEN`。權杖限定 `scratch-gallery-pilot` 的 Individual Workers Editor。不要沿用正式權杖、使用者登入憑證或正式 D1。不能將權杖寫入版控、工作流程檔或建置輸出。
- 測試 Worker 和 D1 名稱均為 `scratch-gallery-pilot`。腳本核對資料庫指紋、唯一綁定與網址，僅切換測試 Worker 版本。資料表異動須另行確認目標並執行。任何正式發布仍需獨立核准。
- 測試站對持有網址的人公開，使用 noindex。除 DEV 清單中已上架的作品外，只開放《岩窟脫困》V22 預覽。其他草稿、管理頁和正式玩家資料不會隨建置發布。請用測試資料，勿輸入正式帳密。
- 新建 DEV 資料庫時使用 `cloudflare/schema.sql` 與 `cloudflare/cave/schema.sql`。前者提供遊玩次數，後者提供遊戲帳號、登入工作階段、雲端進度和限流。DEV 沒有公開排行榜。舊正式站的備份格式另存於 `scripts/lib/production-backup-v1.sql`，只供原有備份與還原測試使用。

## 正式站日常發布

1. 先檢查待上架作品、網站與活動資料。使用 Node 24 和 `npm ci`。本機執行 `npm run verify:local`，以正式參數執行 `npm run verify`。取得站主當次核准才推送或合併 main。
2. [Quick site checks](https://github.com/Wunia0219/scratch-gallery/actions/workflows/quick-check.yml) 通過後，僅原始倉庫的 main push 可進入正式環境。其他分支、PR、標籤、排程和 workflow_dispatch 都不能發布到正式站。重新執行既有 main push 仍屬原事件，僅當提交仍是最新 main 才可重試。
3. 部署工作重新執行 `npm run cloudflare:pilot -- --production`。只包含已上架作品和檔案版活動。預覽與正式 D1 分開。未啟用的 Firebase 管理與投票功能不會發布。勿直接上傳 dist 或整個 .packages。
4. 使用 Wrangler 的 `versions upload` 建立版本，核對 main 仍是該提交後，以 `versions deploy` 將流量交給此次上傳的版本。版本訊息記錄 Git SHA。此流程不修改 DNS、路由、防火牆、資料表或匯入資料。資料庫結構變動需另行規劃相容性及回復。
5. 發布後唯讀抽查正式頁面、API、遊戲隔離、canonical、sitemap、404 與核准的 MP4 分段下載。檢查失敗會標示工作失敗，已發布的版本仍可能在線上。

## 權限與維護

- GitHub Environment `cloudflare-production` 的 Selected branches and tags 僅允許 Branch `main`，沒有 Tag。不要將憑證移至全倉庫 Secrets。工作流程使用唯讀 GitHub 權限，部署工作序列執行。
- Environment Secrets 為 `CLOUDFLARE_ACCOUNT_ID`、`GALLERY_D1_ID`、`CLOUDFLARE_API_TOKEN`。權杖僅授予 scratch-gallery 的 Individual Workers Editor，移除網域權限。輪替時建立同範圍的新權杖，更新環境、驗證後撤銷舊權杖。若懷疑洩漏，立即撤銷。可更新 Worker 的人也能透過程式操作已綁定資料庫，須審查 main 寫入權限。
- 正式 D1 的識別碼雜湊由部署腳本核對。更換資料庫時需重新核實資料、識別碼與雜湊。部署工具鎖定在 .github/wrangler，更新後先確認版本輸出格式及靜態檔打包。
- 不另接 Workers Builds。正式發布不使用 Netlify。Cloudflare 動態 API 與七支 MP4 的請求、CPU 和 D1 沿用原方案。

## 故障回復

先對照 GitHub Actions 的部署步驟及 Cloudflare Deployments 中的 Git SHA。上傳失敗時確認原版本仍在服務。若已切換且驗收失敗，暫停後續合併，優先回復至已驗證、與現有 D1 相容的 Worker 版本。重新執行 `npm run check:live -- https://giraffegallery.com`。回復 Worker 不會回復 D1 資料。

Worker 路由必須持續涵蓋 `giraffegallery.com/*`，並保留 www 轉址規則。網站不依賴 Netlify 回源。保留舊 API 路徑，舊版客戶端的請求仍由相同 Worker 處理。

## D1 回復與離線驗證

- 正式資料庫使用 [Cloudflare Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)。Workers Paid 支援過去 30 天的時間點。回復會覆寫資料，先保存現況並向站主確認資料庫、UTC 時間、事件差異和可接受的資料損失。回復後重新比對總數、排行榜與公開 API。
- 需要獨立快照時使用 Node 24、已登入的 Wrangler 和正式建置輸出的設定路徑。先安裝 `npm ci --prefix .github/wrangler`，指定 `GALLERY_CONFIG` 和對應的 Cloudflare 帳戶後執行 `npm run backup:d1`。腳本會核對正式資料庫識別碼，唯讀查詢三張資料表，在 `.packages/d1-backups/` 產生獨立目錄。不會上傳或自動刪除快照。
- 以相同版本執行 `npm run backup:d1 -- --verify <快照目錄>`。檢查 SHA-256 和資料表版本，以參數化寫入在本機記憶體重建 plays、scores，讓觸發器重算 totals，再比對逐款數量和 SQLite 完整性。這個命令不會改動正式資料庫。
- 資料表或欄位改變時須同步調整快照的查詢與驗證。保留匹配的 schema 與程式版本。離線快照沒有加密，應限制檔案存取權限。
