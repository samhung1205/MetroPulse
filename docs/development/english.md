# 英文版

2026-12-24 加入推薦頁 `/en/` 和站點頁 `/en/station/<站碼>`，2026-12-25 加入城市的一天 `/en/city`。研究和推薦方法只有中文。

## 怎麼運作

- 兩種語言用同一份程式和人流資料，只換文字，所以推薦的站和順序相同。程式看 `<html lang>` 決定語言。
- 資料一律用中文站名當索引。畫面上的站名都經過 `shared.ts` 的 `labelOf()`。
- 不會依瀏覽器語言自動轉址。每頁用 `hreflang` 告訴搜尋引擎另一種語言的網址。
- 路線名稱用顏色（Red Line、Blue Line），和車站指標一致。

## 改文字

| 內容 | 檔案 |
|---|---|
| 條件、選單、欄位 | `src/home/words.ts` |
| 推薦頁 | `src/home/words-home.ts` |
| 站點頁 | `src/station/words.ts` |
| 城市的一天 | `src/city/words.ts` |
| 推薦理由 | `src/home/reason.ts` |
| 一天的熱門度句子 | `src/lib/heat.ts` |
| 41 站特色 | `src/data/features-en.json`，中文原文對英文 |

前四個檔的英文和中文用同一個型別，少翻一句，型別檢查會報錯。改了某一站的中文特色，要同時改 `features-en.json`，再執行：

```bash
node scripts/export_station_info.mjs
```

少一句翻譯，或留著用不到的翻譯，這個指令都會停下來。

## 路線圖

英文站名比中文長。14 個字母以上的站名拆成兩行，位置由 `map.ts` 的 `arrange()` 挑選：先避開別的站和站名，再避開路線。中文版的位置沒有改。選站的圖一定寫出 119 站，首頁的圖放不下時會少寫幾個。

## 沒有官方來源的英文名

查不到官方英文名，用通行寫法或拼音。2026-12-25 專案作者看過，同意使用：

| 中文 | 目前的英文 |
|---|---|
| 廣慈博愛園區 | Guangci Bo'ai Park |
| 板橋慈惠宮 | Cihui Temple |
| 統一時代 | Uni-President Department Store |
| 四四南村 | Four Four South Village |
| 光華數位新天地、光華商場 | Guang Hua Digital Plaza |
| 明曜百貨 | Ming Yao Department Store |
| 環亞百貨 | Asiaworld Department Store |
| 水源市場、南門市場、雙連市場、新埔市場、信維市場 | Shuiyuan、Nanmen、Shuanglian、Xinpu、Xinwei Market |
| 金峰滷肉飯 | Jin Feng Braised Pork Rice |
| 成都楊桃冰 | Chengdu Road star fruit ice |
| 赤峰街、條通 | Chifeng Street、Tiaotong |
| 北門（承恩門）、台北郵局、大稻埕碼頭 | North Gate (Cheng'en Gate)、Taipei Post Office、Dadaocheng Wharf |

網站的英文名 Shunlu 是「順路」的拼音，還沒查商標。
