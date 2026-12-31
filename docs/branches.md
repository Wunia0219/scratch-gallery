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

`origin/HEAD` 指向預設分支。圖上的舊提交與合併線會保留。Dependabot 的排程可能建立新的暫時分支，驗證更新後再清理。

## 按變更種類處理

- **作品與服務**　新遊戲先在 DEV 保持 `releasePending: true`，由 `src/cave/config.js` 指定目前可見的預覽。下架時逐項檢查作品頁、專用資源、API、資料表與共用資源。正式上架和正式下架分開決定。
- **共用修正**　套件、建置工具和維護文件分開提交。先在 DEV 驗證。日後只更新正式站套件時，以當時的 `origin/main` 為基準，透過獨立 PR 套用套件提交。核對 PR 檔案清單，勿把整個 DEV 合進 main。
- **這次的套件**　先套用 `83c5bae` 的八項相容更新，再套用 `202c840` 的 JSZip 4。兩筆只改根目錄的 `package.json` 和 `package-lock.json`。若正式分支依賴已變更，重新解算並檢查鎖檔。不要連帶套用 DEV 的 Wrangler 設定、遊戲、資料庫或部署工作流程。
- **驗收**　依鎖檔安裝並執行 `npm run verify`、兩組 npm 稽核和遊戲匯入測試。核對 GitHub 檢查、[測試站老師作品](https://scratch-gallery-pilot.nini900219.workers.dev/teachers/) 與實際部署版本。正式站另依[部署與回復指南](cloudflare-deployment.md)辦理，發布前須取得當次核准。
