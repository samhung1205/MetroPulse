# D1 額度檢查

新版網站不讀 D1。這份文件只適用於舊版的匯入工具。**遠端 D1 的匯入和清理都已暫停。**

D1 依讀寫列數和儲存量計費，索引也算寫入，刪除不會退還額度。Cloudflare 的預算通知不會阻止超額。目前費率和內含額度以[官方計費說明](https://developers.cloudflare.com/d1/platform/pricing/)為準。

## 估算一次月匯入

```text
寫入列數 ≈ 4 × 逐日 OD 列數 + 7 × (單份月 OD 列數 + 708) + 5
```

2025-01 到 2026-08 每個月約 730 萬到 830 萬列，逐月估算在 [CSV](d1-history-2026-12-14.csv)。以 2026-01 的實測核對，公式和 Wrangler 回報的 8,241,002 列相同（[Phase 2B](../data/temporal-phase2b-hardening.md)）。

## 程式裡的保護

- `scripts/import_od_data.py --apply-remote` 和 `monthly-data-import.yml` 會先執行 `scripts/d1_budget.py`。沒有當期用量、用量超過 30 分鐘前取得，或預留不足，都以 `D1_BUDGET_BLOCKED` 停止。
- `scripts/retention.py` 會拒絕所有 `--remote` 操作，包括試跑。
- 這些保護擋不住直接執行 Wrangler。

用量用 `D1_ACCOUNT_USAGE` 提供，是一段 JSON：

| 欄位 | 值 |
|---|---|
| `plan` | `free` 或 `paid` |
| `target` | 預定匯入的月份，`YYYY-MM` |
| `checked_utc` | 核對時間，`YYYY-MM-DDTHH:MMZ` |
| `reads`、`writes` | 當期全帳戶已讀、已寫列數 |
| `storage_bytes` | 目前全帳戶占用的 bytes |

只在本機試算，不連線：

```bash
python3 scripts/d1_budget.py --target 2026-09
```

GitHub Actions 的輸入在公開 repository 看得到，不要在那裡填帳戶用量。
