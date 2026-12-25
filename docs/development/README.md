# 開發指南

> 文件類型：現行操作手冊。整理日期：2026-10-13。先讀[使用說明書](../../README.md)了解產品行為，再依本文件準備環境。

[文件總覽](../README.md)｜[專案概覽](../project-overview.md)｜[API 參考](../reference/api.md)

## 環境準備

使用 Node.js、npm、Python 3 與專案內的 Wrangler。新版用 Node.js 24、Python 3.11；請以 `package-lock.json` 安裝版本為準。

以下指令均在專案根目錄執行。新版網站不需要資料庫：

```bash
npm ci
npm run build:site
npm run preview:site
```

只有要查看舊版網站時，才建立本地 D1：

```bash
python3 scripts/bootstrap_db.py --local
npm run build
npm run dev:sandbox
```

舊版開啟 [http://localhost:3000](http://localhost:3000)。本地狀態存在 `.wrangler/state/v3/d1`；此流程只操作本地 D1。

### 為什麼使用 bootstrap

`0003_add_r01_guangci.sql` 會引用其他站點的種子資料。全新資料庫直接依序執行 migration 可能出現外鍵錯誤（FOREIGN KEY constraint failed）。既有 `bootstrap_db.py` 依序：

1. 首次套用 migrations；全新庫可能在 `0003` 暫停。
2. 執行 `seed.sql` 補齊基礎站點（`INSERT OR IGNORE`）。
3. 重試 migrations，並確認站點與逐日／範圍資料表存在。

以**最後驗證成功與 exit code 0**判斷完成，不要把其他錯誤都當作預期。既有環境要補新 migration 可使用 `npm run db:migrate:local`；新環境優先用 bootstrap，不修改舊 migration 歷史。

### 本地執行方式

| 指令 | 用途 |
|---|---|
| `npm run dev` | Vite 開發伺服器；網址以終端機顯示為準，D1 依開發 adapter 環境 |
| `npm run build:site` | 建置要發布的網站到 `scripts/output/site.nosync`，並核對發布清單 |
| `npm run preview:site` | 在 http://127.0.0.1:4180/ 預覽建置好的新版網站 |
| `npm run build` | 建置舊版網站到 `dist/`，包含 Pages Worker，不發布 |
| `npm run preview` | 使用 Wrangler 預覽 `dist/`；埠號以輸出為準 |
| `npm run dev:sandbox` | 使用本地 D1，在 port 3000 預覽已建置的 `dist/` |
| `npm run stations:fallback` | 重新產生備援站點 JSON；完成後需建置才進入預覽／部署 |

`dev:sandbox` 使用建置產物。修改程式後若頁面仍是舊版，先重新 `npm run build`，必要時重啟預覽。

`npm run db:reset` 會刪除本地 D1 狀態，且內部仍使用直接 migration → seed 的舊序列，可能遇到上述 seed 相依。需要重建時先確認本地資料可以捨棄，刪除後使用 `bootstrap_db.py --local`，不要把 reset 當作處理所有資料庫問題的預設步驟。

## 在本地匯入真實月份

bootstrap 只有 schema、站點與展示用資料，不包含正式庫歷史旅運資料。需要測試真實資料時，指定一個官方已發布且本地尚未匯入的月份，例如：

```bash
python3 scripts/import_od_data.py --year 2026 --month 1 --apply-local
python3 scripts/verify_range_parity.py --year 2026 --month 1
```

本地正常匯入同樣會阻擋重複或部分月份；不要為了通過檢查就加上 maintenance 旗標。若使用 `--csv-file`，來源檔案必須對應所指定月份。

匯入會產生 `real_*`、逐日與月度範圍資料，以及 `scripts/output/` 下的 SQL／manifest。這些產物不進版本控制。逐月 parity 應為 6/6 PASS；真實資料解析與完整月份的匯入可能需要較多記憶體、磁碟與時間。

## 檔案與責任

```text
MetroPulse/
├── src/
│   ├── home/ study/ city/ station/ method/  新版五頁
│   ├── data/                    新版頁面使用的月份範圍和選單
│   ├── index.ts                 舊版：頁面模板、共用元件、頁面互動與 API 掛載
│   ├── routes/                  推薦、站點、詳情、分析與 PageRank API
│   ├── lib/                     型別、推薦計分、偏好重排、正規化、D1 錯誤回應
│   └── db/queries.ts            D1 查詢與候選資料組裝
├── public/data/                 新版網站讀的靜態資料檔
├── public/static/
│   ├── styles.css               --mp-* 設計標記與共用樣式
│   ├── mrt-map.js               原生 SVG 地圖與互動
│   ├── method-math.js           公式呈現
│   └── stations-fallback.json   站點備援資料
├── migrations/                  0001～0007 資料結構與歷史 migration
├── scripts/                     ETL、bootstrap、聚合、驗證、保留政策、測試
├── .github/workflows/           月份唯讀檢查、自動更新靜態檔與舊版手動匯入
├── agents/skills/               開發工具參考文件、範本與輔助腳本
├── docs/                        現行手冊、研究方法與歷史報告
├── seed.sql                     既有站點、標籤與展示用評分資料
├── package.json / package-lock.json
├── wrangler.jsonc / vite.config.ts / tsconfig.json
└── ecosystem.config.cjs         既有 PM2 設定
```

前端互動主要嵌在 `src/index.ts` 的頁面字串內；TypeScript 的 Hono JSX 設定不代表本專案使用 React。維持現有路由風格，避免把文件整理延伸成框架遷移。

## 修改前後的工作方式

1. 讀取相關程式、[專案概覽](../project-overview.md)與 [AGENTS.md](../../AGENTS.md)。
2. 說明現況、問題、受影響檔案與短計畫。
3. 做最小有用變更；重複性結構問題先提出重構方案。
4. 按受影響範圍驗證，記錄實際結果與未測限制。
5. 同步 README 或所屬手冊；把當次實作、驗收與發布證據寫成有日期的報告。

功能說明、操作指令與歷程證據的分工見[文件維護規範](../history/documentation-reorganization-2026-10-13.md)。本地技能與輔助文件見[開發工具索引](agent-tools.md)。

## 驗證方式與預期結果

### 一般程式修改

```bash
npm run build
git diff --check
```

預期建置成功，diff 無空白錯誤。API 或頁面變更再用本地預覽測試完整受影響流程，包含 loading、錯誤、空資料、快速切換條件與返回結果。

首頁／地圖修改需檢查桌機與手機選站、轉乘節點明確選碼、確認／取消、焦點恢復；分析修改需確認表格與圖表同範圍、缺值不補零、舊回應不覆蓋新條件。

### 固定推薦分數回歸

若本地已匯入真實 `2026-01` 並啟動 port 3000 預覽：

```bash
python3 scripts/verify_recommend_baseline.py --base-url http://localhost:3000
```

固定條件為 `BL11 → night → food`、`year=2026&month=1`，預期依序：

| 名次 | 站碼 | 排序分數 |
|---|---|---|
| 1 | BL12 | 0.79 |
| 2 | R11 | 0.40 |
| 3 | BL10 | 0.37 |
| 4 | BL08 | 0.36 |
| 5 | BL18 | 0.36 |

以上基準適用於只用真實代表站正規化的版本。可用 Node 24 執行 `node scripts/test_network.mjs`，不需 D1 即可驗證 136 個站碼間的成本與支線、轉乘案例。見[固定路網成本](../research/recommendation-method.md#固定路網成本)。

同一腳本另對最新月份做基本檢查，只確認真實資料、成功回應與筆數，不比對上述固定分數。沒有真實 2026-01 的本地庫不符合這項基準的前提，不應把合成推薦結果拿來驗收。

### 個人化推薦與靜態檔

首頁和站點頁在瀏覽器裡計算，API 的 `model=trial` 也用同一份 `src/lib/trial.ts`。上面的 API 基準沿用不帶 model 的 fixed。用以下指令驗證。`test_trial.mjs` 和研究頁對舊 API 的核對要有本機資料庫 `scripts/output/corrected-20261222-119.nosync/`，它沒有放進 repo。沒有時，`test_study.mjs` 會略過那一段，`test_trial.mjs` 不能執行：

```bash
node scripts/test_trial.mjs
node scripts/test_home.mjs       # 首頁計算和階段 2 一致，生成檔是最新的
node scripts/test_study.mjs      # 研究頁的數字和舊 /analytics API、numpy 結果一致
node scripts/test_pages.mjs      # 站點頁、城市的一天、推薦方法和頁尾標示，中英文
```

首頁程式在 `src/home/`：`page.ts` 是 HTML，`engine.ts` 計算，`map.ts` 畫路線圖，`client.ts` 處理操作，`shared.ts` 是四頁共用的站名搜尋、讀檔和頁間連結（`pageLinks`），`menus.ts` 是四頁共用的車站欄位和下拉選單：768px 以上從欄位展開清單，以下從畫面下方滑上面板。主選單在 `page.ts` 的 `menu()`，用瀏覽器內建的 popover，768px 以下收進右上角。過場動畫都在 `home.css`，使用者設定減少動態效果時會關閉。`page.ts` 也有其他三頁共用的頁首和頁尾，樣式在 `public/static/pages.css`。研究頁在 `src/study/`：`page.ts` 是 HTML，`map.ts` 畫圓，`charts.ts` 算刻度，`example.ts` 列出一次推薦的算式（數字來自首頁的 `engine.ts`），`client.ts` 處理資料和操作。迴歸和比較的句子在 `src/lib/arrivals.ts`。推薦方法在 `src/method/page.ts`，沒有程式。站點頁在 `src/station/`，城市的一天在 `src/city/`，兩頁共用 `src/lib/heat.ts` 計算時段熱度和畫山稜。畫面上的字和英文版見[英文版說明](english.md)。改完要重新產生 `public/static/` 的 `home.js`、`study.js`、`city.js` 和 `station.js`：

```bash
node scripts/build_home_js.mjs
npm run build:site               # 發布用的完整網站，輸出到 scripts/output/site.nosync，不碰 dist/，並核對檔案清單
```

`scripts/test_home_browser.py`、`test_study_browser.py` 和 `test_pages_browser.py` 在真的瀏覽器裡驗收，用法寫在檔案開頭。`test_home_browser.py` 最後加 `en`、`test_pages_browser.py` 最後加 `english` 或 `enstudy`，測的是英文版。三支都直接測發布資料夾，裡面沒有 Functions。不要用 4190 埠，瀏覽器會封鎖。

新月份用 `npm run update:month` 加入，從下載到測試都自動完成，見[每月更新](../operations/monthly-update.md)。累積資料的第一個月和最新月份在 `src/data/month.json`，由這個指令更新。累積資料在 `public/data/total/`，由 `scripts/export_total.py` 產生，見[累積資料](../operations/static-data-2026-12-22.md#累積資料)。`python3 scripts/test_update_month.py` 是它的離線測試。`public/data/station-info.json`、`station-info-en.json` 和 `src/data/map-layout.json` 由 `scripts/export_station_info.mjs`、`scripts/export_map_layout.mjs` 產生。

`model=diverse` 和 `places=1` 是舊的實驗，程式碼保留但頁面不使用。它們需要的地點資料沒有公開，repo 裡的 `nearby-v9.json` 和 `preference-snapshot.json` 是空的。

### D1 成本檢查

`python3 scripts/test_d1_budget.py` 測試額度不足、過期、覆蓋率與月度對帳。詳見 [D1 額度檢查](../operations/d1-budget.md)。新版遠端月匯入須先人工核對帳戶額度，不會自動套用 migrations。

### 月份流程的隔離測試

```bash
python3 scripts/test_monthly_import_cost_guard.py
python3 scripts/test_check_latest_od_month.py
```

兩支測試使用本機檔案與模擬請求，涵蓋 CSV 邊界、R01、OD 守恆、重複及部分匯入攔截、workflow 隔離與 HTTP 錯誤重試。要用真實月檔做離線驗證，可直接執行下列命令，輸出放在新目錄。

```bash
python3 scripts/verify_local_od.py --output "$(mktemp -d)" scripts/output/raw-cache/od_202507.csv
```

正式資料若另行核准變更，仍須執行相應的月／年／連假 parity。

### 測試資料工具

`build_year_fixture.py`、`build_holiday_fixture.py`、`build_compact_holiday_fixture.py`、`build_remote_smoke_fixture.py` 會建立測試資料，僅用於本地或可拋棄的測試 D1。`fix-station-ids.mjs` 是資料修正工具，使用前需檢查執行目標與實際 SQL；它不是網站使用步驟。

**正式 `mrt-rank-db` 保存真實資料，不可用 fixture 驗證破壞性操作。** `--remote` 不是普通本地測試旗標；正式操作改讀[資料維運](../operations/data-maintenance.md)與[部署手冊](../operations/deployment.md)。
