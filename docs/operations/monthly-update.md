# 每月更新（靜態網站）

官方發布新月份後，一個指令完成下載、核對、計算、建置和測試。不用手動下載，不碰 D1，也不會部署。

```bash
npm run update:month
```

只想看有沒有新月份：

```bash
npm run update:month -- --check
```

有好幾個月沒更新時，會從最舊的開始，一次做一個月，做到官方最新的月份為止。

## 它做了什麼

1. 看 `public/data/` 最新的月份，向官方確認下一個月有沒有發布。
2. 下載官方 CSV。分段下載，並鎖定同一個版本，總長度不對就停。SHA-256 記在 [od-sources.csv](od-sources.csv)。
3. 解析並檢查：每一天、六個時段都要有資料，不認得的站名就停。每日總人次比前一個月少四成以上或多六成以上也會停，等人看過。
4. 在另外的本機資料庫計算 PageRank。新月份湊滿的連假和年度一起算。年度是 12 個月起訖人次加總後重算。
5. 執行 `AGENTS.md` 要求的月、連假、年度核對。
6. 把新月份的人次加進[累積資料](static-data-2026-12-22.md#累積資料)，平日、假日和連假各自重算 PageRank。推薦頁、站點頁和「城市的一天」都讀這一份。已經加過的月份，或不是緊接的下一個月，都會停下來。
7. 寫出靜態檔，再用另一支不共用程式碼的檢查重讀原始 CSV，核對人次、名次、PageRank 和累積資料的每一對起訖站。
8. 更新研究頁選單、每站歷史和研究報告的門檻表，重新建置網站和[發布清單](site-files.csv)。
9. 執行資料測試和瀏覽器測試。

已有的月份、年度和連假不會重算，也不會覆寫。

任何一步失敗，所有檔案都回到這個月開始前的樣子，並以錯誤結束。中途關機也一樣，下次執行會先還原。同一批前面已完成的月份會保留。

原始 CSV 和計算用的資料庫放在 `scripts/output/updates.nosync/`，每個月約 400 MB，不會提交到 git。刪掉也沒關係，需要時會重新下載，並核對 SHA-256 和當初相同。

## 假日

平日和假日依[政府行政機關辦公日曆](https://data.gov.tw/dataset/14718)。`scripts/office_calendar.json` 已有 2025 到 2027 年。遇到新的年度會自動下載並檢查。連假是假日連續三天以上的那一段，所以 2027 年的端午和中秋（都在星期三，只放一天）不算連假。

官方年中改日曆時不會自動發現。要更新，先刪掉 `office_calendar.json` 裡那一年，再執行 `python3 scripts/office_calendar.py <年份>`。已算好的月份不會跟著變。

## 會停下來等人的情況

| 訊息 | 意思 |
|---|---|
| `OD_UNKNOWN_STATION` | 有新站或改名。要先加進站名對照、路網和路線圖 |
| `Unexpected gaps` | 某站缺資料，或原本沒有到站紀錄的環狀線站開始有了。要先決定頁面怎麼顯示 |
| `OD_INCOMPLETE_MONTH` | 官方檔缺日期或時段。等官方補齊再跑一次 |
| `Look at the file first` | 每日總人次變化太大 |
| `office calendar is not published yet` | 官方還沒公布那一年的辦公日曆 |
| `Tests failed` | 網站測試沒過，下面會列出是哪一項 |

## 自動執行

GitHub Actions 有兩個排程，都不需要 Cloudflare 憑證，也不部署：

| Workflow | 時間（台北） | 做什麼 |
|---|---|---|
| `monthly-static-update.yml` | 每月 12、16、20 日 12:00 | 執行同一個更新指令，全部通過才開 PR「新月份資料」 |
| `monthly-data-check.yml` | 每月 1、15 日 11:00 | 比對正式網站和官方的月份。網站落後就開 Issue |

排程使用 GitHub 上 `main` 的版本。`monthly-static-update.yml` 第一次使用前，到 repository 的 Settings → Actions → General，勾選 **Allow GitHub Actions to create and approve pull requests**。沒勾的話，計算和 push 分支都會完成，只有開 PR 那一步失敗。

`monthly-data-import.yml` 是舊版網站用的，會寫 D1。新版不讀 D1，不要再執行。

## 發布

自動化到 PR 為止。看過 PR 並合併後，由人部署：

```bash
npm run build:site
```

建置會核對檔案和清單一致。接著照[部署手冊](deployment.md#上線)上傳 `scripts/output/site.nosync`。
