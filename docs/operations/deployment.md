# 部署操作手冊

> 文件類型：現行操作手冊。整理日期：2026-10-13。正式目標固定為既有 Cloudflare Pages 專案 `metro-go`。

[文件總覽](../README.md)｜[開發指南](../development/README.md)｜[資料維運](data-maintenance.md)｜[歷史部署報告](../deployment/README.md)

## 本地、正式站與部署快照

| 用途 | 指令／網址 | 說明 |
|---|---|---|
| 本地預覽 | `npm run build` → `npm run dev:sandbox` | [localhost:3000](http://localhost:3000)，使用本地 D1，不上傳 Cloudflare |
| 既有一般部署入口 | `npm run deploy` | 先建置再上傳 `dist/`；沿用目前 Pages 設定與 Wrangler 的目標選擇 |
| 明確正式部署 | `npm run deploy:prod` | 指定 `--project-name metro-go --branch main`，更新正式站 |
| 正式網址 | [metro-go.pages.dev](https://metro-go.pages.dev) | 固定 production alias，指向最新正式部署 |
| 單次版本快照 | Wrangler 完成後顯示的 `<hash>.metro-go.pages.dev` | 該次部署網址，可核對特定版本，不是第二個正式專案 |

`dev:sandbox` 的 `--local` 表示本地 D1；不要把 localhost 與正式網站當成共用同一份資料。

## 部署前檢查

1. 核對 [package.json](../../package.json) 與 [wrangler.jsonc](../../wrangler.jsonc)：Pages output 為 `dist/`，binding `mrt_rank_db` 對應 `mrt-rank-db`，沒有 R2 runtime binding。
2. 安裝鎖定依賴、建置，查看 diff；依變更範圍做本地流程檢查。
3. 確認變更涉及的 schema／資料已依正式維運流程處理；部署程式不會自動執行 migrations 或匯入資料。
4. 核對使用說明與手冊，留下當次驗證結果與限制。
5. 以已登入且有權限的 Wrangler 執行部署；互動登入可用 `npx wrangler login`。

```bash
npm ci
npm run build
git diff --check
npm run dev:sandbox
```

本地至少測試選站 → 查詢 → 評分依據 → 詳情 → 返回；若改地圖，測手機確認／取消與轉乘選碼；若改分析，測月份／年度／連假及缺值、錯誤恢復。正式評分回歸前提與固定月份見[開發驗證](../development/README.md)。

## 更新正式網站

需要明確更新正式站時，使用現有指令：

```bash
npm run deploy:prod
```

此指令本身會先 build，再上傳到既有 `metro-go` 的 `main`。專案採 Direct Upload，沒有 Pages Git integration；推送 Git commit 不代表正式網站已部署。

保持唯一 production 專案與 hostname，不建立第二個 Pages 專案，也不在未經獨立決策下切換正式 D1。`npm run deploy` 仍是一般既有入口；使用它時同樣必須確認目標是 `metro-go`。

## 按變更類型處理

| 修改 | 操作 |
|---|---|
| 頁面、CSS、JS、API 或推薦邏輯 | 對應驗證 → 部署程式 |
| 站點備援 JSON | `npm run stations:fallback` → 驗證 → 部署 |
| 新 migration／schema | 先在本地／測試環境驗證，再正式預覽、人工複核、新 Time Travel 書籤 → 已核准的 migration → 部署 |
| 既有種子資料 | 檢查 SQL 與影響範圍，經資料維護決策後操作；不用 seed 當作通用修復 |
| 新月份旅運量 | [資料維運流程](data-maintenance.md)，通常更新 D1 即可，不因純資料新增另部署網站 |

`npm run db:migrate:remote`、`npm run db:seed:remote` 都會寫正式 D1。seed 使用 `INSERT OR IGNORE`，不覆蓋已存在的列；要更改既有資料需另行規劃精確修改。不得因 API 提示 schema 問題就盲目執行正式 reset、seed 或 bootstrap。

## 部署後基本功能檢查（Smoke Test）

先用固定正式網址測試，不只看 deployment snapshot：

```bash
curl -f 'https://metro-go.pages.dev/api'
curl -f 'https://metro-go.pages.dev/api/stations'
curl -f 'https://metro-go.pages.dev/api/analytics/months'
curl -f 'https://metro-go.pages.dev/api/recommend?from=BL11&time_period=night&preference=food'
```

預期成功回應；最新月份推薦的來源與範圍正確、結果筆數足夠。再依可用範圍測年度／連假／跨年比較，並確認不存在或不完整範圍有清楚錯誤。

瀏覽器檢查首頁、站點詳情、分析、手機地圖與返回流程。純 curl 無法證明互動可用；實體讀屏器與行動瀏覽器未測時應明記限制，不宣稱完整無障礙認證。

把部署時間、source commit、deployment ID、snapshot URL、固定正式網址、API／介面驗證與限制記在 `docs/deployment/` 的新日期報告。保留當時的證據，不回寫舊報告讓它看起來是本次驗證。

## 復原與歷史

程式版本復原與 D1 資料復原是兩件事。Pages 回到舊版不會把 D1 還原；資料復原需依操作前留存的 Time Travel 書籤與影響範圍另行處理。

既有[2026-09 發布報告](../deployment/production-release-2026-09.md)保存當時 merge、部署、公開檢查與資料快照；其中「尚無月份自動化」已被後續 workflow 更新，不應當作現在的操作指引。
