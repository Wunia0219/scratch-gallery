# Scratch Gallery 分支與發布

| 項目 | `main` 正式站 | `DEV` 測試站 |
| --- | --- | --- |
| 用途 | 維持已核准對外提供的功能 | 新作品、下架試驗、服務和套件驗證 |
| 老師作品 | 《字根煉金塔》與原有排行榜 | 《岩窟脫困》V22、訪客、帳號與雲端進度 |
| Worker 和 D1 | `scratch-gallery` | `scratch-gallery-pilot` |
| GitHub 環境 | `cloudflare-production` | `cloudflare-dev` |
| 更新方式 | 核准後透過 PR 與必要檢查 | 推送至大寫 `DEV` 後自動驗證及部署 |

兩站的學生作品沿用各自的目錄。測試網址對持有連結的人開放。測試站資料不會隨程式碼合併到正式資料庫。

## 核對分支

在 DEV 工作目錄執行以下指令。報表比較遠端正式分支與本機 DEV 的已提交內容，不切換分支或修改網站。

```sh
git fetch origin --prune
node scripts/branch-report.mjs
git diff --stat origin/main DEV -- public/games.json public/games cloudflare server src
```

`origin/HEAD` 指向預設分支。圖上的舊提交與合併線會保留。長期分支是 `main` 與 `DEV`。Dependabot 另建暫時分支供驗證，PR 結案後可清理對應分支。

## 每週套件更新

1. GitHub 讀取預設分支 `main` 的 [Dependabot 設定](../.github/dependabot.yml)。網站 npm、Wrangler npm 和 GitHub Actions 三組都比對 `DEV`，版本更新 PR 的目的分支也都是 `DEV`。
2. 開 PR 只跑檢查。檢查通過後，審查套件與鎖檔差異、相容性及安全警示。需要更新才合併到 `DEV`，由測試站自動部署。
3. GitHub 仍會針對預設分支發出安全警示。安全修補 PR 是獨立設定，目前維持關閉。若正式依賴有風險，單獨評估修補，不會因 DEV 完成升級就一併解除。
4. 僅修改 `.github/dependabot.yml`、`.github/workflows/quick-check.yml` 與 `.github/wrangler/` 下的 `package.json`、`package-lock.json` 時，main 仍執行驗證，但不發布正式站。加入其他檔案即適用原本的正式發布流程。

## 按變更種類處理

- **作品與服務**　新遊戲先在 DEV 保持 `releasePending: true`，由 `src/cave/config.js` 指定目前可見的預覽。下架時逐項檢查作品頁、專用資源、API、資料表與共用資源。正式上架和正式下架分開決定。
- **共用修正**　套件、建置工具和維護文件分開提交。先在 DEV 驗證。日後只更新正式站套件時，以當時的 `origin/main` 為基準，透過獨立 PR 套用套件提交。核對 PR 檔案清單，勿把整個 DEV 合進 main。
- **這次的套件**　先套用 `83c5bae` 的八項相容更新，再套用 `202c840` 的 JSZip 4。兩筆只改根目錄的 `package.json` 和 `package-lock.json`。若正式分支依賴已變更，重新解算並檢查鎖檔。不要連帶套用 DEV 的 Wrangler 設定、遊戲、資料庫或部署工作流程。
- **驗收**　依鎖檔安裝並執行 `npm run verify`、兩組 npm 稽核和遊戲匯入測試。核對 GitHub 檢查、[測試站老師作品](https://scratch-gallery-pilot.nini900219.workers.dev/teachers/) 與實際部署版本。正式站另依[部署與回復指南](cloudflare-deployment.md)辦理，發布前須取得當次核准。
