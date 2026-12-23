# 專案概覽與目前實作

> 文件類型：現行說明。整理日期：2026-10-13。功能依版本庫程式核對；遠端資料狀態另以有日期的發布報告或當次 API 回應確認。

[文件總覽](README.md)｜[使用說明書](../README.md)｜[開發指南](development/README.md)

> **2026 年 12 月起，網站改成純靜態的「順路」**：推薦、城市的一天、研究、站點和推薦方法五種頁面，在瀏覽器裡用 `public/data/` 的靜態檔計算，不用 Functions，也不讀 D1。頁面說明見[使用說明書](../README.md)，資料更新見[每月更新](operations/monthly-update.md)。下面的功能表、架構和流程描述的是保留在 repo 裡的舊版。

## 專案定位

MetroPulse 是從「以 PageRank 分析台北捷運旅運人流」的學術研究延伸出的推薦網站。核心價值是把旅運網路分析轉成一般人可以操作、也能檢視理由的站點推薦。

使用者選擇出發站、時段、偏好與資料範圍，取得前 5 名站點。系統結合車站特色、時段熱度、特別常去與旅行成本，採用可解釋的加權評分，保留研究脈絡。

## 已實作的功能

| 功能 | 實作與範圍 |
|---|---|
| 站點搜尋與推薦 | 中文／英文／站碼搜尋、六時段、六類偏好、Top 5、評分拆解與理由 |
| 互動路線圖 | SVG 縮放、拖曳、重設、重疊轉乘站選碼、手機預選與確認 |
| 站點詳情 | 站點身分、特徵、推薦脈絡、返回結果、改以此站出發、證據圖表與資料表 |
| 月份推薦 | 指定已匯入月份；未指定時自動使用最新月份 |
| 年度推薦與分析 | 僅查詢已完整計算的全年範圍，重新聚合 OD 並計算 PageRank |
| 連假推薦與分析 | 假期日期由 `holiday_events` 決定，只使用完整計算的範圍 |
| 跨月資料 | 兩個以上有資料的月份才呈現趨勢；中間缺月留空，不插值 |
| 歷年同連假比較 | 依 `event_key` 對齊年份，呈現 PageRank、流入／流出總量與每日平均 |
| 月份發布偵測 | 每月 1、15 日排程唯讀檢查，找到新資料時建立 Issue 提醒 |
| 月份匯入流程 | 人工觸發 GitHub Actions，序列化執行匯入、封存、驗證與基本功能檢查 |
| 逐日明細保留 | 18 個月保留政策，人工預覽與分批清理；聚合結果永久保存 |

本表描述已存在的程式能力，不代表每個年份、每段連假或每個站碼都已具有真實資料。

## 技術架構

| 層面 | 現有技術 | 主要位置 |
|---|---|---|
| 頁面與互動 | HTML、原生 JavaScript、Tailwind CSS CDN、SVG | `src/index.ts`、`public/static/` |
| 後端 | Hono、TypeScript | `src/routes/`、`src/lib/` |
| 資料查詢 | Cloudflare D1（SQLite） | `src/db/queries.ts`、`migrations/` |
| 批次處理 | Python、Wrangler | `scripts/` |
| 圖表與公式 | Chart.js、KaTeX | 頁面模板、`public/static/method-math.js` |
| 建置 | Vite | `vite.config.ts` |
| 正式服務 | Cloudflare Pages，既有 `metro-go` 專案 | `wrangler.jsonc`、`package.json` |
| 原始資料封存 | Cloudflare R2，供來源追溯 | ETL `--archive-to-r2` |

線上請求只使用 D1。R2 保存原始 CSV，不在網站請求路徑中，`wrangler.jsonc` 沒有 R2 binding。

## 主要處理流程

```text
公開 CSV → ETL 解析與日期／時段分桶
              ├─ 月度 real_od_flow → real_pagerank（相容查詢路徑）
              └─ daily_od_flow → 月度 range_od_flow → range_pagerank

12 個月的 range_od_flow → 年度 OD 加總 → 重新計算 PageRank
holiday_events + daily_od_flow → 連假 OD 加總 → 重新計算 PageRank

D1 候選資料 + 指定範圍的 PR／連結值
              → 加權推薦引擎 → API → 理由、分數與資料範圍
```

研究方法與程式的差異見[研究與推薦方法](research/recommendation-method.md)；各端點來源見[API 參考](reference/api.md)。

## 資料與語意界線

- 六時段模型涵蓋 07:00–23:00；不延伸到一般日期的凌晨。
- 月份查詢仍讀 `real_od_flow`／`real_pagerank`；年度與連假讀 `range_od_flow`／`range_pagerank`，不直接讀逐日表。
- PageRank 使用 ETL 的代表站碼集合；轉乘站在 `stations` 可以有同名、不同路線代碼，站碼列數不等於實體車站數。
- 真實資料覆蓋是逐欄套用。缺少對應記錄時可能沿用既有資料；`data_source=real` 不等於全欄位真實觀測。
- 站點詳情與推薦、分析使用同一份真實資料（預設最新月份，從推薦進入時沿用該次範圍）；範圍沒有資料時才退回既有樣本證據，缺失原因由 metadata 說明。
- 旅行成本由固定路網的站數與轉乘次數估算，偏好使用網站原有的 41 站特色（[首頁公式](research/recommendation-method.md#首頁採用的公式)）；推薦不是已核實的路線規劃、營業資訊或即時人潮服務。

## 有日期的正式環境快照

[2026-09 正式發布報告](deployment/production-release-2026-09.md)記錄 2026-09-19 的發布結果：20 個月份（2025-01～2026-08）、完整 `year:2025`、六類連假名冊與已完成的假期聚合。清理後逐日明細範圍為 2025-03-19～2026-08-31，詳見[清理報告](data/production-retention-purge-2026-09.md)。

此快照只表達當時的證據。現在的可用月份、年度與連假需由網站或 `/api/analytics/months`、`/years`、`/holidays` 確認；不能把文件整理日期當作再次查證 production 的日期。

## 後續方向與未實作項目

| 項目 | 說明 |
|---|---|
| 任意日期區間 | 尚無使用者自訂起訖日的 UI／API；資料表能容納範圍不等於功能已開放 |
| 平日／週末分析 | 現有推薦與分析未分開平假日 |
| 特殊通宵事件分析 | 針對跨年延長營運等事件另案研究，不修改既有六時段 |
| 多站行程與使用者回饋 | 保留為擴充方向，不宣稱已上線 |
| 可調整 gamma 面板 | 目前 `gamma=0.85` 固定，未提供互動面板 |
| 完整欄位來源追溯 | 仍需改善每站／每欄 provenance、缺值與估計資料的區分 |
| 前端資源建置與裝置驗證 | Tailwind CDN 等既有技術債、實體讀屏器與行動瀏覽器檢查另案處理 |

月資料發布偵測與人工觸發匯入已存在，不再列為「尚未開始的 CI/CD」。全自動寫入 production 與無人清理資料並非目前維運政策。

## 開發原則

延續 Hono、TypeScript、Vite、Cloudflare Pages、D1、Wrangler，不為了框架流行而遷移。先看現況與相關檔案，再提出短計畫，採最小有用變更；結構性或重複問題才先規劃重構。

推薦變更要交代改了什麼、原因與使用者影響。修改功能、API、設定或操作步驟時同步文件；部署固定更新既有 `metro-go`，正式資料破壞性操作先預覽、人工審核並取得新的 Time Travel 復原書籤。

給開發協作者的完整規則保留在根目錄 [AGENTS.md](../AGENTS.md)；早期背景原文另存於[背景存檔](history/project-context-original.md)。
