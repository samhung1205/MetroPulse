# 錯誤排查參考（fix-bug）

## 常見問題類型

首頁 JavaScript 互動、推薦 API 驗證與回應、D1 查詢／資料形狀、站點詳情呈現，以及部署設定。

## 排查順序

從受影響的最小路徑開始：頁面或 API 入口 → 共用邏輯 → DB 查詢 → 回應組裝 → UI 呈現。先重現問題，再做明確的小範圍修正；推薦行為異動要說明是修 bug 還是產品決策。

操作與驗證見[開發指南](../../../../docs/development/README.md)，完整介面見[API 參考](../../../../docs/reference/api.md)。正式資料問題依[資料維運手冊](../../../../docs/operations/data-maintenance.md)處理，不把正式 D1 當測試庫。
