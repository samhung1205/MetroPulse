# API 參考

> 文件類型：現行介面參考。整理日期：2026-10-13。依 `src/routes/` 核對；範例使用完整網址，避免把相對網址直接交給 curl。

[文件總覽](../README.md)｜[研究與推薦方法](../research/recommendation-method.md)

> **新版網站沒有 API。** 2026 年 12 月起網站改成純靜態檔，`/api` 回 404，資料直接讀 `/data/` 的 JSON，格式見[靜態檔說明](../operations/static-data-2026-12-22.md)。以下是保留在 repo 裡的舊版程式碼，只能在本機執行。

## 基本規則

本地 `dev:sandbox` 為 `http://localhost:3000`。下列端點皆為 GET、回傳 JSON；呼叫者需同時檢查 HTTP status 與 `success`。

站碼請由 `/api/stations` 取得，不自行推測。推薦使用 `time_period`，真實分析使用 `period`；兩者值相同但參數名稱不同。

六時段：`morning_peak`、`morning`、`noon`、`afternoon`、`evening_peak`、`night`。

六偏好：`all`、`attraction`、`food`、`shopping`、`nightlife`、`family`。

`GET /api` 提供端點摘要，但目前摘要尚未列出所有後來新增的時間範圍端點；完整清單見本文件。

## 核心推薦

```text
GET /api/recommend?from=&time_period=&preference=&model=&places=&top_n=&data_mode=&range_type=&year=&month=&event_key=
```

| 參數 | 必填／預設 | 行為 |
|---|---|---|
| `from` | 必填 | 出發站碼，例如 `BL11` |
| `time_period` | 必填 | 六時段之一 |
| `preference` | 預設 `all` | 六偏好之一 |
| `model` | 預設 `fixed` | 推薦詳情指定 `trial`，選「不限」時偏好取五種分數的平均。使用合成資料時一律用 fixed。本機首頁不呼叫 API，在瀏覽器用同一份公式計算。`diverse` 保留但頁面不使用。其他值回 400 |
| `places` | 預設省略 | 僅字串 `1` 開啟，須搭配 `model=diverse` 且實際使用真實旅運。其他情況不附清單 |
| `top_n` | 預設 5 | 請使用 1～20 的整數；程式會限制數值範圍 |
| `data_mode` | 預設 `auto` | `auto`／`real` 嘗試真實資料；`synthetic` 使用既有資料 |
| `range_type` | 預設 `month` | `month`、`year`、`holiday` |
| `year`、`month` | 月模式選填，必須成對 | 兩者都不給時取最新月份；指定月份不存在回 404 |
| `year` | 年模式必填 | 必須有完整計算的年度；不可帶 `month` |
| `event_key`、`year` | 連假模式必填 | 事件需登錄且範圍完整；不可帶 `month` |

合成資料沒有月份／年度／連假概念。`synthetic` 不可與指定年月、年模式或連假模式併用，會回 400。

`real` 或明確指定範圍時缺少真實 PR 回 404。只有未指定範圍的 auto 可以在沒有真實 PR 時退回展示資料。請檢查 metadata，不要只根據送出的 `data_mode` 判斷來源。非列舉 `data_mode`、非整數 `top_n` 等格式的驗證仍有邊界限制；呼叫者應使用上述有效值。

### 可直接執行的範例

```bash
# 最新已匯入月份
curl 'https://metro-go.pages.dev/api/recommend?from=BL11&time_period=night&preference=food&top_n=5'

# 固定月份
curl 'https://metro-go.pages.dev/api/recommend?from=BL11&time_period=night&preference=food&year=2026&month=1'

# 完整年度
curl 'https://metro-go.pages.dev/api/recommend?from=BL11&time_period=night&preference=food&range_type=year&year=2025'

# 已完整計算的連假
curl 'https://metro-go.pages.dev/api/recommend?from=BL11&time_period=night&preference=food&range_type=holiday&event_key=lunar-new-year&year=2025'
```

固定範例的年份需有資料；最新可用選項由清單端點確認，文件不保證所有歷史範例永遠存在。

### 成功回應的主要欄位

| 欄位 | 說明 |
|---|---|
| `query` | 確認後的出發站、時段、偏好、Top N |
| `recommendations[]` | `rank`、`station`、`total_score`、`score_breakdown`、`reasons`、`tags`、`trip` |
| `recommendations[].trip` | 固定路網估算。含 `station_count`（搭乘區間數）、`transfer_count`（換線或站外銜接次數）、`outside_transfer`（是否含站外銜接）、`cost_score`（原始成本點數）及 `label`。無路網資料為 null，無車程預測。 |
| `score_breakdown` | 熱門度、連結、偏好、成本；各含 `raw`、`normalized`、`weighted`、`weight`。trial 的 `popularity` 是時段熱度，`connectivity` 是特別常去，資料不足時 `raw` 為 null |
| `recommendations[].flow_status` | observed 有正流量、no_origin 缺出發紀錄、no_pair 缺此站對、synthetic 展示資料。缺紀錄時連結分數 0 僅表示不加分 |
| `metadata.model`、`profile_version` | 實際採用的 fixed、diverse 或 trial。地點快照日期，只有 diverse 有值 |
| `metadata.eligible_stations` | trial 才有值：偏好達 0.6 的站數，不含起站。不足 `top_n` 時只回傳符合的站 |
| `recommendations[].nearby` | 地點實驗每站最多三個地點。空陣列表示沒有符合條件的資料，未啟用時省略欄位 |
| `recommendations[].place_evidence` | diverse 指定偏好的前五名回傳 count、hours_known、base_rank、max_overlap、selection_score。第一名不調整，後續重疊未知為 null，按 1 扣分 |
| `metadata.origin_flow_available` | 該時段是否有此起站的正流量，合成模式為 null |
| `metadata.weights`、`gamma` | 推薦權重與研究 gamma |
| `metadata.total_stations_evaluated` | 本次候選筆數，不是固定 118 |
| `metadata.data_source` | `real` 或 `synthetic`，不代表逐欄來源保證 |
| `metadata.data_month`、`data_year`、`data_month_num` | 真實月度來源；年度／連假時不使用月欄位冒充 |
| `metadata.range_type`、`range_label` | 真正使用的範圍種類與顯示名稱；無確認範圍可為 null |
| `metadata.range` | 年度／連假的識別、起訖日、天數、完整性；月模式為 null |

本機範例為 `/api/recommend?from=BL11&time_period=night&preference=food&model=diverse&places=1`。附加清單不改排名，也不新增 SQL。新版 `recommendations[].nearby[]` 欄位如下。

| 欄位 | 說明 |
|---|---|
| `source`、`source_id`、`osm` | 來源為 osm 或 tourism。跨來源使用 source_id，osm 僅地圖物件有值，觀光署記錄為 null |
| `name`、`category`、`kind`、`cuisine` | 名稱、偏好大類、中文類型、最多兩個中文餐飲細類。其餘或未知為空陣列 |
| `nearest_exit_m`、`exit_code` | 最近出口直線公尺與字串編號，保留 M6、1A 等格式。未編號為 null |
| `exit_position`、`position` | 出口與地點座標，順序均為 [緯度, 經度]。缺任一座標不顯示導航。API 不呼叫外部地圖 |
| `opening_hours`、`hours_status` | 時間文字或 null。overlap 表示一般週部分時段有重疊，unparsed 為未判讀，unknown 為未提供。即時營業需另行確認 |

diverse 的 `total_score` 是基礎分。請依 rank 呈現。指定偏好的 diverse 會從基礎分前 15 名依序挑前五，超過五名的請求將其餘候選按基礎分接在後面。「不限」取五類地點平均，不重排。固定版保留原回歸基準。

結果摘要應取 metadata 中確認後的範圍，不使用仍可編輯的表單草稿。

## 站點與既有 PageRank

| 端點 | 參數／預設 | 回應與來源 |
|---|---|---|
| `/api/stations` | `search` 或 `line`；搜尋優先 | `count`、`stations` |
| `/api/stations/:id` | 路徑站碼 | `station`、`tags`；不存在回 404 |
| `/api/recommend/options` | 無 | 站點、時段、偏好與權重 |
| `/api/pagerank` | `time_period=afternoon`、`top_n=10` | `rankings`，既有 `pagerank_scores`，不是月度真實資料 |
| `/api/pagerank/periods` | 無 | 六時段選項；不需 D1 |
| `/api/pagerank/:stationId` | 路徑站碼 | 該站既有各時段 `scores` |
| `/api/station-detail/:id` | 選填 `year`＋`month`；或 `range_type=year|holiday`、`year`，連假另帶 `event_key` | 基本資料（含 `same_station_ids`）、PR 時序、偏好、流入／流出連結與 metadata |

詳情預設讀月份真實資料 `real_pagerank`／`real_od_flow`——與推薦 API、分析頁同一份資料；帶 `year`＋`month` 用該月，否則用最新已匯入月份。年度／連假成功時用 `range_*`。三種範圍都會解析同名代表站碼（如 `R10` → `BL12`，記在 `metadata.data_station_id`），代表站碼的標籤也一併沿用。範圍失敗時退回 `pagerank_scores`／`transition_matrix`（研究初版樣本），站點基本資料仍保留，原因在 `metadata.range_error`；前端須依來源與錯誤決定哪些證據可以呈現，不能把 fallback 資料冒稱同一範圍。

## 真實資料清單

| 端點 | 說明 |
|---|---|
| `/api/analytics/months` | `months`：依年月倒序的已匯入月份 |
| `/api/analytics/latest` | `has_real_data`；有資料時另回 `latest` |
| `/api/analytics/years` | `years`：只列 `is_complete=1` 的年度 |
| `/api/analytics/holidays` | `events`：依事件分組，只列已完整計算的連假實例 |

**`/holidays` 不會列出所有已登錄但未計算的年份。** 同事件所有年份的完整／缺失狀態需查 `/holiday-comparison`。

## 真實 PageRank 排名

```text
GET /api/analytics/pagerank?range_type=&year=&month=&event_key=&period=&top_n=
```

預設 `range_type=month`、`period=morning_peak`、`top_n=20`，數量上限 100。建議提供有效正整數。

- 月份：完整提供 `year`／`month` 時讀該月 `real_pagerank`；任一缺少時，程式會使用最新月份。指定但沒有資料的月份可能回成功空清單；這與推薦端點的月份 404 契約不同。
- 年度：提供 `range_type=year&year=YYYY`，讀完整年度的 `range_pagerank`。
- 連假：提供 `range_type=holiday&event_key=...&year=YYYY`，讀完整連假的 `range_pagerank`。
- 年度／連假不存在或未完整時回 404，可附 `coverage`。分析端點不像推薦端點那樣全面驗證額外參數組合；請只帶該模式需要的參數。

回應包含 `query`、`data_source`、`rankings`；年度／連假另有 `range`。非有效 `range_type` 目前可能落入月份路徑，呼叫者不要依賴此行為。

## 月度流量、單站分數與趨勢

| 端點 | 參數 | 說明 |
|---|---|---|
| `/api/analytics/flow` | 必填 `from`；選填年月、`period`（晨峰）、`top_n`（15，上限 50） | 月度起站 OD，回 `flows` |
| `/api/analytics/station-pr` | 必填 `station`；選填年月 | 月度單站六時段 PR，回 `pr_by_period` |
| `/api/analytics/trends` | 必填 `station`；`period` 預設晨峰 | 所有已匯入月度 `trends` 與補齊缺月的 `calendar` |

`flow`／`station-pr` 的年月任一缺少時使用最新月份；這些端點沒有年度／連假模式。`calendar` 從首筆至末筆有資料月份補齊，缺月為 `has_data=false`、`pr_value=null`、`pr_rank=null`，不能轉為零或插值。

## 歷年同連假比較

```bash
curl 'https://metro-go.pages.dev/api/analytics/holiday-comparison?event_key=lunar-new-year&period=night&station=BL11'
```

`event_key`、`station` 必填，`period` 預設晨峰並驗證六時段。沒有事件回 404；成功回 `query`、`event` 與按年排列的 `years`。

| 每年 `status` | 意義 |
|---|---|
| `complete` | 範圍完整、站點可解析；仍需檢查 PR 是否為 null |
| `not_materialized` | 事件已登錄，尚無對應範圍計算狀態 |
| `incomplete` | 已計算覆蓋但資料不完整 |
| `unavailable` | 範圍完整，但該站無可解析資料 |

每年另有假期日期、實際／預期天數、原因與來源。完整資料的 `flow` 提供 `outbound_total`、`inbound_total`、`outbound_avg_daily`、`inbound_avg_daily`。每日平均除以假期天數；只統計指定時段。

## 錯誤處理與邊界

| HTTP 狀態 | 常見情境 |
|---|---|
| 400 | 推薦缺參數或時段／偏好／範圍無效；年月組合衝突；連假比較缺條件 |
| 404 | 站點不存在、指定推薦月份不存在、年度／連假未可用 |
| 500 | 未分類執行錯誤；分析路由多數 DB 錯誤使用此狀態 |
| 503 | D1 binding 缺失；使用共用錯誤 helper 的路由偵測 schema／SQLite 錯誤 |

不是每個端點的參數驗證與錯誤格式都完全一致。本文件如實區分現有行為；需要強化契約時應另案修改程式與測試。回應中的維修提示不等於可以直接對正式 D1 重跑 seed 或 schema 變更，正式操作仍遵守維運手冊。

實作來源：[推薦](../../src/routes/recommend.ts)、[分析](../../src/routes/analytics.ts)、[詳情](../../src/routes/station-detail.ts)、[站點](../../src/routes/stations.ts)、[既有 PageRank](../../src/routes/pagerank.ts)。
