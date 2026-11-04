# 部署與正式發布歷程報告

[文件總覽](../README.md)｜[現行部署手冊](../operations/deployment.md)｜[資料維運手冊](../operations/data-maintenance.md)

| 報告 | 類型與用途 |
|---|---|
| [正式部署前檢查](deployment-preflight.md) | 2026-09-19 清理／部署前的環境、風險與發布準備；當時未部署 |
| [2026-09 正式發布](production-release-2026-09.md) | 2026-09-19 merge、部署 ID、公開檢查與資料快照 |

正式發布報告中的「沒有月份 workflow」是當時狀態，後續已新增月份發布偵測與人工觸發匯入。現在操作請讀手冊，不重跑初始 backfill。

後續發布新增有日期的報告，保存 source commit、固定正式網址、單次快照、驗證與限制；不覆寫過去部署 ID 或把舊 smoke 結果當作本次驗證。
