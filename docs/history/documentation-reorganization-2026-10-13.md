# 2026-10-13 文件整理報告

文件類型：整理紀錄與文件維護規範。日期：2026-10-13（Asia/Taipei）。

[文件總覽](../README.md)｜[歷程索引](README.md)｜[使用說明書](../../README.md)

## 目標與檢視範圍

把 README 整理成給使用者與專案作者閱讀的繁體中文使用說明書，另將開發、研究、API、維運與歷史證據分類。閱讀並核對頁面／API、推薦引擎、資料查詢、migration、種子資料、ETL／聚合／保留／驗證工具、建置部署設定與兩個月份 workflow 的責任與重要行為。

整理前有 **50 份專案自有 Markdown**：根目錄 3 份、歷史報告 33 份、技能參考與範本 6 份、隱藏技能入口 8 份。另找到虛擬環境依賴套件的 `LICENSE.md`，屬第三方授權，不納入專案文件改寫。`node_modules`、`dist`、`.git`、`.wrangler` 與虛擬環境不是文件搬移範圍。

既有技能入口與 AI 指令依工具用途保留原位置；此次工作是 Markdown 整理，沒有套用 UI 改版、正式部署或資料寫入技能。

## 整理結果

| 原本內容 | 現在位置／處理 |
|---|---|
| README 的網站功能與使用流程 | [使用說明書](../../README.md)，依實際 UI 撰寫操作步驟 |
| 定位、技術架構、已完成與未來方向 | [專案概覽](../project-overview.md) |
| 本地環境、檔案結構與驗證 | [開發指南](../development/README.md) |
| API 清單與參數 | [API 參考](../reference/api.md) |
| PageRank、權重、正規化與資料限制 | [研究與推薦方法](../research/recommendation-method.md) |
| 正式表、monthly SOP、retention、R2／D1 | [資料維運手冊](../operations/data-maintenance.md) |
| 預覽、正式部署與發布檢查 | [部署手冊](../operations/deployment.md) |
| 原有 33 份報告 | 保留 `data`／`uiux`／`deployment` 路徑，加繁體中文標題、分類索引與歷史註記 |
| 英文 C 批報告 | 全文整理為繁體中文，英文另存[原文](uiux-batch-c-original.md) |
| 早期 PROJECT_CONTEXT | 根目錄保留精簡入口；完整現況進 `docs/`，早期英文[原文存檔](project-context-original.md) |
| 六份技能參考與範本 | 原路徑改為繁體中文，轉引現行手冊 |
| AGENTS 與隱藏技能入口 | 保留工具規則；AGENTS 補中文閱讀導覽，修正舊 README 章節指向 |
| 整理前 README 全文 | [原文存檔](readme-before-reorganization-2026-10-13.md)，保留重要過程與數字 |

未大規模改檔名或搬動既有報告，避免斷開程式註解與其他報告引用。透過新手冊與分類索引完成用途分流。

## 修正的時效與操作問題

1. README 原把月資料自動化列為未完成，與現有 workflow 不符。現在區分排程唯讀偵測、人工觸發正式匯入與永不自動化的 purge。
2. 全新本地資料庫先用 `bootstrap_db.py --local`，處理 `0003` 對種子資料的相依，不再把直接 migration → seed 當作乾淨環境的完整流程。
3. 固定五站／分數明確鎖定真實 `2026-01`；最新月份只做來源與筆數檢查，不把正常資料變化誤判回歸。
4. 明確區分月度 `real_*` 相容路徑與年度／連假 `range_*`；各 API 都不在即時請求掃描逐日表。
5. 補齊 `periods`、`latest`、`station-pr`、`years`、`holidays`、`holiday-comparison` 等端點，區分端點驗證、空回應與範圍契約差異。
6. 修正舊 README 對 `/holidays` 的描述：端點只回完整實例；同事件未完整／未計算年份由比較端點呈現。
7. 加入年度／連假操作與比較步驟，說明站點詳情月份證據的限制，不把 `real` 摘要當成全欄真實保證。
8. R2 封存目前屬記錄失敗但可繼續匯入的實作，手冊要求另核對 manifest，不將 Actions 成功冒稱封存成功。
9. 所有正式資料快照標示原驗證日期；沒有在本次重新宣稱 production 仍是 2026-08 最新月份。
10. 正式 schema／大 DELETE／purge 的 dry-run、人工複核、新 Time Travel 書籤與分批規則保留在現行手冊。

原報告內的矛盾不自行改成新的歷史事實。例如第 5B 批末段連假數量與詳細清單不同，索引指出需交叉核對；舊發布報告稱 AGENTS 為 gitignored，但本次 `git ls-files` 顯示已追蹤，也在工具索引說明差異。

## 原始 Markdown 涵蓋清單

根目錄三份為 [README](../../README.md)、[PROJECT_CONTEXT](../../PROJECT_CONTEXT.md)、[AGENTS](../../AGENTS.md)。

- 21 份資料報告逐一列於[資料索引](../data/README.md)。
- 10 份介面報告逐一列於[介面索引](../uiux/README.md)。
- 2 份發布報告逐一列於[部署索引](../deployment/README.md)。
- 6 份技能參考／範本與 8 份技能入口逐一列於[工具索引](../development/agent-tools.md)。

依賴環境的 `.venv/.../idna/LICENSE.md` 保持原樣；它不是專案研究或開發報告。隱藏技能的英文原文、frontmatter 與工具路徑保留，由中文索引解釋用途。

## 文件維護規範

### 現行手冊

README 專注「如何操作與理解結果」，不堆疊批次驗收日誌。現行架構、API、公式、環境與維運指令放入對應文件，互相引用；程式異動影響操作或契約時同任務同步更新。

使用繁體中文敘述；技術名詞首次提供中文與必要英文，站碼、參數、表名、路徑與指令保持精確，不翻譯識別碼。

### 歷史報告

新報告標註日期、類型、環境、版本／commit（可確認時）、目標、實際變更、驗證、結果、限制與後續工作。測試資料不寫成正式狀態；缺少證據就保留未知，不補造日期、commit、驗收或執行結果。

已被後續更新的內容加導覽或註記，原歷史數字、輸出、復原座標與限制保留。舊報告不是當前操作入口；未採用設計與 future backlog 不冒稱已支援。

### 工具與產物

`AGENTS.md` 留在根目錄，技能入口／資源保留原路徑。`PROJECT_CONTEXT.md` 在此工作區仍被 `.gitignore` 排除，現行重要背景因此另保存為可追蹤的 `docs/project-overview.md`，不改 `.gitignore` 政策。

大型 SQL、CSV、manifest、build 與本地 DB 沿用原有忽略規則，不為了整理文件加入版本控制。第三方授權原文不翻譯或移動。

## 驗證方式與範圍

檢查所有整理後 Markdown 的本地連結、頁內錨點與程式路徑；掃描現行手冊引用的 npm scripts、Python CLI 名稱／旗標；比對原始報告內容保留與三份原文存檔；執行 `git diff --check`。

這次沒有修改 runtime、推薦公式、資料、workflow 或 Cloudflare binding，沒有執行部署、正式匯入、purge，也沒有宣稱重新驗證歷史報告中的遠端結果。驗證只涵蓋文件與程式契約的一致性。

### 本次檢查結果

- 471 個本地文件／程式連結皆找到目標，沒有缺失。
- 20 個歷史原始碼行號錨點仍在對應檔案範圍內；行內容不宣稱與當時一致。
- 33/33 份原始報告內容保留；C 批翻譯以獨立英文存檔核對。
- 整理前 README 與背景原文完整保存，僅調整相對連結。
- 8 份技能入口與第三方授權檔維持原文。
- 現行手冊的 npm scripts 均存在；11 支 Python 工具的指令檔案、旗標與 `--help` 核對通過。
- `git diff --check` 通過；已追蹤的異動均為 Markdown。

未執行網站 build 或資料 parity：本次沒有修改程式與資料，文件檢查不冒稱 runtime 或正式資料再驗收。
