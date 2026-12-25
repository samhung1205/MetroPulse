# 車站特色怎麼整理

網站的 119 站都有五種特色分數。原有的 41 站由人工設定，還沒逐筆查證。其他 78 站在 2026-12-25 依網路資料整理，每一項都有來源。

資料在 `src/data/station-features.json`，由 `node scripts/export_station_info.mjs` 寫進 `public/data/station-info.json` 和英文版。改了中文，要在 `src/data/features-en.json` 補英文，少一句匯出會停。

## 評分標準

參考原有 41 站的分數訂出。

| 分數 | 意思 |
|---|---|
| 0.9 | 全台知名，很多人專程去 |
| 0.8 | 值得專程去，有官方頁面、正式名單或多個來源 |
| 0.7 | 有明確的主要地點，多個來源推薦 |
| 0.6 | 有明確地點，值得順路停留。達到 0.6 才會在指定偏好時被推薦 |
| 0.5 | 有地點，但不特別 |
| 0.4 | 選擇少、季節性，或來源單一、較舊 |
| 0.2 | 沒有查到代表性的地點。站點頁會直接說明，不代表那裡什麼都沒有 |

- 只算從車站走得到的地方，要轉車的不算。例如永寧站的承天禪寺和桐花公園、南勢角的烘爐地、板橋435藝文特區。
- 不抄 Google 評分和星等。分數是本站的判斷，來源只用來證明地點存在、受到推薦。
- 正式評比只用得上米其林必比登。沒有評比涵蓋整個車站，或親子、購物、夜生活。

## 查到多少

- 390 項裡查到 170 項。7 站完全沒有查到：內湖、竹圍、土城、永寧、復興崗、辛亥、板新。
- 149 項打開過至少一頁來源，用程式確認頁面有提到其中的地點。這只確認頁面有寫，沒有逐一確認營業狀況和步行距離。
- 21 項的來源網站不讓程式讀取，只看過搜尋摘要。
- 把握「高」有 92 項：大多有兩個以上來源，而且至少一頁打開確認過。其他是「中」。

## 還沒確認的事

- **KidZania**：2026-11-24 到 12-06 在 LaLaport 南港試營運，之後的營業狀況沒有查到。南港展覽館和南港軟體園區的親子分數靠它。
- **環狀線 10 站**：沒有到站紀錄，所以推薦時只看特色和旅行成本。
- **宏匯廣場**：從新北產業園區站走過去的距離沒有查到。
- **原有的 41 站**：還沒用這套標準查證。北投溫泉博物館 2026-11-09 到 2027-10 [閉館整修](https://hotspringmuseum.taipei/content.aspx?id=605&pid=2)，已先從北投站拿掉。

## 對推薦的影響

用累積資料算 12,852 種查詢（119 個起站、三種日子、六個時段、六種偏好），比較補上 78 站前後的前三站名單。名單不同不代表比較好。

| 偏好 | 名單有變 | 達到 0.6 的站，之前 | 之後 |
|---|---:|---:|---:|
| 不限 | 39.4% | – | – |
| 景點 | 48.9% | 30 | 53 |
| 美食 | 51.7% | 36 | 75 |
| 親子 | 58.0% | 23 | 47 |
| 購物 | 30.7% | 16 | 26 |
| 夜生活 | 38.7% | 13 | 21 |

原因：以前只有 41 站能在指定偏好時出現，現在離起站較近、分數達 0.6 的站也排得進來。公式和權重沒有變。

## 每一站的分數和來源

「已開」是打開原頁確認有提到地點的來源數。沒有列出的項目是沒有查到，給 0.2 分。

### 新北投（R22A）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.9 | 地熱谷、北投公園、新北投車站 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/esg/340593)、[blog.udn.com](https://blog.udn.com/gloomybear/110322761) |
| 親子 | 0.7 | 北投圖書館、北投公園、地熱谷步道 | 中 | 2 | [gofunit.com](https://gofunit.com/%E5%8C%97%E6%8A%95%E6%99%AF%E9%BB%9E-%EF%BD%9C10%E5%A4%A7%E7%B2%BE%E9%81%B8%E5%8C%97%E6%8A%95%E5%BF%85%E9%81%8A%E6%89%93%E5%8D%A1%E6%99%AF%E9%BB%9E%EF%BC%8C%E4%BD%A0%E5%8E%BB%E9%81%8E%E5%93%AA/)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/esg/340593) |
| 美食 | 0.6 | 中山路溫泉拉麵、溫泉飯店餐廳 | 中 | 1 | [beauty321.com](https://www.beauty321.com/post/57173) |
| 夜生活 | 0.4 | 部分湯屋夜間營業 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/345805) |

### 新店（G01）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.8 | 碧潭吊橋、碧潭風景區 | 高 | 2 | [newtaipei.travel](https://newtaipei.travel/zh-tw/attractions/detail/110096)、[tour.ntpc.gov.tw](https://tour.ntpc.gov.tw/zh-tw/Attraction/Detail?id=109613&wnd_id=60) |
| 親子 | 0.7 | 碧潭天鵝船、河岸自行車道 | 高 | 2 | [travel.yam.com](https://travel.yam.com/article/113007)、[newtaipei.travel](https://newtaipei.travel/zh-tw/tour/50) |
| 美食 | 0.7 | 光明街商圈、碧潭橋頭鵝肉、北鴨鴨肉羹 | 高 | 2 | [newtaipei.travel](https://newtaipei.travel/zh-tw/attractions/detail/402558)、[margaret.tw](https://margaret.tw/michelin-2021/) |
| 夜生活 | 0.5 | 碧潭吊橋夜景、水岸餐廳 | 高 | 2 | [newtaipei.travel](https://newtaipei.travel/zh-tw/attractions/detail/110096)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/358115) |
| 購物 | 0.4 | 光明街商圈、碧潭週日市集 | 中 | 2 | [newtaipei.travel](https://newtaipei.travel/zh-tw/attractions/detail/402558)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/354478) |

### 大湖公園（BR20）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.7 | 大湖公園錦帶橋、白鷺鷥山步道 | 中 | 0 | [travel.taipei](https://www.travel.taipei/en/attraction/details/529)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/1050) |
| 親子 | 0.8 | 湖山六號公園消防車遊戲場、大湖公園草坪 | 高 | 2 | [play4u.gov.taipei](https://play4u.gov.taipei/News_Content.aspx?n=4773608F226124D4&sms=7B56BA5392EB632C&s=7A9A669D0EF1585D)、[travel.yam.com](https://travel.yam.com/article/123302) |

### 關渡（R25）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.8 | 關渡宮、關渡自然公園 | 高 | 2 | [taiwan.net.tw](https://www.taiwan.net.tw/m1.aspx?sNo=0001090&id=237)、[kuantu.org.tw](https://www.kuantu.org.tw/GDT_C_07.html) |
| 親子 | 0.7 | 關渡自然公園賞鳥、河濱自行車道 | 中 | 0 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/7488)、[gd-park.org.tw](https://gd-park.org.tw/sites/gd-park.org.tw/files/att/%E9%97%9C%E6%B8%A1%E8%87%AA%E7%84%B6%E5%85%AC%E5%9C%92%E5%88%B0%E5%9C%92%E4%BA%A4%E9%80%9A%E6%8C%87%E5%BC%95-201203%E4%BF%AE.pdf) |

### 南港展覽館（BL23、BR24）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 南港展覽館展覽和演唱會 | 高 | 2 | [news.tvbs.com.tw](https://news.tvbs.com.tw/life/4003174)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/346977) |
| 親子 | 0.8 | KidZania 兒童職業體驗、LaLaport 南港 | 中 | 2 | [mirrormedia.mg](https://www.mirrormedia.mg/external/mirrordaily_99936)、[nownews.com](https://www.nownews.com/news/6891355) |
| 美食 | 0.7 | LaLaport 南港美食街和主題餐廳 | 高 | 2 | [city.gvm.com.tw](https://city.gvm.com.tw/article/118950)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/346977) |
| 夜生活 | 0.5 | LaLaport 威秀影城、展覽館演唱會 | 中 | 2 | [nownews.com](https://www.nownews.com/news/6660162)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/346977) |
| 購物 | 0.8 | LaLaport 南港，約 300 家店 | 高 | 2 | [city.gvm.com.tw](https://city.gvm.com.tw/article/118950)、[nownews.com](https://www.nownews.com/news/6661171) |

### 頂溪（O04）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.5 | 韓國街（中興街）、樂華夜市 | 高 | 1 | [tour.ntpc.gov.tw](https://tour.ntpc.gov.tw/zh-tw/attraction/Detail?wnd_id=60&id=110194) |
| 美食 | 0.8 | 樂華夜市、阿爸の芋圓、宋朝 | 高 | 3 | [newtaipei.travel](https://newtaipei.travel/zh-tw/tour/1018)、[margaret.tw](https://margaret.tw/michelin-2021/)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/358024) |
| 夜生活 | 0.6 | 樂華夜市 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/358024)、[hk01.com](https://www.hk01.com/%E6%97%85%E9%81%8A/60401136/%E5%8F%B0%E5%8C%97%E5%91%A8%E9%82%8A-%E6%96%B0%E5%8C%97%E6%A8%82%E8%8F%AF%E5%A4%9C%E5%B8%8210%E5%A4%A7%E7%BE%8E%E9%A3%9F-%E6%89%8B%E5%B7%A5%E7%8F%BE%E5%81%9A%E8%9D%A6%E4%BB%81%E7%BE%B9-%E8%80%81%E5%AD%97%E8%99%9F%E9%9B%AA%E8%8A%B1%E5%86%B0) |
| 購物 | 0.6 | 韓國街韓貨服飾、樂華夜市 | 高 | 1 | [tour.ntpc.gov.tw](https://tour.ntpc.gov.tw/zh-tw/attraction/Detail?wnd_id=60&id=110194)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/1615) |

### 景美（G05）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.5 | 仙跡岩步道、景美集應廟 | 中 | 0 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/6735)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/3258) |
| 親子 | 0.4 | 仙跡岩步道，海拔約 144 公尺 | 中 | 0 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/3258) |
| 美食 | 0.7 | 景美夜市：雙管四神湯、米粉湯 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/347636)、[bunnyann.tw](https://bunnyann.tw/lala07/) |
| 夜生活 | 0.5 | 景美夜市 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/347636)、[bunnyann.tw](https://bunnyann.tw/lala07/) |

### 南勢角（O01）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.5 | 華新街緬甸街、興南夜市 | 高 | 1 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/1615)、[newtaipei.travel](https://newtaipei.travel/zh-tw/tour/107) |
| 美食 | 0.8 | 華新街緬甸小吃、興南夜市 | 高 | 2 | [newtaipei.travel](https://newtaipei.travel/zh-tw/diary/detail/2841)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/347133)、[media.taiwan.net.tw](https://media.taiwan.net.tw/zh-tw/portal/poi/details/c1_382000000a_402920) |
| 夜生活 | 0.5 | 興南夜市 | 中 | 0 | [media.taiwan.net.tw](https://media.taiwan.net.tw/zh-tw/portal/poi/details/c1_382000000a_402920) |

### 江子翠（BL09）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.4 | 板橋蝴蝶公園花海（季節性） | 中 | 2 | [storm.mg](https://www.storm.mg/article/276005)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/354532) |
| 美食 | 0.6 | 筒仔米糕、早午餐、平價小吃 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/341035)、[gofunit.com](https://gofunit.com/%E6%B1%9F%E5%AD%90%E7%BF%A0%E7%BE%8E%E9%A3%9F/) |

### 幸福（Y19）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.4 | 中港大排河廊、仁愛里彩繪巷 | 中 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/321465)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/346924) |

### 南港（BL22）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.7 | 臺北流行音樂中心、瓶蓋工廠 | 高 | 2 | [city.gvm.com.tw](https://city.gvm.com.tw/article/73228)、[thenewslens.com](https://www.thenewslens.com/article/119990) |
| 親子 | 0.5 | CITYLINK 南港店 | 中 | 0 | [travel.taipei](https://travel.taipei/en/attraction/details/3697) |
| 美食 | 0.7 | CITYLINK 南港店餐廳、站前小吃 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/347590)、[travel.taipei](https://travel.taipei/en/attraction/details/3697) |
| 夜生活 | 0.6 | 臺北流行音樂中心演出、喜樂時代影城 | 中 | 1 | [city.gvm.com.tw](https://city.gvm.com.tw/article/73228) |
| 購物 | 0.7 | CITYLINK 南港店、蔦屋書店 | 高 | 1 | [travel.taipei](https://travel.taipei/en/attraction/details/3697)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/347590) |

### 石牌（R19）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 軍艦岩步道、櫻花崗公園 | 中 | 0 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/5786)、[uptogo.com.tw](https://uptogo.com.tw/%E6%97%85%E9%81%8A/%E7%9F%B3%E7%89%8C%E4%B8%80%E6%97%A5%E9%81%8A/) |
| 親子 | 0.5 | 共融遊戲場、軍艦岩步道 | 中 | 0 | [uptogo.com.tw](https://uptogo.com.tw/%E6%97%85%E9%81%8A/%E7%9F%B3%E7%89%8C%E6%9C%89%E4%BB%80%E9%BA%BC%E5%A5%BD%E7%8E%A9%EF%BC%9F/) |
| 美食 | 0.7 | 石牌夜市、彈芽麵 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/338981)、[news.tvbs.com.tw](https://news.tvbs.com.tw/travel/2455083) |
| 夜生活 | 0.4 | 石牌夜市 | 中 | 2 | [news.tvbs.com.tw](https://news.tvbs.com.tw/travel/1919815)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/338981) |

### 永安市場（O03）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.5 | 四號公園 | 中 | 0 | [uptogo.com.tw](https://uptogo.com.tw/%E7%BE%8E%E9%A3%9F/%E5%9B%9B%E8%99%9F%E5%85%AC%E5%9C%92%E7%BE%8E%E9%A3%9F/) |
| 親子 | 0.7 | 四號公園、國立臺灣圖書館 | 高 | 1 | [uptogo.com.tw](https://uptogo.com.tw/%E7%BE%8E%E9%A3%9F/%E5%9B%9B%E8%99%9F%E5%85%AC%E5%9C%92%E7%BE%8E%E9%A3%9F/)、[bella.tw](https://www.bella.tw/articles/travel&foodies/25417) |
| 美食 | 0.6 | 永安市場蔥油餅、早午餐店 | 高 | 1 | [travel.yam.com](https://travel.yam.com/Article.aspx?sn=112397)、[bella.tw](https://www.bella.tw/articles/travel&foodies/25417) |

### 海山（BL04）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.6 | 正宗岡山羊肉、員山排骨 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/341924)、[uptogo.com.tw](https://uptogo.com.tw/%E7%BE%8E%E9%A3%9F/%E5%9C%9F%E5%9F%8E%E5%90%83%E4%BB%80%E9%BA%BC%EF%BC%9F/) |

### 芝山（R17）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.7 | 芝山岩、惠濟宮 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/316256)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/5691) |
| 親子 | 0.5 | 芝山岩步道、外雙溪河濱公園 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/316256) |
| 美食 | 0.7 | 芝山站異國料理、日式串燒 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/335577)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/5691) |

### 亞東醫院（BL05）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.4 | 早午餐店 | 中 | 1 | [gofunit.com](https://gofunit.com/%E6%9D%BF%E6%A9%8B%E6%97%A9%E5%8D%88%E9%A4%90/) |

### 南京三民（G18）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.5 | 民生社區、富錦街 | 中 | 1 | [money.udn.com](https://money.udn.com/money/story/123060/9494839) |
| 美食 | 0.7 | 民生社區小吃、南京三民站宵夜 | 高 | 2 | [bella.tw](https://www.bella.tw/articles/travel&foodies/25695)、[money.udn.com](https://money.udn.com/money/story/123060/9494839) |
| 購物 | 0.5 | 富錦街選物店 | 中 | 1 | [money.udn.com](https://money.udn.com/money/story/123060/9494839) |

### 景安（O02、Y11）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.6 | 臭豆腐、泰式料理、芋頭米粉湯 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/347469)、[today.line.me](https://today.line.me/tw/v2/article/pJJeel) |

### 永春（BL19）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.7 | 永春市場、虎林街小吃 | 高 | 1 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/6902)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/pack/342831) |
| 購物 | 0.5 | 永春市場二樓週末二手市集 | 中 | 0 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/6902) |

### 大坪林（G04、Y07）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.6 | 裕隆城木育森林 | 高 | 2 | [blog.104.com.tw](https://blog.104.com.tw/xindian-yuloncity-new-open/)、[today.line.me](https://today.line.me/tw/v2/article/l2z59XW) |
| 美食 | 0.7 | 小同安麵食館、大坪林餐廳 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/pack/347087)、[today.line.me](https://today.line.me/tw/v2/article/KPvXl0) |
| 夜生活 | 0.4 | 大坪林餐酒館 | 中 | 1 | [today.line.me](https://today.line.me/tw/v2/article/KPvXl0) |
| 購物 | 0.7 | 裕隆城、誠品生活新店 | 高 | 2 | [beauty321.com](https://www.beauty321.com/post/57645)、[news.tvbs.com.tw](https://news.tvbs.com.tw/travel/2240183) |

### 中山國小（O10）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.8 | 晴光市場、雙城街夜市、黃記魯肉飯 | 高 | 3 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/343029)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/343273)、[dinelog.com.tw](https://dinelog.com.tw/guides/bib-gourmand-taiwan-2026) |
| 夜生活 | 0.6 | 雙城街夜市 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/343029)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/343273) |
| 購物 | 0.4 | 晴光市場 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/343029) |

### 港墘（BR17）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.7 | 大港墘公園共融遊戲場 | 高 | 1 | [travel.yam.com](https://travel.yam.com/article/133488)、[uptogo.com.tw](https://uptogo.com.tw/%E6%88%B6%E5%A4%96%E6%B4%BB%E5%8B%95/%E5%A4%A7%E6%B8%AF%E5%A2%98%E5%85%AC%E5%9C%92/) |
| 美食 | 0.7 | 737巷小吃 | 高 | 1 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/2719)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/342945) |

### 台電大樓（G08）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.5 | 師大夜市 | 高 | 2 | [travel.yam.com](https://travel.yam.com/article/129885)、[bunnyann.tw](https://bunnyann.tw/?p=139114) |
| 美食 | 0.8 | 師大夜市、龍泉街小吃 | 高 | 2 | [travel.yam.com](https://travel.yam.com/article/129885)、[bunnyann.tw](https://bunnyann.tw/?p=139114) |
| 夜生活 | 0.6 | 師大夜市 | 高 | 2 | [travel.yam.com](https://travel.yam.com/article/129885)、[bunnyann.tw](https://bunnyann.tw/?p=139114) |

### 後山埤（BL20）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.6 | 永吉涼麵、珍好鍋貼、玉成街小吃 | 高 | 1 | [n.yam.com](https://n.yam.com/Article/20241014216263)、[uptogo.com.tw](https://uptogo.com.tw/%E7%BE%8E%E9%A3%9F/%E7%8E%89%E6%88%90%E8%A1%97%E7%BE%8E%E9%A3%9F/) |
| 購物 | 0.8 | 五分埔成衣商圈 | 高 | 1 | [udn.com](https://udn.com/news/story/120910/6802437)、[uptogo.com.tw](https://uptogo.com.tw/?p=1727812) |

### 昆陽（BL21）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.7 | 臺北流行音樂中心、瓶蓋工廠 | 高 | 1 | [thenewslens.com](https://www.thenewslens.com/article/119990)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/6537) |
| 美食 | 0.4 | 昆陽站周邊小吃 | 中 | 0 | [uptogo.com.tw](https://uptogo.com.tw/%E7%BE%8E%E9%A3%9F/%E6%98%86%E9%99%BD%E7%AB%99%E7%BE%8E%E9%A3%9F/) |
| 夜生活 | 0.6 | 臺北流行音樂中心演出 | 中 | 1 | [thenewslens.com](https://www.thenewslens.com/article/119990) |

### 七張（G03）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.6 | 裕隆城木育森林 | 高 | 2 | [blog.104.com.tw](https://blog.104.com.tw/xindian-yuloncity-new-open/)、[today.line.me](https://today.line.me/tw/v2/article/l2z59XW) |
| 美食 | 0.6 | 小樂天餃子館、裕隆城餐廳 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/pack/347087)、[beauty321.com](https://www.beauty321.com/post/57645) |
| 夜生活 | 0.4 | 裕隆城威秀影城 | 中 | 1 | [beauty321.com](https://www.beauty321.com/post/57645) |
| 購物 | 0.7 | 裕隆城、誠品生活新店 | 高 | 2 | [beauty321.com](https://www.beauty321.com/post/57645)、[news.tvbs.com.tw](https://news.tvbs.com.tw/travel/2240183) |

### 紅樹林（R27）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.7 | 紅樹林生態步道、淡水河岸 | 高 | 2 | [taiwan.net.tw](https://www.taiwan.net.tw/m1.aspx?id=10597&sNo=0001091)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/amp/pack/343900) |
| 親子 | 0.7 | 紅樹林生態步道、河濱自行車道 | 高 | 2 | [taiwan.net.tw](https://www.taiwan.net.tw/m1.aspx?id=10597&sNo=0001091)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/amp/pack/343900) |

### 科技大樓（BR08）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.6 | 復興南路清粥小菜、甜點店 | 高 | 1 | [travel.yam.com](https://travel.yam.com/article/110823)、[dcard.tw](https://www.dcard.tw/f/food/p/257973919) |
| 夜生活 | 0.5 | 復興南路清粥小菜宵夜 | 中 | 1 | [travel.yam.com](https://travel.yam.com/article/110823) |

### 頂埔（BL01）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.6 | 聖瑪莉丹麥麵包莊園觀光工廠 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/kids/360236) |
| 美食 | 0.5 | 越南河粉、工業區烏醋麵 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/360236) |

### 蘆洲（O54）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 蘆洲李宅、湧蓮寺 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/308962)、[cw.com.tw](https://www.cw.com.tw/article/5128045) |
| 美食 | 0.7 | 蘆洲切仔麵、廟口夜市 | 高 | 2 | [bunnyann.tw](https://bunnyann.tw/?p=132255)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/308962) |
| 夜生活 | 0.5 | 蘆洲廟口夜市 | 中 | 1 | [bunnyann.tw](https://bunnyann.tw/?p=132255) |

### 中山國中（BR12）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.4 | 榮星花園公園 | 中 | 1 | [vocus.cc](https://vocus.cc/article/5ecf233bfd89780001f26716) |
| 親子 | 0.6 | 榮星花園公園 | 高 | 1 | [uptogo.com.tw](https://uptogo.com.tw/%E7%BE%8E%E9%A3%9F/%E6%A6%AE%E6%98%9F%E8%8A%B1%E5%9C%92%E7%BE%8E%E9%A3%9F/)、[vocus.cc](https://vocus.cc/article/5ecf233bfd89780001f26716) |
| 美食 | 0.5 | 榮星花園周邊餐廳 | 中 | 0 | [uptogo.com.tw](https://uptogo.com.tw/%E7%BE%8E%E9%A3%9F/%E6%A6%AE%E6%98%9F%E8%8A%B1%E5%9C%92%E7%BE%8E%E9%A3%9F/) |

### 三和國中（O51）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.5 | 三和路小吃 | 中 | 0 | [uptogo.com.tw](https://uptogo.com.tw/%E7%BE%8E%E9%A3%9F/%E4%B8%89%E5%92%8C%E8%B7%AF%E7%BE%8E%E9%A3%9F/) |

### 西湖（BR16）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.5 | 西湖商圈連鎖餐廳、手搖飲 | 中 | 2 | [newtalk.tw](https://newtalk.tw/news/view/2023-09-22/889527)、[nownews.com](https://www.nownews.com/news/5650599) |

### 明德（R18）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.6 | 悠遊磺溪遊戲場 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/335686) |
| 美食 | 0.4 | 明德站周邊餐廳 | 中 | 1 | [gofunit.com](https://gofunit.com/%E5%8C%97%E6%8A%95%E7%BE%8E%E9%A3%9F-%EF%BD%9C%E5%8C%97%E6%8A%95%E5%90%83%E4%BB%80%E9%BA%BC%E5%8C%97%E6%8A%95%E5%BF%85%E5%90%83%E7%BE%8E%E9%A3%9F%E9%BB%9E%E9%BB%9E%E5%90%8D%EF%BC%81/) |

### 輔大（O19）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.6 | 514巷小吃、羊肉飯 | 高 | 2 | [bella.tw](https://www.bella.tw/articles/travel&foodies/26529)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/333638) |

### 徐匯中學（O52）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.5 | 蘆洲廟口夜市 | 中 | 1 | [bunnyann.tw](https://bunnyann.tw/?p=132255) |
| 夜生活 | 0.4 | 蘆洲廟口夜市 | 中 | 1 | [bunnyann.tw](https://bunnyann.tw/?p=132255) |
| 購物 | 0.6 | 徐匯廣場 | 中 | 1 | [en.wikipedia.org](https://en.wikipedia.org/wiki/St._Ignatius_Plaza) |

### 新店區公所（G02）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.6 | 瑠公公園共融遊戲場 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/asia/321771) |
| 美食 | 0.7 | 超人鱸魚 | 高 | 2 | [newtaipei.travel](https://newtaipei.travel/zh-tw/tour/1018)、[margaret.tw](https://margaret.tw/michelin-2021/) |

### 三重國小（O50）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.7 | 三和夜市、龍門胡椒餅 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/amp/food/319308)、[travel.yam.com](https://travel.yam.com/article/139351) |
| 夜生活 | 0.6 | 三和夜市 | 高 | 1 | [travel.yam.com](https://travel.yam.com/article/139351)、[hk01.com](https://www.hk01.com/%E6%97%85%E9%81%8A/60324804/%E6%96%B0%E5%8C%97%E7%BE%8E%E9%A3%9F-%E4%B8%89%E9%87%8D%E4%B8%89%E5%92%8C%E5%A4%9C%E5%B8%82500%E5%8F%B0%E5%B9%A3%E5%AF%A6%E6%B8%AC7%E5%AE%B6%E5%BA%97-%E8%9A%B5%E4%BB%94%E7%85%8E-%E6%BB%B7%E8%9B%8B%E7%99%BD-%E6%B3%A1%E6%B3%A1%E5%86%B0) |

### 萬芳醫院（BR04）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.4 | 仙跡岩步道 | 中 | 0 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/6735) |
| 美食 | 0.6 | 福鼎湯包店、萬芳商圈小吃 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/pack/347192)、[bunnyann.tw](https://bunnyann.tw/mucha/) |

### 三民高中（O53）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.5 | 湧蓮寺、蘆洲廟口商圈 | 中 | 1 | [bunnyann.tw](https://bunnyann.tw/?p=132255) |
| 美食 | 0.7 | 蘆洲切仔麵、廟口夜市 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/309937)、[bunnyann.tw](https://bunnyann.tw/?p=132255) |
| 夜生活 | 0.5 | 蘆洲廟口夜市 | 中 | 1 | [bunnyann.tw](https://bunnyann.tw/?p=132255) |

### 新莊（O18）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.7 | 新莊廟街、慈祐宮 | 高 | 1 | [travel.yam.com](https://travel.yam.com/article/122489)、[cw.com.tw](https://www.cw.com.tw/article/5130280) |
| 美食 | 0.7 | 新莊廟街小吃、老字號糕餅店 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/358026)、[travel.yam.com](https://travel.yam.com/article/122489) |
| 夜生活 | 0.5 | 新莊廟街夜市 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/358026) |

### 迴龍（O21）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.5 | 樂生療養院舊院區 | 高 | 2 | [news.ltn.com.tw](https://news.ltn.com.tw/news/society/paper/1368840)、[gvm.com.tw](https://www.gvm.com.tw/article/17947) |
| 美食 | 0.4 | 迴龍站周邊小吃 | 中 | 1 | [today.line.me](https://today.line.me/tw/v2/article/6v5o0w) |

### 台北橋（O13）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 空軍三重一村 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/354730)、[travel.yam.com](https://travel.yam.com/article/139236) |
| 親子 | 0.6 | 空軍三重一村 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/354730)、[travel.yam.com](https://travel.yam.com/article/139236) |
| 美食 | 0.7 | 三和夜市、三重小吃 | 高 | 2 | [bunnyann.tw](https://bunnyann.tw/triple-eating-guide/)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/amp/food/319308) |
| 夜生活 | 0.6 | 三和夜市 | 中 | 0 | [travel.yam.com](https://travel.yam.com/article/139351)、[uptogo.com.tw](https://uptogo.com.tw/%E6%97%85%E9%81%8A/%E5%8F%B0%E5%8C%97%E6%A9%8B%E7%AB%99%E6%99%AF%E9%BB%9E%EF%BC%9F/) |

### 小南門（G11）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.8 | 臺北植物園、國立歷史博物館 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/359119)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/6596) |
| 親子 | 0.7 | 臺北植物園 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/359119)、[blog.udn.com](https://blog.udn.com/jkt19813/178082221) |
| 美食 | 0.5 | 南機場夜市 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/359119) |
| 夜生活 | 0.4 | 南機場夜市 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/359119) |

### 菜寮（O14）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.7 | 光興腿庫、店小二 | 高 | 1 | [margaret.tw](https://margaret.tw/michelin-2021/)、[travel.yam.com](https://travel.yam.com/article/139236) |

### 三重（O15）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 新北大都會公園、辰光橋 | 高 | 2 | [travel.yam.com](https://travel.yam.com/place/11342)、[travel.yam.com](https://travel.yam.com/article/112555) |
| 親子 | 0.7 | 幸福水漾公園共融遊戲場 | 高 | 1 | [blog.udn.com](https://blog.udn.com/hw1123/16945747)、[uptogo.com.tw](https://uptogo.com.tw/%E6%97%85%E9%81%8A/%E5%8F%B0%E7%81%A3%E6%97%85%E9%81%8A/%E4%B8%89%E9%87%8D%E6%B0%B4%E6%BC%BE%E5%85%AC%E5%9C%92/) |
| 美食 | 0.5 | CITYLINK 三重店餐廳 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/357768)、[city.gvm.com.tw](https://city.gvm.com.tw/article/126598) |
| 購物 | 0.5 | CITYLINK 三重店 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/357768)、[city.gvm.com.tw](https://city.gvm.com.tw/article/126598) |

### 六張犁（BR07）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.5 | 富陽自然生態公園 | 中 | 0 | [ctee.com.tw](https://ctee.com.tw/house/highlights/508423.html) |
| 美食 | 0.7 | 臨江街夜市 | 高 | 2 | [funtime.com.tw](https://www.funtime.com.tw/blog/funtime/tonghua-night-market)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/347874) |
| 夜生活 | 0.6 | 臨江街夜市 | 高 | 2 | [funtime.com.tw](https://www.funtime.com.tw/blog/funtime/tonghua-night-market)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/347874) |

### 內湖（BR19）

五種都沒有查到。

### 萬隆（G06）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.5 | 萬隆街小吃、早午餐店 | 中 | 0 | [uptogo.com.tw](https://uptogo.com.tw/%E7%BE%8E%E9%A3%9F/%E8%90%AC%E9%9A%86%E7%BE%8E%E9%A3%9F/) |

### 大直（BR14）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.5 | 大直餐廳、豆花店 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/346730) |

### 竹圍（R26）

五種都沒有查到。

### 東湖（BR22）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.5 | 樂活公園夜櫻（春季） | 中 | 0 | [travel.yam.com](https://travel.yam.com/article/133791) |
| 親子 | 0.6 | 樂活公園、內溝溪步道 | 高 | 1 | [travel.yam.com](https://travel.yam.com/article/133791)、[funliday.com](https://www.funliday.com/clairetravel/journals/44931) |
| 美食 | 0.5 | 東湖小吃、拉麵店 | 中 | 1 | [travel.yam.com](https://travel.yam.com/article/129927) |

### 丹鳳（O20）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.4 | 丹鳳站周邊小吃 | 中 | 1 | [today.line.me](https://today.line.me/tw/v2/article/6v5o0w) |

### 葫洲（BR21）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.4 | 麵匡匡拉麵食堂 | 中 | 1 | [today.line.me](https://today.line.me/tw/v3/article/60r3v1X) |

### 土城（BL03）

五種都沒有查到。

### 永寧（BL02）

五種都沒有查到。

### 奇岩（R21）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.7 | 農禪寺水月道場 | 高 | 2 | [travel.yam.com](https://travel.yam.com/article/111943)、[today.line.me](https://today.line.me/tw/v2/article/k7vl1Z) |

### 南港軟體園區（BR23）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.8 | KidZania 兒童職業體驗、LaLaport 南港 | 中 | 2 | [city.gvm.com.tw](https://city.gvm.com.tw/article/134473)、[mirrormedia.mg](https://www.mirrormedia.mg/external/mirrordaily_99936) |
| 美食 | 0.7 | LaLaport 南港餐廳、南軟園區餐廳 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/321739)、[uptogo.com.tw](https://uptogo.com.tw/?p=797089) |
| 夜生活 | 0.5 | LaLaport 威秀影城 | 中 | 1 | [nownews.com](https://www.nownews.com/news/6660162) |
| 購物 | 0.8 | LaLaport 南港，約 300 家店 | 高 | 1 | [city.gvm.com.tw](https://city.gvm.com.tw/article/118950)、[uptogo.com.tw](https://uptogo.com.tw/?p=797089) |

### 唭哩岸（R20）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 軍艦岩步道 | 高 | 1 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/8216)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/337148) |

### 文德（BR18）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.7 | 碧湖公園、郭子儀紀念堂 | 高 | 1 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/6556)、[n.yam.com](https://n.yam.com/Article/20210322804400) |
| 親子 | 0.6 | 碧湖公園兒童遊樂場 | 高 | 1 | [blog.udn.com](https://blog.udn.com/hw1123/6430159)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/6556) |
| 美食 | 0.6 | 737巷小吃、文德黃昏市場 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/342945)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/2719) |

### 先嗇宮（O16）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 先嗇宮 | 高 | 2 | [nownews.com](https://www.nownews.com/news/3252050)、[udn.com](https://udn.com/news/story/7323/9559983) |

### 木柵（BR02）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.5 | 木柵公園 | 中 | 1 | [bunnyann.tw](https://bunnyann.tw/mucha/) |
| 美食 | 0.6 | 木柵市場水煎包、手切滷肉飯 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/pack/347192) |

### 頭前庄（O17、Y18）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 新莊廟街、新月橋 | 高 | 1 | [cw.com.tw](https://www.cw.com.tw/article/5130280)、[today.line.me](https://today.line.me/tw/v3/article/gzREn98) |
| 美食 | 0.7 | 新莊廟街小吃 | 高 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/358026)、[cw.com.tw](https://www.cw.com.tw/article/5130280) |
| 夜生活 | 0.5 | 新莊廟街夜市 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/food/358026) |

### 麟光（BR06）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 富陽自然生態公園 | 中 | 0 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/9715)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/2826) |
| 親子 | 0.6 | 富陽自然生態公園 | 中 | 0 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/9715)、[smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/2826) |

### 復興崗（R23）

五種都沒有查到。

### 小碧潭（G03A）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.5 | 陽光運動園區 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/321154) |
| 美食 | 0.5 | 京站小碧潭店美食街 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/319998)、[n.yam.com](https://n.yam.com/Article/20200304559474) |
| 購物 | 0.6 | 京站小碧潭店 | 高 | 2 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/travel/319998)、[n.yam.com](https://n.yam.com/Article/20200304559474) |

### 辛亥（BR05）

五種都沒有查到。

### 忠義（R24）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 行天宮北投分宮、忠義山步道 | 高 | 1 | [smiletaiwan.cw.com.tw](https://smiletaiwan.cw.com.tw/article/5981)、[gofunit.com](https://gofunit.com/%e5%8c%97%e6%8a%95%e4%b8%80%e6%97%a5%e9%81%8a/) |

### 萬芳社區（BR03）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.4 | 台式居酒屋 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/pack/347192) |
| 夜生活 | 0.4 | 台式居酒屋 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/pack/347192) |

### 十四張（Y08）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.6 | 白色恐怖景美紀念園區 | 中 | 2 | [n.yam.com](https://n.yam.com/Article/20200805847824)、[udn.com](https://udn.com/news/story/6845/9767329) |
| 親子 | 0.6 | 陽光運動園區 | 中 | 1 | [bonjourvivi.com](https://bonjourvivi.com/%E6%8D%B7%E9%81%8B%E7%92%B0%E7%8B%80%E7%B7%9A%E7%BE%8E%E9%A3%9F%E6%99%AF%E9%BB%9E/) |
| 美食 | 0.4 | 旭達豆漿店 | 中 | 1 | [metrobites.app](https://metrobites.app/%E7%92%B0%E7%8B%80%E7%B7%9A/%E6%8D%B7%E9%81%8B%E7%92%B0%E7%8B%80%E7%B7%9A%E5%B0%8F%E5%90%83) |

### 秀朗橋（Y09）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.6 | 蔡家牛肉麵 | 高 | 2 | [margaret.tw](https://margaret.tw/michelin-2021/)、[ctwant.com](https://www.ctwant.com/article/33907/) |

### 景平（Y10）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.5 | 智光黃昏市場小吃 | 高 | 2 | [pekoblog.tw](https://pekoblog.tw/post-47209145/)、[ctwant.com](https://www.ctwant.com/article/33907/) |

### 中和（Y12）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 景點 | 0.4 | 枋寮老街 | 中 | 1 | [today.line.me](https://today.line.me/tw/v2/article/YNm8VN) |
| 購物 | 0.5 | 好市多、迪卡儂 | 中 | 2 | [today.line.me](https://today.line.me/tw/v2/article/pJJeel)、[ctwant.com](https://www.ctwant.com/article/33907/) |

### 橋和（Y13）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.5 | 員山公園 | 中 | 0 | [newtaipei.travel](https://newtaipei.travel/file/1847) |

### 中原（Y14）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.7 | 員山公園彩色溜滑梯 | 高 | 2 | [n.yam.com](https://n.yam.com/Article/20200228912717)、[supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/321154) |

### 板新（Y15）

五種都沒有查到。

### 新埔民生（Y17）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 美食 | 0.7 | 大碗公當歸羊肉、新埔站小吃 | 高 | 2 | [newtaipei.travel](https://newtaipei.travel/zh-tw/tour/1018)、[margaret.tw](https://margaret.tw/michelin-2021/) |

### 新北產業園區（Y20）

| 項目 | 分數 | 說明 | 把握 | 已開 | 來源 |
|---|---:|---|---|---:|---|
| 親子 | 0.6 | 宏匯廣場享樂園 | 中 | 1 | [udn.com](https://udn.com/news/story/7270/9529166) |
| 美食 | 0.6 | 宏匯廣場餐廳 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/325736) |
| 夜生活 | 0.4 | 宏匯廣場 Zepp 演出 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/325736) |
| 購物 | 0.6 | 宏匯廣場 | 中 | 1 | [supertaste.tvbs.com.tw](https://supertaste.tvbs.com.tw/hot/325736) |
