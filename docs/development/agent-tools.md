# 開發協作規則、技能與範本索引

[文件總覽](../README.md)｜[開發指南](README.md)

## 根目錄的背景與規則

| 文件 | 用途 |
|---|---|
| [AGENTS.md](../../AGENTS.md) | AI／開發協作者的專案規則與正式資料約束，保留根目錄供工具發現 |
| [PROJECT_CONTEXT.md](../../PROJECT_CONTEXT.md) | 既有背景入口，轉引專案概覽、研究與操作手冊 |
| [專案概覽](../project-overview.md) | 可進版本控制的完整現況與產品方向 |

目前 `AGENTS.md` 已追蹤於 Git；`PROJECT_CONTEXT.md` 被 `.gitignore` 排除。歷史發布報告曾記錄不同狀態，應以現在的 `git ls-files`／`.gitignore` 判定，不因原報告文字改動追蹤設定。

## 專案自有的技能入口

技能檔是工具行為指令，不是實作或驗收報告。本次保留入口、名稱與原文，不搬到 `docs/`，以免破壞技能發現或相對資源引用；以本頁提供繁體中文導覽。

| 入口 | 適用工作 |
|---|---|
| [.agents：bug](../../.agents/skills/bug/SKILL.md) | UI、API、資料與呈現錯誤修正 |
| [.agents：deploy-app](../../.agents/skills/deploy-app/SKILL.md) | 既有部署流程驗證 |
| [.agents：feature](../../.agents/skills/feature/SKILL.md) | 延續現有功能 |
| [.agents：refine-recommendation](../../.agents/skills/refine-recommendation/SKILL.md) | 權重、理由、排序與計分調整 |
| [.agents：frontend-design](../../.agents/skills/frontend-design/SKILL.md) | 前端視覺設計 |
| [.agents：impeccable](../../.agents/skills/impeccable/SKILL.md) | 介面體驗、可及性與視覺品質 |
| [.codex：ui-ux-pro-max](../../.codex/skills/ui-ux-pro-max/SKILL.md) | UI／UX 本地設計資料與指引 |
| [.claude：ui-ux-pro-max](../../.claude/skills/ui-ux-pro-max/SKILL.md) | 另一工具的既有設計技能入口 |

隱藏入口部分未追蹤／被忽略，連結以本地 workspace 存在為前提；遠端 clone 是否具備由實際安裝環境決定。不要為了讓文件連結公開而強制把整套本地技能加入 Git。

## 參考資料與可填寫範本

這六份 Markdown 保留 `agents/skills/` 原路徑，已改為繁體中文並連回現行手冊：

| 文件 | 用途 |
|---|---|
| [錯誤排查參考](../../agents/skills/bug/references/REFERENCE.md) | 依入口、邏輯、查詢、回應與呈現縮小問題 |
| [錯誤報告範本](../../agents/skills/bug/assets/bug-report-template.md) | 記錄現象、重現、修正與驗證 |
| [部署參考](../../agents/skills/deploy-app/references/REFERENCE.md) | 既有 build／preview／deploy 與正式目標 |
| [功能開發參考](../../agents/skills/feature/references/REFERENCE.md) | 模組責任與延續現有功能 |
| [功能工作檢查清單](../../agents/skills/feature/assets/task-checklist.md) | 實作前後的工作核對 |
| [推薦調整參考](../../agents/skills/refine-recommendation/references/REFERENCE.md) | 四維評分、單項調整與使用者影響 |

同目錄的 JSON、腳本仍是輔助資源；本次沒有改寫技能執行流程。

## 選用方式

先確認工作目標，再使用確實有幫助的技能。純 Markdown 文件分類不需要套用 UI 改版、部署、資料寫入或 Word 文件技能。技能使用不能把任務擴張成無關重構或正式環境操作；專案限制與使用者已授權範圍仍優先。
