# 部署手冊

[文件總覽](../README.md)｜[每月更新](monthly-update.md)｜[開發指南](../development/README.md)

網站是純靜態檔，沒有 Pages Functions，也不讀 D1。目標固定為既有的 Cloudflare Pages 專案 `metro-go`，正式分支 `main`，正式網址 https://metro-go.pages.dev 。

專案使用 Direct Upload。push 或合併到 GitHub 不會更新網站，要由人部署。

## 建置

```bash
npm run build:site
```

輸出在 `scripts/output/site.nosync/`。建置後會核對每個檔案和[發布清單](site-files.csv)（檔名、大小、SHA-256）一致，不一致就停。

內容有意改動時，先執行 `node scripts/check_site.mjs` 更新清單，看過差異再提交。檢查也會擋下不該公開的資料、金鑰樣式、資料庫名稱、`/api` 連結和 `_worker.js`。

## 上線

1. 記下目前正式版的部署編號和網址，這是退回的目標。

   ```bash
   npx wrangler pages deployment list --project-name metro-go --environment production
   ```

2. 執行 `npm run build:site`，確認清單一致。
3. 先上傳預覽版。在專案根目錄執行，它會換到空資料夾再上傳，避免帶入 `wrangler.jsonc` 的 `dist/` 和 D1 設定。

   ```bash
   SITE="$PWD" && cd "$(mktemp -d)" && "$SITE/node_modules/.bin/wrangler" pages deploy "$SITE/scripts/output/site.nosync" --project-name metro-go --branch preview; cd "$SITE"
   ```

4. 對預覽網址做下面的確認。
5. 全部通過後，把同一個指令的 `--branch preview` 換成 `--branch main`，就是正式上線。

## 確認

預覽網址和正式網址各做一次。

- 三支瀏覽器測試都要全過：`test_home_browser.py`、`test_study_browser.py`、`test_pages_browser.py`，用法是 `python3 scripts/<檔名> <網址> <截圖資料夾>`。`test_home_browser.py` 另外加 `en` 再跑一次，檢查英文首頁。
- `/`、`/city`、`/study`、`/method`、`/station/R28`、`/station/BL12`、`/en/`、`/en/city`、`/en/study`、`/en/method`、`/en/station/R28` 回 200。`/analytics` 轉到 `/study`。`/api` 和不存在的網址回 404。
- 用真的手機選站、換時段、開路線圖。
- Cloudflare 後台顯示新部署沒有 Functions。

## 退回

首頁不能推薦、資料檔 404、推薦結果和本機不同或手機無法操作時，就退回：

1. Cloudflare 後台，Workers & Pages，`metro-go`，Deployments。
2. 找到上線前記下的正式版，選 Rollback to this deployment。
3. 打開正式網址確認。

退回到 2026 年 12 月以前的版本時，那個版本要讀 D1，所以 `mrt-rank-db` 和它的綁定要還在。

## 舊版網站

舊版是 Hono 加 D1，程式碼留在 `src/index.ts`、`src/routes/` 和 `src/db/`，不再發布。`npm run build` 只供本機查看舊版，不要上傳 `dist/`。`npm run db:migrate:remote`、`npm run db:seed:remote` 會寫正式 D1，不要執行。

過去的發布紀錄見[部署歷程報告](../deployment/README.md)。
