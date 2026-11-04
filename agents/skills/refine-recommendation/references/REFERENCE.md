# 推薦調整參考（refine-recommendation）

MetroPulse 的推薦要保持可解釋、可展示、保留學術根據，且容易逐步迭代。

## 四個評分維度

熱門度（PageRank）、連結性（transition）、偏好匹配（PreferenceMatch）與旅行成本扣分（TravelCost）。現有權重與來源界線見[研究與推薦方法](../../../../docs/research/recommendation-method.md)。

## 適合調整的情境

推薦過於一般、熱門站壓過偏好、標籤影響不足、遠距站過多，或文字理由與分數拆解不一致。

盡量一次改一類因素：權重、正規化、理由生成或候選限制。每次交代改了什麼、為何調整與使用者結果的影響；不以黑箱模型取代原方法。

驗證需鎖定同一份資料，固定基準與最新月份 smoke check 分開，見[開發指南](../../../../docs/development/README.md)。
