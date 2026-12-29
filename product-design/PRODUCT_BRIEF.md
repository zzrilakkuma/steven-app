# Product Brief（產品摘要）

## Product Summary（產品概述）

steven-app 是 Steven 自己用的手機 web app（加入主畫面使用）。第一個功能是「找房」：每小時自動抓 591，篩出符合條件的一房一廳，有新物件就推播，並在 app 裡收藏、評分、寫備註、並排比較。第二個功能是「記帳」，有兩種記法：每月記一次資產與負債的餘額、看淨值走勢（每月快照）；以及每個月的消費紀錄，從信箱裡的刷卡通知信自動讀進來（2026-12-29 起，目前只有國泰世華）。之後會再加投資。

Confirmation: confirmed

## Target Users（目標使用者）

| User | Who they are | Context of use | Primary device | Domain expertise | Confirmation |
| --- | --- | --- | --- | --- | --- |
| Primary | Steven 本人，唯一使用者 | 收到推播時在通勤或空檔用一兩分鐘看新物件；晚上或週末慢慢比較、約看房；看房現場補備註和星等 | 手機（加入主畫面） | 熟悉 591 與台北租屋；做過公司用的 591 爬蟲 | confirmed |

## Product Purpose（產品目的）

| Item | Answer | Confirmation |
| --- | --- | --- |
| Problem | 要自己一直刷 591 才不會漏掉符合條件的一房一廳，看過的房子也散在腦中、截圖和筆記裡 | confirmed |
| Why it matters now | Steven 要找自己的租屋；時程不急，可以慢慢看 | confirmed |
| Outcome for the user | 不用再刷 591，新物件自動送到手機；看過的房子集中記錄、能並排比較後做決定 | confirmed |

## Search Criteria（找房條件）

找房模組的篩選規則。技術設計文件寫好後，行為細節以該文件為準，這裡只留摘要。

| Item | Rule | Confirmation |
| --- | --- | --- |
| 類型與格局 | 整層住家：1房要有廳（1房1廳、1房2廳），或 2房以上（卡片標「2房」）；獨立套房也收（列上寫「獨立套房」）；1房0廳不收 | confirmed |
| 租補 | 不篩（2026-12-15 起不再要求 591「租金補貼」標記） | confirmed |
| 租金 | 租金＋管理費等固定費用 ≤ 22,000；照 591 原文顯示費用說明 | confirmed |
| 坪數 | 整層 ≥ 10 坪；套房沒有隔間，要 ≥ 12 坪 | confirmed |
| 位置 | 離南港車站直線 2 公里內（包到捷運昆陽、南港展覽館、南港軟體園區三站，和成功路、東湖南邊、汐止國興街一帶；2026-12-18 PM 從 1.5 公里放寬）。Steven 在南港上班、女友在汐止上班，從南港車站出發最方便。591 沒給座標的刊登：南港區的照收並標「位置要查」，別區不收 | confirmed |
| 樓層 | 有電梯，或 4 樓以下；電梯不明當沒有 | confirmed |
| 頂樓加蓋 | 一律不收，標題寫頂加、頂家、頂佳的也算 | confirmed |
| 分租與已租出 | 標題寫分租、合租、雅房、共居不收；整層每坪租金不到 400 元的視為分租（門檻 unconfirmed）；標題寫已租出、收定、暫停帶看不收 | confirmed |
| 對外窗 | 寫明沒有的不收；591 沒有這個欄位，沒提到的照收並標「對外窗要問」 | confirmed |
| 租客限制 | 限女（限制性別）不推；寵物、入籍不篩 | confirmed |
| 仲介 | 推，卡片標「仲介・可能有服務費」 | confirmed |
| 加分顯示 | 🍳 可開伙（只標示，不篩）；最近捷運站（汐止物件顯示離最近車站的距離）；第一張照片做成列左邊的小方圖，詳細頁可滑看全部 | confirmed |
| 抓取頻率 | 每小時一次，每次翻頁抓完，不只第一頁 | confirmed |
| 推播 | 白天即時推；23:00–08:00 的新物件於 08:00 整合成一則；收藏的物件下架時另外推播 | confirmed |

## Core Tasks（核心任務）

| # | Task | User | Frequency | Confirmation |
| --- | --- | --- | --- | --- |
| 1 | 看新物件並決定收藏或不要 | Primary | 每天數次（收到推播時） | confirmed |
| 2 | 記錄看房：1–5 星與備註（任何物件都可，打星自動收藏） | Primary | 每次看房 | confirmed |
| 3 | 從收藏裡勾 2–3 間並排比較 | Primary | 要做決定時 | confirmed |

## Success Measures（成功指標）

| Measure | How it is observed | Confirmation |
| --- | --- | --- |
| 符合條件的新物件 1 小時內通知到手機（夜間整合時段除外） | 物件首次出現時間與推播時間的差 | confirmed |
| Steven 不再自己刷 591 | Steven 自述 | confirmed |
| 最後租的那間是從這個 app 找到、在 app 裡比較過的 | 該物件在 app 裡有收藏與紀錄 | confirmed |

觀察起點：2026-12-15（找房上線，iPhone 驗收通過）。

## Non-Goals（不做的事）

- 不給別人用：只有 Steven 一個使用者，不做多人帳號、權限或分享。
- 不做社群分享。
- 不幫忙聯絡屋主：聯絡一律回 591 自己來。
- 第一版不能手動加入其他網站（樂屋網、社團、朋友介紹）的物件。
- 投資之後再做；不放「即將推出」的空入口。
- 記帳的消費紀錄只收銀行通知信裡的刷卡，不用手填（2026-12-29 起；在這之前記帳只做每月快照）。現金和沒有通知信的卡要不要能自己加一筆，還沒決定；預算、報表匯出不做。

## Related Documents（相關文件）

| Document or folder | What it holds | Who keeps it current |
| --- | --- | --- |
| docs/superpowers/specs/2026-12-11-steven-app-rental-design.md | 找房的技術設計：抓取、篩選、推播、資料保存的行為 | engineering（Steven） |
| docs/superpowers/specs/2026-12-11-steven-app-bookkeeping-design.md | 記帳的技術設計：月結、匯入歷史資料、資料表、加總規則；消費紀錄怎麼從信箱讀進來（第 14 節） | engineering（Steven） |

## PM References（PM 提供的參考）

### Brand Materials（品牌素材）

none：沒有品牌色、logo 或規範，配色與 logo 從零開始。Confirmation: confirmed

### Liked References（喜歡的參考）

| Source | What the PM likes | Borrow | Not borrow | Decisions informed | Confirmation |
| --- | --- | --- | --- | --- | --- |
| 拉拉熊（San-X 角色）整體氛圍 | 懶洋洋、可愛、日式放鬆；白色底搭配黃色圓點；許多可愛的小細節 | 暖色調（奶茶、焦糖、蜂蜜黃）、圓潤柔軟的形狀、慢慢來的語氣、手繪感小圖示與小細節 | 角色本身、官方圖、角色名字、任何看起來像拉拉熊的熊 | Color, Shape, Tone of voice, Iconography, Motion | confirmed |

### Reference Study（參考研究）

none

## Research Summary（研究摘要）

所有來源於 2026-12-11 開啟。F＝來源明寫；I＝推論。

### Comparable Products（同類產品）

| Product | Why it is comparable | What it does well for this audience | What to avoid | Source | Confirmation |
| --- | --- | --- | --- | --- | --- |
| 樂屋網 app | 台北租屋、存條件推播 | 新上架與降價 15 分鐘內推播（F）；使用者稱讚「比數字網少了很多不必要的資訊」（F） | 站內訊息功能被嫌雞肋（F） | https://apps.apple.com/tw/app/id828891018（商店頁與評論） | confirmed |
| 591 房屋交易 | 資料來源本身 | 卡片資訊順序是使用者已習慣的讀法；降價寫「金額＋百分比」（F） | 一筆物件十幾個標籤，資訊過滿（F 標籤數量；I 過滿） | https://rent.591.com.tw/list?region=1&kind=2（實際列表頁） | confirmed |
| SUUMO | 日系租屋 app，有收藏與新物件通知 | 收藏、新物件通知被使用者稱讚（F） | 已成交物件仍顯示、搜尋條件不保存要重設（F） | https://appmatch.jp/359578668-4/（第三方評論整理） | confirmed |
| Zillow Rentals | 存條件推播、收藏同步 | 符合條件的新租屋推播（F） | 已下架物件沒更新、篩選外的物件漏進來（F，使用者評論） | https://apps.apple.com/us/app/zillow-rentals/id538946076（商店頁與評論） | confirmed |

### Analogous Products（類比產品）

| Product | What it solves that is similar | What to borrow | Source | Confirmation |
| --- | --- | --- | --- | --- |
| 家計簿 Roughly（日本記帳 app） | 日式「ゆるい」氛圍的工具 app | 可愛放在手感：輕震動「カチカチッ」、軟軟晃動的微動效；評論「ガチすぎず程よく緩いので続ける気になる」（F） | https://apps.apple.com/jp/app/id6744937056（商店頁與評論） | confirmed |
| メルカリ 保存搜尋 | 盯著條件、有新的就通知 | 「暫停通知」和「刪除」分開，都放在該列上（F） | https://help.jp.mercari.com/guide/articles/47/（官方說明） | confirmed |

### Domain Conventions（領域慣例）

| Convention | Applies to | Source | Confirmation |
| --- | --- | --- | --- |
| 租金寫「42,000 元/月」，千分位；後面可接「(租金含管理費)」「(額外費用 1,500元/月)」 | 租金顯示 | https://rent.591.com.tw/list?region=1&kind=2 | confirmed |
| 坪數寫「8.2坪」；樓層寫「2F/7F」（所在樓/總樓層），頂加寫「頂樓加蓋/5F」 | 卡片規格 | 同上；頂加寫法見 591 爬蟲調查 | confirmed |
| 刊登者寫「仲介/屋主/代理人＋姓名＋多久前更新」 | 卡片底部 | 同上 | confirmed |
| iPhone 的網頁 app 必須先加入主畫面，且由使用者親手操作才能請求推播權限 | 首次開啟引導 | https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/（WebKit 官方） | confirmed |

### Inferences（推論）

| Inference | Based on | Confirmation |
| --- | --- | --- |
| 卡片照 591 順序排（租金→坪→樓層→區域與捷運→標籤→刊登者），標籤只留 2–3 個有用的 | 591 列表頁、樂屋網評論 | confirmed |
| 「已下架」狀態是使用者在意的痛點，要主動標示 | Zillow、SUUMO 評論 | confirmed |
| 可愛感用微動效與觸覺回饋承擔，不靠角色 | Roughly 商店頁與評論 | confirmed |

### Research Limits（研究限制）

- 白底黃圓點的可愛 app 找不到可驗證的實例（Dribbble 頁面打不開、Behance 只有搜尋摘要），風格方向直接依 PM 描述繪製。
- 競品的收藏與比較畫面在手機上的實際排版，沒有可開啟的頁面可證實。
- 打不開：zillow.com/learn（403）、homes.co.jp（403）、Rightmove 說明頁、豬豬快租商店頁（404）。
