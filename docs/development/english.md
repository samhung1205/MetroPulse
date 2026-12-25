# 英文版

2026-12-24 加入推薦頁 `/en/` 和站點頁 `/en/station/<站碼>`，2026-12-25 加入城市的一天 `/en/city`、研究 `/en/study` 和推薦方法 `/en/method`。現在每一頁都有英文版。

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
| 研究，包括「拿一次推薦算給你看」 | `src/study/words.ts` |
| 研究頁的連假名稱 | `src/study/ranges.ts` |
| 推薦方法 | `src/method/page.ts`，中英文各一份 |
| PageRank 和到站人次的比較 | `src/lib/arrivals.ts` |
| 推薦理由 | `src/home/reason.ts` |
| 一天的熱門度句子 | `src/lib/heat.ts` |
| 車站特色 | `src/data/features-en.json`，中文原文對英文 |

前五個檔的英文和中文用同一個型別，少翻一句，型別檢查會報錯。推薦方法整頁是文章，改中文時英文要一起改：`test_pages.mjs` 會比對兩份的段落、表格和數字。出現新的連假種類時，先在 `ranges.ts` 補英文名，沒補會停止建置。改了某一站的中文特色，要同時改 `features-en.json`，再執行：

```bash
node scripts/export_station_info.mjs
```

少一句翻譯，或留著用不到的翻譯，這個指令都會停下來。

## 路線圖

英文站名比中文長。14 個字母以上的站名拆成兩行，位置由 `map.ts` 的 `arrange()` 挑選：先避開別的站和站名，再避開路線。中文版的位置沒有改。選站的圖一定寫出 119 站，首頁的圖放不下時會少寫幾個。

## 名詞

| 中文 | 英文 | 說明 |
|---|---|---|
| PageRank、Personalized PageRank | 不翻 | 演算法的名稱 |
| 轉移矩陣 | transition matrix | |
| 阻尼係數 | damping factor | 公式裡的 0.85 |
| 冪次法 | power method | |
| 正規化 | normalisation | 英式拼法，全站相同 |
| 相關係數 | correlation coefficient | |
| 起訖站人次 | trips between stations | |
| 到站人次 | arrivals | |
| 這時段的熱度 | Popular at this hour | 不用 Popular now，免得被看成即時人潮 |
| 從這站常去 | Popular from here | |
| 旅行成本 | Travel cost | |
| 轉乘 | change | |
| 資料不足 | Not enough data | |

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

2026-12-25 補上的 78 站特色，英文由中文逐句翻譯，店家和地點的英文名還沒有逐一對過官方名稱，也還沒給專案作者看。

網站的英文名 Shunlu 是「順路」的拼音，還沒查商標。
