# 資料維運手冊（舊版網站的 D1）

> **新版網站不讀 D1，更新月份請看[每月更新](monthly-update.md)。** 遠端匯入和清理都已暫停，下面的流程只留作參考，不要執行。

> 整理日期：2026-10-13。正式 D1 保存真實旅運資料。下方指令是操作說明，本次文件整理沒有執行遠端寫入或清理。

[文件總覽](../README.md)｜[開發指南](../development/README.md)｜[部署手冊](deployment.md)｜[資料歷程報告](../data/README.md)

## 環境與資料表

正式資料庫為 `mrt-rank-db`，網站 binding 為 `mrt_rank_db`。演練限已確認隔離的本機環境，其他庫名不保證安全。不要將 fixture 寫入正式庫。

| 資料表 | 角色 | 保留方式 |
|---|---|---|
| `stations`、`station_tags`、`travel_costs` | 站點、偏好與交通估計 | 保留；非 retention 的刪除對象 |
| `pagerank_scores`、`transition_matrix` | 既有展示／合成軌道 | 保留，沒有月份概念 |
| `data_months` | 已匯入月份索引 | 永久保留 |
| `real_od_flow`、`real_pagerank` | 月度相容資料，現有月份 API／趨勢讀取來源 | 永久保留 |
| `daily_od_flow` | 逐日 × 六時段 OD；產生月度範圍與連假、檢查全年覆蓋 | 18 個月窗口，人工清理 |
| `range_od_flow`、`range_pagerank` | 月／年／連假預先聚合與計算結果 | 永久保留 |
| `date_ranges` | 範圍日期、覆蓋天數、計算時間與完整性 | 永久保留 |
| `holiday_events` | 人工登錄的連假名稱、日期、年份與來源 | 永久保留，假期名冊唯一依據 |

`range_id` 格式：`month:YYYY-MM`、`year:YYYY`、`holiday:<event_key>:YYYY`。線上服務不直接掃描 `daily_od_flow`：月模式仍用 `real_*`，年度／連假用 `range_*`。

### D1 與 R2 的分工

D1 是唯一正式查詢路徑。R2 bucket `metropulse-raw-od-archive` 保存原始 CSV 與來源追溯資料，不供 deployed Worker 即時讀取。

ETL 的 manifest 保存來源 URL、年月、讀取／匯入時間、列數、日期覆蓋、SHA-256、檔案大小與 R2 上傳資訊；物件路徑為 `raw/YYYYMM/od_YYYYMM_<sha256前16碼>.csv`。上游 `Content-MD5` 僅供追蹤，不作為此專案完整性依據。

### 任何正式操作之前

先閱讀 [D1 成本與額度檢查](d1-budget.md)。最新本機匯入器與 workflow 在 D1 查詢前會先檢查指定月份的帳戶快照。缺少資料、時間過期或預留不足會以 D1_BUDGET_BLOCKED 停止。未取得本期數字前不要執行下方正式命令。此保護不涵蓋獨立執行的查詢、清理、R2 或直接 Wrangler 指令。

## 查詢當前狀態

需要正式逐日覆蓋與清理範圍時，以下是唯讀／預覽指令，但仍可能掃描大量列：

```bash
python3 scripts/backfill_status.py --remote --db-name mrt-rank-db
python3 scripts/retention.py --dry-run --remote --db-name mrt-rank-db
```

2026-09-19 的歷史快照為：月份 2025-01～2026-08、完整年度 2025、逐日明細 2025-03-19～2026-08-31。2025 春節、228、兒童清明、端午、中秋、國慶皆已完整；2026 春節、228、兒童清明、端午已完整，中秋／國慶僅有 metadata。這些日期不會自動隨文件整理日期更新。

## 每月新資料標準流程

> 以下是舊版網站（D1）的流程。新的靜態網站改用[每月更新](monthly-update.md)，不執行 `monthly-data-import.yml`。

| 階段 | 觸發方式 | 寫入範圍 |
|---|---|---|
| 官方新月份發布偵測 | `monthly-data-check.yml` 每月 1、15 日台北時間 11:00，也可手動執行 | 只讀網站首頁的月份與官方 CSV HEAD；網站落後時建立 Issue 提醒 |
| 正式匯入 | 人工在 GitHub Actions 觸發 `monthly-data-import.yml` | D1／R2；正常流程只接受全新月份 |
| 保留政策清理 | 人工 dry-run、複核、取得書籤，再 purge | 只刪 `daily_od_flow`，不接自動排程 |

可用性偵測的網路逾時、連線錯誤或 HTTP 408／429／500／502／503／504，最多三次嘗試，每次逾時 20 秒，重試等待 2／4 秒。404 表示 CSV 尚未發布；永久錯誤與重試耗盡回 `RESULT=ERROR`、非零退出。此重試只適用於唯讀偵測，不重跑正式匯入。

### 原始檔檢查與版本差異

2026 年 12 月的本機對帳修正五個帶線別站名與分塊解碼。逐日與月表使用同一個解析器，兩者相等仍可能同時漏資料。先用 `verify_local_od.py` 檢查本機原檔。這支工具沒有下載、封存、部署或資料庫操作。

匯入器保留原有重複匯入預檢，並在產生 SQL、R2 上傳及 D1 寫入前檢查下列項目。新的 manifest v4 記錄 `period_passengers`（逐時段 raw、daily、monthly 人次）及 `r01`（origin、destination、first_day、last_day）。舊版 manifest 不會自動更新。

- 欄位、數值、六時段內日期與編碼須正確。有 Content-Length 時核對接收位元組。遇到六時段正流量未識別站名（OD_UNKNOWN_STATION）即停止，核實名稱與代表站碼後再處理。
- 每天需具備六時段正流量，逐時段核對映射前人次、逐日與月總量，並逐對驗證月 OD 等於逐日回加。缺日或缺時段會出現 OD_INCOMPLETE_MONTH。
- **恢復正式匯入前要先處理站碼版本。** 2026-12-22 起匯入程式把新北投記為 `R22A`（119 站），正式庫仍是併入北投的 118 站。直接匯入新月份會讓兩種定義混在一起，月度驗證也會用 119 站檢查。`scripts/d1_budget.py` 的估算仍用 118 站。
- 廣慈／奉天宮 R01 已在既有代表站碼中。2026 年 8 月記錄部分營運月，2026 年 9 月起整月任一方向零人次會出現 OD_R01_MISSING。先查原檔、站名或資料供應範圍，不得補造人次。

要區分缺少來源與可修復漏計。原檔沒有的環狀線抵達紀錄不可透過重匯恢復。

**歷史修正尚未發布。** 若要規劃正式修復，先在本機列出受影響月份、逐日保留區間、年度與連假，估算讀寫量、索引成本與儲存量。未確認費用及取得人工核准前，維持離線。不得將試驗 SQL 寫入正式庫或以正常月工作流覆寫舊月。年資料必須由十二個月的 OD 加總後重算 PageRank，連假需完整逐日資料。已完成範圍的保護、破壞性操作前 dry-run、立即擷取復原書籤與逐層驗證規則不變。

### 使用 GitHub Actions 匯入

1. 確認 Issue 提醒的月份、官方資料可用性與 D1 目標狀態。
2. 在 repository 的 Actions 選擇 **Production Monthly Data Import**，按 **Run workflow**。
3. 輸入四位數 `year`、1～12 的 `month` 與已重新核對的 `d1_account_usage` JSON。選填 `holiday_event_key` 僅用於日期已登錄、所需月份皆已匯入且尚待計算的連假。
4. 執行後檢查各步驟與摘要；完成後人工關閉該月份 Issue。

流程依序為：本機帳戶額度檢查 → 月份 preflight → 下載／解析 → R2 封存嘗試 → D1 匯入 → 月度 parity → 年度 materialize → 年度 parity → 選填連假 materialize／parity → 建置 → 本地 Worker 連正式 D1 的回歸與基本功能檢查。

workflow 需要 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` repository secrets。現有設定說明要求專用 D1／R2 權限，不使用 Global API Key；缺憑證會中止。所有正式月份匯入使用同一 `production-monthly-import` concurrency group，`cancel-in-progress: false`，後到的執行等待，不取消已在寫入的工作。

**封存成功要另查 manifest／log。** 現有 ETL 若 R2 上傳失敗會記錄 `r2_upload_status=failed`，仍可能繼續完成 D1 匯入；workflow 也沒有獨立的 R2 成功檢查。Actions 成功不能單獨當作原始 CSV 已可靠封存的證明。

### 重複月份與失敗處理

下載、R2 與 D1 大量寫入之前，preflight 會檢查月度索引、逐日、範圍與 `real_*` 的資料足跡：

| 狀態／標記 | 下一步 |
|---|---|
| `ABSENT`、`NEW IMPORT` | 沒有月份足跡，正常匯入可繼續 |
| `MONTH_ALREADY_IMPORTED` | 完整月份已存在，非零中止；不要重寫 |
| `MONTH_IMPORT_STATE_CONFLICT` | 部分／不一致狀態，非零中止；先人工調查 |

若 D1 匯入成功但後續驗證失敗，重跑整個 workflow 會在 duplicate preflight 停止。先處理實際失敗步驟，不用 maintenance 旗標繞過保護，也不把 workflow 重跑當成資料復原。

### 手動執行同一流程

遠端執行需先匯出 `D1_ACCOUNT_USAGE` 環境變數，格式見[額度檢查](d1-budget.md)。一般新月份產生的 SQL 僅含 INSERT，不會清空舊月或覆寫重複鍵。遠端月匯入也不再自動執行 migrations。未套用必要結構時請停止，另行規劃變更。以下指令任一步失敗就停止，不能繼續執行下游驗證與重算。

以下範例以終端機變數表達**待人工確認的全新月份**；請改成實際目標，不要照抄已存在月份重匯。

```bash
set -e
IMPORT_YEAR=2026
IMPORT_MONTH=9
python3 scripts/import_od_data.py --year "$IMPORT_YEAR" --month "$IMPORT_MONTH" --apply-remote --db-name mrt-rank-db --archive-to-r2
python3 scripts/verify_range_parity.py --year "$IMPORT_YEAR" --month "$IMPORT_MONTH" --remote --db-name mrt-rank-db
python3 scripts/materialize_year_range.py --year "$IMPORT_YEAR" --remote --db-name mrt-rank-db
```

若年度回報完整，執行 `verify_year_parity.py` 的正常模式；若資料尚未到齊，只更新不完整狀態，則加 `--expect-incomplete` 驗證。連假亦按相同原則處理：

```bash
python3 scripts/materialize_holiday_range.py --event-key mid-autumn --year "$IMPORT_YEAR" --remote --db-name mrt-rank-db
python3 scripts/verify_holiday_parity.py --event-key mid-autumn --year "$IMPORT_YEAR" --remote --db-name mrt-rank-db
```

連假範例前提為事件已登錄且所有天數、時段已到齊；不完整時驗證需加 `--expect-incomplete`。不要對已完整且永久保留的年度／連假例行重算。

最後以已啟動、連正確資料庫的 HTTP 服務執行 `verify_recommend_baseline.py --base-url <實際網址>`。可查公開正式站；但尚未部署的程式需使用 workflow 已採用的本地 Worker → 正式 D1 檢查方式，避免測到舊版程式。

## 年度與連假的聚合規則

- 年度完整性檢查涵蓋全年每一天、每個既有時段；12 個月 OD 範圍也必須存在。
- 年度 OD 加總來自月度 `range_od_flow`，按 period 分批；**不改為整年逐日大掃描，不平均月度 PR**。
- 連假從 `holiday_events` 取日期，再加總逐日 OD；不以月份結果冒充連假。
- 不完整時不寫入範圍 OD／PR，只在有資料的情境記錄覆蓋狀態。
- 已完成範圍不得被不完整重算結果降級。逐日明細被清理後，腳本 guard 會對可偵測的降級情況非零中止；營運規則始終是保留完成範圍，不例行重算。

## 既有月份維護重匯

`--maintenance-reimport` 是獨立的人工維護操作，不在正常 workflow 中。它先 DELETE 再 INSERT，兩次呼叫不具單一檔案原子性；後續失敗可能留下需要復原的狀態，完成後強制核對列數。

執行前需：確認既有狀態與修正原因、來源 CSV／checksum、受影響年度／連假聚合、預覽實際刪除範圍並留存結果、人工核准，以及緊接操作前的新 Time Travel 書籤。不要把這個旗標加到新月份流程或自動重試。

歷史原因與復原實驗見[Phase 2C 報告](../data/temporal-phase2c-foundation.md)。現在修改既有月資料不會自動保證所有衍生年度／連假同步更新，須另制定驗證與復原計畫；本手冊不把正常月匯入範例延伸成無條件重匯指令。

## 18 個月資料保留與人工清理

只清除 `daily_od_flow`，保留 `range_*`、`date_ranges`、`holiday_events`、`real_*`、`data_months` 與站點資料。窗口依執行日期往前推 18 個月，並非固定刪到某月。

1. 先執行預覽，確認 cutoff、候選日期／列數、未完整範圍風險與永久表快照。
2. 人工複核；登錄但未完整連假、相關年度（含從未 materialize）會阻擋涵蓋日期的清理。應先完成聚合或明確處理保留決策。
3. **立即在執行前**取得新 Time Travel 復原書籤並留存輸出。
4. 才執行分批 purge，最後確認永久聚合與 API 仍可查。

```bash
# 步驟 1：只預覽
python3 scripts/retention.py --dry-run --remote --db-name mrt-rank-db

# 步驟 3：人工複核後，立即取得復原書籤
npx wrangler d1 time-travel info mrt-rank-db

# 步驟 4：人工核准、書籤留存後才執行
python3 scripts/retention.py --purge --remote --db-name mrt-rank-db --batch-days 7
```

預設每批 7 天，批次獨立提交；中途失敗可依剩餘範圍重跑。避免單一整窗大 DELETE 造成 D1 CPU limit（歷史 code 7429）。`--acknowledge-unmaterialized-ranges` 會覆寫保護，只能在獨立、明確決策後使用，不能預設或排程傳入。

**`--purge` 永不接無人排程。** schema 變更、大 DELETE 與其他正式破壞性操作同樣需要先有 dry-run／預覽及新的復原書籤。retention dry-run 可以排程，但不替代人工判斷。

清理後，舊月份／年度／連假查詢持續使用永久聚合；舊逐日資料不在時，原本依賴逐日掃描的 parity 可能不再符合驗證前提。保留清理前證據並做永久表快照與 API 檢查，不為了重跑驗證就重新匯入所有歷史。

## 驗收工具與預期結果

| 腳本 | 預期／用途 |
|---|---|
| `verify_range_parity.py` | 月度新舊結果、全站 PR 與獨立逐日加總，6/6 PASS |
| `verify_year_parity.py` | 年度範圍、逐月獨立逐日總量與全站 PR 正確 |
| `verify_holiday_parity.py` | 連假範圍、OD 加總與全站 PR 正確 |
| `verify_recommend_baseline.py` | 固定 2026-01 分數回歸與最新月份基本功能檢查 |
| `backfill_status.py` | 實際逐日覆蓋；保留清理後較舊月份不再有全日明細是可能的預期狀態 |
| `retention.py --dry-run` | 清理影響範圍與範圍保護，不刪資料 |
| `test_monthly_import_cost_guard.py` | 隔離測試新月／重複／部分狀態與 workflow 約束 |
| `test_check_latest_od_month.py` | 隔離測試唯讀網路重試與錯誤處理 |

正確性基準：OD 整數流量精確守恆、每個時段 PR 覆蓋 119 個代表站（舊資料為 118）、`pr_value` 總和約 1、`pr_rank` 是 1～119 完整排列（舊資料為 118）、完成範圍不被靜默降級。月度 `date_ranges.is_complete` 歷史上沒有等同年／假期的完整性契約，不能僅以該旗標推斷月匯入是否完整；要結合逐日覆蓋與 parity。

實作來源：[ETL](../../scripts/import_od_data.py)、[年度聚合](../../scripts/materialize_year_range.py)、[連假聚合](../../scripts/materialize_holiday_range.py)、[保留政策](../../scripts/retention.py)、[發布偵測 workflow](../../.github/workflows/monthly-data-check.yml)、[正式匯入 workflow](../../.github/workflows/monthly-data-import.yml)。
