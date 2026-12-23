# MetroPulse 開發指引

以歷史旅運資料，依出發站、時段、偏好提供可解釋的前五站推薦。不要把結果描述為即時擁擠度。保留 Hono、TypeScript、Vite、Cloudflare Pages、D1 與 Wrangler 的現有路由及部署方式，未明確要求遷移時不換框架。

## 先確認影響範圍

- 操作看 [README](README.md)，開發看 [開發指南](docs/development/README.md)，其他報告查 [文件索引](docs/README.md)。先查相關實作，簡述現況、風險與計畫。保留展示流程，避免無關搬移、改名或重寫。反覆出現結構問題、阻礙開發或使用者要求時才規劃大幅重構。
- **遠端 D1 的匯入和清理暫停，部署要人工同意**。新版網站是純靜態檔，不讀 D1。碰 D1 前先讀 [D1 額度檢查](docs/operations/d1-budget.md) 與 [維運手冊](docs/operations/data-maintenance.md)，確認成本與人工授權。預算通知不會阻止超額。實驗使用已確認隔離的本機 D1，其他庫名不保證安全。
- 分清新版靜態網站、保留的舊版程式和已部署的版本。正式資料涵蓋日期、完整度與版本需查當前證據。

## 推薦與資料契約

- 新版頁面在 `src/home/`、`src/study/`、`src/city/`、`src/station/`、`src/method/`，公式在 `src/lib/trial.ts`，資料在 `public/data/`。推薦用 `public/data/total/` 的累積資料，分平日、假日、連假，由人次加總後重算 PageRank。舊版入口 `src/index.ts`，路由 `src/routes/`，查詢 `src/db/`。依 [研究方法](docs/research/recommendation-method.md) 核對各版本評分。保留 `p_ij = 0.85 * e_ij / s_i + 0.15 / n` 與冪次法。區分 PageRank、方向流量、偏好與旅行成本，真實模式缺值不可混入展示資料。說明排名變更的理由及使用者影響。
- 維持六時段。23 時與凌晨 0 到 6 時排除，跨夜營運另做特定活動分析。
- `daily_od_flow` 預設滾動保留 18 個月。正式範圍查詢讀永久的 `range_od_flow` 與 `range_pagerank`。完整度查 `date_ranges`，假期定義以 `holiday_events` 為準。
- 月份與連假由每日流量聚合。年度按時段加總 12 個月 OD，重建矩陣並重跑冪次法，禁止平均月排名或以單次全年逐日掃描取代。年度與連假遇已完成範圍須拒絕重算並回傳非零。
- 用 `scripts/` 的 `verify_range_parity.py`、`verify_year_parity.py`、`verify_holiday_parity.py` 核對各時段與獨立逐日加總一致，119 站齊全（新北投獨立為 `R22A`）、排名 1–119 無重複、機率總和約 1。

## 正式維運限制

- `.github/workflows/monthly-data-check.yml` 只查可用性與更新 Issue。`monthly-static-update.yml` 執行 `npm run update:month`，只產生靜態檔並開 PR，不碰 D1、不部署，見[每月更新](docs/operations/monthly-update.md)。`monthly-data-import.yml` 僅人工觸發，保留全域序列化、`cancel-in-progress: false`、預算預檢、匯入、原始 CSV 歸檔至 `metropulse-raw-od-archive`、月度驗證 6/6、年度與選用連假物化及驗證、推薦基準。任一步失敗即停。
- 僅匯入新月份。下載、歸檔及寫入前攔截 `MONTH_ALREADY_IMPORTED` 和 `MONTH_IMPORT_STATE_CONFLICT`。後續驗證失敗時先查現況，禁止自動覆寫。`--maintenance-reimport` 限人工維護，不能放進例行工作流。
- `scripts/retention.py` 只能清除 `daily_od_flow`。未物化或未完整的關聯年度或連假阻擋清除，保留明示 `--acknowledge-unmaterialized-ranges` 例外。用 `--batch-days` 分批（預設 7 天），中斷後依剩餘範圍續跑。
- 正式刪除、清理或 schema 變更先 `--dry-run` 並人工審閱，執行前立即以 `wrangler d1 time-travel info <db>` 留存新復原書籤。僅試跑可排程，永不自動 `--purge`。
- 部署依[部署手冊](docs/operations/deployment.md)，只上傳 `scripts/output/site.nosync`，不上傳 `dist/`。只用既有 Pages `metro-go`（Direct Upload，正式分支 `main`），維持 `mrt_rank_db` → `mrt-rank-db`。不新增網站或主機名，不自行換庫。R2 只歸檔，線上查詢不加 R2 binding。

## 驗證

改網站後執行 `npm run build:site` 和 `scripts/test_*` 對應的測試。舊版程式用 `npm run build`。路網變更用 Node 24 執行 `node scripts/test_network.mjs`。核對 README，同步更新使用流程、結構、設定、部署、API 與推薦變化。回報預期、實測和未驗證部分。
