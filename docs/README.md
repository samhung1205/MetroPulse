# MetroPulse 文件總覽

這裡把「現在怎麼用／怎麼維護」與「過去怎麼設計／驗證」分開，方便使用者、專案作者與開發協作者找到需要的內容。以繁體中文說明，保留 API、指令與技術識別碼的英文。

## 依需求閱讀

| 我想做什麼 | 從這裡開始 |
|---|---|
| 查 20 個月、年度、連假靜態檔與 119 站驗收 | [靜態檔驗收](operations/static-data-2026-12-22.md) |
| 使用網站、選站與看懂推薦 | [README 使用說明書](../README.md) |
| 了解定位、架構、現況與未來方向 | [專案概覽](project-overview.md) |
| 安裝、啟動本地環境、改程式與驗證 | [開發指南](development/README.md) |
| 改畫面上的字、英文版和沒有官方來源的英文名 | [英文版說明](development/english.md) |
| 找到 AI 協作工具與範本 | [開發工具索引](development/agent-tools.md) |
| 舊版：呼叫後端介面 | [API 參考](reference/api.md) |
| 了解 PageRank 與推薦計分 | [研究與推薦方法](research/recommendation-method.md) |
| 比較 Personalized PageRank 和其他「特別常去」算法 | [離線比較](research/personalized-pagerank-2026-12-23.md) |
| 查車站特色的評分標準和來源 | [車站特色](research/station-features.md) |
| 比較三套推薦公式、PageRank 和到站人次 | [公式比較](research/formula-comparison-2026-12-22.md) |
| 舊版 D1：額度檢查和匯入停止條件 | [D1 額度檢查](operations/d1-budget.md) |
| 更新新版網站的月份資料 | [每月更新](operations/monthly-update.md) |
| 舊版 D1：匯入新月份、維護連假或預覽清理 | [資料維運手冊](operations/data-maintenance.md) |
| 上線、確認與退回 | [部署手冊](operations/deployment.md) |
| 查閱資料架構與匯入驗收過程 | [資料歷程報告](data/README.md) |
| 查閱 UI／UX 設計與實作過程 | [介面歷程報告](uiux/README.md) |
| 查閱當次發布的版本與驗證證據 | [部署歷程報告](deployment/README.md) |
| 查閱原文存檔、文件分類與整理紀錄 | [歷程與整理索引](history/README.md) |

## 目錄分工

```text
docs/
├── project-overview.md          現行專案概覽
├── development/                開發環境、驗證與協作工具
├── reference/                  API 介面參考
├── research/                   研究模型、推薦方法與資料限制
├── operations/                 現行資料維運與部署操作
├── data/                       歷史資料設計、實作與驗收報告
├── uiux/                       歷史介面設計、實作與驗收報告
├── deployment/                 有日期的部署前檢查與發布報告
└── history/                    原文存檔、整理紀錄與維護規範
```

## 怎麼判斷文件是否適用

**現行手冊**以程式與 workflow 說明實際操作；不把文件整理日期當成遠端查證日期。可用月份、年度、連假以網站為準。

**歷史報告**保留當時日期、環境、測試資料、結果、限制與待辦。舊報告中的「未部署」「不支援」「只有測試資料」可能已有後續更新；先看分類索引，再按時間閱讀。舊指令不是授權，也不是現在可以照抄到正式庫的維運步驟。

**工具規則與技能**仍放在根目錄 `AGENTS.md`、隱藏的技能入口及 `agents/skills/`，保留工具搜尋與引用需要的路徑。依賴套件、虛擬環境的授權檔不是專案報告，不改寫或搬移。

更新原則與本次涵蓋清單見[文件整理報告](history/documentation-reorganization-2026-10-13.md)。
