# 資料架構與維運歷程報告

> 本資料夾保存 2026-09 各階段的研究、設計、實作、演練與驗收證據。例行操作請讀[資料維運手冊](../operations/data-maintenance.md)，研究公式請讀[推薦方法](../research/recommendation-method.md)。

[文件總覽](../README.md)｜[歷程與整理索引](../history/README.md)

## 時間架構的演進

| 順序 | 報告 | 記錄內容 |
|---|---|---|
| 1 | [時間範圍功能初始稽核](temporal-capability-audit.md) | 初始月度／合成軌道、功能缺口與方法決策；已由後續實作更新 |
| 2 | [時間範圍架構設計](temporal-architecture-design.md) | 通用範圍設計與分階段計畫；部分提案仍未採用 |
| 3 | [第 1 階段：指定月份與趨勢缺月](temporal-phase1-implementation.md) | 指定年月、不靜默改月、缺月留空 |
| 4 | [第 2A 階段：逐日與月度範圍](temporal-phase2a-implementation.md) | 四張新表、日期保留、新舊資料等價驗證 |
| 5 | [第 2B 階段：遠端維運強化](temporal-phase2b-hardening.md) | seed 相依、匯入原子性、重匯逾時與規模量測 |
| 6 | [第 2C 階段：初始化、封存與保留](temporal-phase2c-foundation.md) | bootstrap、R2、manifest、maintenance 與 retention 基礎 |
| 7 | [第 3A 階段：年度推薦](temporal-phase3a-year-implementation.md) | 年度完整性、OD 重新聚合、API／UI；聚合路徑後來修正 |
| 8 | [第 3A.1 階段：年度完整性與證據](temporal-phase3a1-hardening.md) | 每日六時段覆蓋、詳情情境與站碼解析 |
| 9 | [第 3B 階段：連假推薦](temporal-phase3b-holiday-implementation.md) | 人工名冊、連假聚合與範圍選擇 |
| 10 | [第 3B.1 階段：歷年同連假比較](temporal-phase3b1-holiday-comparison.md) | 同事件跨年、總量／每日平均與缺失狀態 |
| 11 | [時間功能最終稽核](temporal-final-audit.md) | 完成範圍降級風險與稽核修正 |
| 12 | [發布前強化](temporal-release-hardening.md) | 固定回歸腳本、未 materialize 年度保護與隔離驗證 |
| 13 | [時間功能最終驗收](temporal-final-gate.md) | 本地／隔離環境、範圍與保留政策最終檢查 |

## 正式資料準備與完成證據

| 順序 | 報告 | 記錄內容 |
|---|---|---|
| 1 | [正式資料準備與隔離演練](production-data-preparation.md) | 官方月份探測、回補範圍、假期研究與真實月份隔離匯入 |
| 2 | [首次初始化計畫](production-initialization-runbook.md) | 首次建立與五批回補的當時計畫；不是現在重新初始化正式庫的指令 |
| 3 | [正式連假名冊研究](production-holiday-catalog.md) | 候選節日、來源與日期複核；登錄結果見第 5A 批 |
| 4 | [正式年度聚合修正](year-materialization-production-hotfix.md) | 改由月度 OD 分批加總，避免正式規模的整年逐日掃描 |
| 5 | [連假登錄與第 5A 批](production-batch5a-holiday.md) | 正式 metadata、2026-01 維護與 02～04 新月匯入 |
| 6 | [第 5B 批與回補完成](production-batch5b-final-backfill.md) | 2026-05～08 匯入、2026 端午與 20 月完成快照 |
| 7 | [正式資料最終驗收](final-production-data-gate.md) | 清理前月份／年度／連假驗收與唯讀檢查 |
| 8 | [2026-09 逐日資料清理](production-retention-purge-2026-09.md) | 分批修正、復原書籤、清理列數、永久聚合驗證 |

首次回補計畫的第 1～4 批不各自有獨立 Markdown 執行報告；現有證據散見初始化計畫、年度 hotfix、後續批次與最終驗收，不補造不存在的報告。

## 閱讀時的交叉檢查

- 早期「年度直接聚合逐日表」後來改為「加總月度 OD」，以年度 hotfix 與現行程式為準。
- 早期「R2 尚未導入」與 retention 排程提案是階段快照；現在有原始 CSV 封存，purge 仍禁止無人排程。
- 第 5B 批末段的連假數量摘要與其第 7 節清單不一致；保留原始證據，參照第 7 節與最終資料驗收核對。
- 清理前的全量逐日覆蓋與清理後的可重算範圍不同；舊資料仍可透過永久聚合查詢。
- 未來年份、`test-compare` 等 fixture 只證明隔離環境能力，不代表正式站有那些年份或節日。

各報告原有日期、結果與限制保留，不把 2026-10-13 文件整理當成新一輪 production 驗收。
