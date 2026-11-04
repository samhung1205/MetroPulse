# 部署參考（deploy-app）

## 現有指令

`package.json` 已定義 `npm run build`、`npm run preview`、`npm run deploy`、`npm run deploy:prod` 與本地 D1 工具。沿用既有流程；一般部署入口是 `npm run deploy`，明確正式部署使用 `npm run deploy:prod`。

## 正式目標與設定

`wrangler.jsonc` 定義 Pages 建置目錄、相容日期與 D1 binding。正式專案固定為 `metro-go`，分支 `main`，`mrt_rank_db` 綁定 `mrt-rank-db`；不新增第二個正式專案或隨意改 binding。

建置、預覽、發布及檢查見[部署操作手冊](../../../../docs/operations/deployment.md)。schema／seed／匯入會寫 D1，須另外按[資料維運手冊](../../../../docs/operations/data-maintenance.md)處理。
