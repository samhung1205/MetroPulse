# 功能開發參考（continue-feature）

## 模組責任

| 位置 | 責任 |
|---|---|
| `src/index.ts` | 應用入口、頁面與前端互動 |
| `src/routes/` | API 路由 |
| `src/lib/` | 共用型別、正規化與推薦邏輯 |
| `src/db/queries.ts` | D1 查詢 |
| `package.json` | 建置／部署指令 |
| `wrangler.jsonc` | Cloudflare 設定 |

## 工作原則

延續現有可展示功能，例如首頁互動、推薦輸出、站點詳情與評分說明。先看相關檔案，再提出最小有用變更；保持 Hono、TypeScript、Vite、Pages、D1、Wrangler，不引進新框架來取代現有架構。

環境與驗證見[開發指南](../../../../docs/development/README.md)。功能異動同步[使用說明書](../../../../README.md)或對應手冊，當次實作證據另存 `docs/`。
